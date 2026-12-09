"""Tầng 1 Integration tests for Vinamilk Smart WMS 3D FastAPI backend using isolated tmp_path SQLite."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app_vinamilk.backend.database import Base, get_db
from app_vinamilk.backend.main import app
from app_vinamilk.backend.seed import seed_vinamilk_data


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_vinamilk.db"
    test_engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    db = TestingSessionLocal()
    try:
        seed_vinamilk_data(db, force_reset=False)
    finally:
        db.close()

    def override_get_db():
        s = TestingSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def test_health_map_and_demo_reset(client: TestClient) -> None:
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    m = client.get("/api/warehouse/map")
    assert m.status_code == 200
    data = m.json()
    assert len(data["zones"]) == 9
    assert data["summary"]["total_locations"] == 264
    assert data["summary"]["total_pallets"] == 48
    assert data["summary"]["total_weight_kg"] > 0
    assert data["summary"]["status_counts"].get("Khóa", 0) == 2
    assert data["summary"]["status_counts"].get("Cận hạn", 0) > 0

    reset = client.post("/api/demo/reset")
    assert reset.status_code == 200
    assert reset.json()["ok"] is True


def test_product_coding_and_camera_lookup(client: TestClient) -> None:
    gen = client.post(
        "/api/coding/generate",
        json={"brand_code": "VNM", "category_code": "ST", "spec_code": "1L", "variant_code": "KD", "item_code": 88},
    )
    assert gen.status_code == 200
    codes = gen.json()
    assert codes["sku"] == "VNM-ST-1L-KD"
    assert len(codes["ean13"]) == 13
    assert len(codes["rfid_epc"]) == 24

    created = client.post(
        "/api/products",
        json={
            "sku": "VNM-ST-1L-KD",
            "name": "Sữa tươi không đường 1L",
            "category": "Sữa nước UHT",
            "unit": "Thùng",
            "units_per_pallet": 40,
            "unit_weight_kg": 12.5,
            "storage_zone_type": "ST",
            "temp_requirement": "18–25°C",
            "shelf_life_days": 180,
            "abc_class": "A",
            "unit_cost_vnd": 410000,
            "annual_demand": 5000,
        },
    )
    assert created.status_code == 200
    ean13 = created.json()["ean13"]

    lookup = client.get(f"/api/coding/lookup/{ean13}")
    assert lookup.status_code == 200
    assert lookup.json()["product"]["sku"] == "VNM-ST-1L-KD"


def test_full_4_step_wms_flow_inbound_putaway_audit_outbound_container(client: TestClient) -> None:
    products = client.get("/api/products").json()
    cold_prod = next(p for p in products if p["storage_zone_type"] == "CL")
    prod_id = cold_prod["id"]

    # Step 1: Inbound order + complete (01-VT + S08-DNN)
    today = date.today()
    inb_create = client.post(
        "/api/inbound",
        json={
            "source_type": "PRODUCTION",
            "source_name": "Nhà máy Bình Dương",
            "deliverer_name": "Nguyễn Văn An",
            "vehicle_no": "61C-999.01",
            "seal_no": "SEAL-111",
            "seal_intact": True,
            "arrival_temp_c": 4.0,
            "items": [
                {
                    "product_id": prod_id,
                    "lot_code": "LOT-TEST-INB-01",
                    "mfg_date": str(today),
                    "exp_date": str(today + timedelta(days=30)),
                    "doc_qty": 50,
                }
            ],
        },
    )
    assert inb_create.status_code == 200
    inb_id = inb_create.json()["id"]
    inb_item_id = inb_create.json()["items"][0]["id"]

    inb_complete = client.post(
        f"/api/inbound/{inb_id}/complete",
        json={
            "seal_intact": True,
            "arrival_temp_c": 4.5,
            "items": [{"item_id": inb_item_id, "actual_qty": 48}],
        },
    )
    assert inb_complete.status_code == 200
    comp_data = inb_complete.json()
    assert comp_data["status"] == "COMPLETED"
    assert comp_data["has_discrepancy"] is True
    assert len(comp_data["created_lots"]) == 1
    new_lot_id = comp_data["created_lots"][0]["lot_id"]
    new_rfid = comp_data["created_lots"][0]["rfid_epc"]

    # Camera lookup via RFID EPC
    rfid_lookup = client.get(f"/api/coding/lookup/{new_rfid}")
    assert rfid_lookup.status_code == 200
    assert rfid_lookup.json()["matched_by"] == "RFID_EPC"

    # Step 2: Putaway Suggest (FEFO) & Assign
    suggest = client.post("/api/putaway/suggest", json={"lot_id": new_lot_id, "strategy": "FEFO"})
    assert suggest.status_code == 200
    loc_id = suggest.json()["suggested_location"]["id"]
    assert suggest.json()["suggested_location"]["zone_code"] == "CL"

    assign = client.post("/api/putaway/assign", json={"lot_id": new_lot_id, "location_id": loc_id})
    assert assign.status_code == 200
    assert assign.json()["ok"] is True
    assert len(assign.json()["animation_waypoints"]) == 5

    # Step 3: Inventory Audit (simulate 2-unit shortage on first item)
    audit_create = client.post("/api/audits", json={"scope_type": "ZONE", "scope_value": "CL"})
    assert audit_create.status_code == 200
    audit_id = audit_create.json()["id"]
    first_item = audit_create.json()["items"][0]

    audit_upd = client.put(
        f"/api/audits/{audit_id}/items",
        json={
            "items": [
                {
                    "audit_item_id": first_item["id"],
                    "actual_qty": max(0, first_item["book_qty"] - 2),
                    "condition": "OK",
                    "note": "Thiếu 2 thùng khi kiểm đếm",
                }
            ]
        },
    )
    assert audit_upd.status_code == 200
    assert audit_upd.json()["ira_percent"] < 100.0

    audit_app = client.post(f"/api/audits/{audit_id}/approve")
    assert audit_app.status_code == 200
    assert audit_app.json()["status"] == "APPROVED"

    # Step 4: Outbound create -> allocate FEFO -> Camera FEFO verify -> ship (02-VT) -> Container 3D Pack
    out_create = client.post(
        "/api/outbound",
        json={
            "customer_name": "Siêu thị AEON Bình Dương",
            "strategy": "FEFO",
            "valuation_method": "FIFO",
            "items": [{"product_id": prod_id, "requested_qty": 30}],
        },
    )
    assert out_create.status_code == 200
    out_id = out_create.json()["id"]

    out_alloc = client.post(f"/api/outbound/{out_id}/allocate")
    assert out_alloc.status_code == 200
    alloc_item = out_alloc.json()["items"][0]
    picked_lot_code = alloc_item["lot_code"]

    # Verify scan of the FEFO-earliest lot succeeds
    verify_ok = client.post(
        f"/api/outbound/{out_id}/verify-scan",
        json={"code": picked_lot_code, "outbound_item_id": alloc_item["id"]},
    )
    assert verify_ok.status_code == 200
    assert verify_ok.json()["compliant"] is True

    # Verify scan of a later-expiry lot triggers FEFO violation warning
    verify_bad = client.post(
        f"/api/outbound/{out_id}/verify-scan",
        json={"code": "LOT-TEST-INB-01"},
    )
    assert verify_bad.status_code == 200
    if verify_bad.json()["earliest_lot"] and verify_bad.json()["earliest_lot"]["lot_code"] != "LOT-TEST-INB-01":
        assert verify_bad.json()["compliant"] is False

    ship = client.post(f"/api/outbound/{out_id}/ship")
    assert ship.status_code == 200
    assert ship.json()["status"] == "SHIPPED"
    assert ship.json()["total_amount_vnd"] > 0
    assert len(ship.json()["animation_paths"]) >= 1

    # Pack shipped outbound into 20FT_REEFER container
    pack = client.post("/api/container/pack", json={"container_type": "20FT_REEFER", "outbound_order_id": out_id})
    assert pack.status_code == 200
    assert pack.json()["placed_count"] >= 1

    # Stock card & Excel export checks
    sc = client.get(f"/api/stock-cards/{prod_id}")
    assert sc.status_code == 200
    assert len(sc.json()["rows"]) >= 3

    xlsx_resp = client.get(f"/api/documents/02-VT/{out_id}/export-xlsx")
    assert xlsx_resp.status_code == 200
    assert "spreadsheetml" in xlsx_resp.headers["content-type"]


def test_kpi_dashboard_and_eoq_endpoints(client: TestClient) -> None:
    kpi = client.get("/api/kpi/dashboard")
    assert kpi.status_code == 200
    kdata = kpi.json()
    assert kdata["total_pallets"] == 48
    assert kdata["total_weight_kg"] > 0
    assert kdata["inventory_turnover_it"] > 0
    assert len(kdata["abc_pareto"]) == 12

    eoq = client.post(
        "/api/eoq/calculate",
        json={"mode": "BASIC", "D": 1000, "S": 10, "H": 0.5, "unit_price": 20, "working_days": 250, "lead_time_days": 5, "safety_stock": 10},
    )
    assert eoq.status_code == 200
    assert eoq.json()["optimal_order_qty"] == 200.0
    assert eoq.json()["reorder_point"] == 30.0
