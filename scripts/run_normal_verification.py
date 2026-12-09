"""Tier-2 Normal Run live verification script for Vinamilk Smart WMS 3D."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import httpx


def _get_git_commit() -> str:
    try:
        out = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True).strip()
        return out or "nogit"
    except Exception:
        return "nogit"


def run_verification(base_url: str) -> Path:
    """Execute end-to-end live HTTP checks and save non-overwriting Run ID summary."""
    root_dir = Path(__file__).resolve().parent.parent
    commit_hash = _get_git_commit()
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    run_id = f"run_{ts}_{commit_hash}"
    run_dir = root_dir / "runs" / run_id
    run_dir.mkdir(parents=True, exist_ok=True)

    checks: list[dict[str, Any]] = []

    def record(name: str, passed: bool, details: dict[str, Any]) -> None:
        checks.append({"name": name, "passed": passed, "details": details})
        if not passed:
            raise AssertionError(f"Normal Run check '{name}' failed: {details}")

    with httpx.Client(base_url=base_url, timeout=15.0) as client:
        # 1. Built SPA HTML served at /
        r_spa = client.get("/")
        record(
            "spa_root",
            r_spa.status_code == 200 and "Vinamilk Smart WMS 3D" in r_spa.text,
            {"status": r_spa.status_code},
        )

        # 2. Health check
        r_health = client.get("/api/health")
        record(
            "api_health",
            r_health.status_code == 200 and r_health.json().get("status") == "ok",
            r_health.json(),
        )

        # 3. Demo Reset
        r_reset = client.post("/api/demo/reset")
        record("demo_reset_start", r_reset.status_code == 200 and r_reset.json().get("ok") is True, r_reset.json())

        # 4. Warehouse Map
        r_map = client.get("/api/warehouse/map")
        mdata = r_map.json()
        record(
            "warehouse_map",
            r_map.status_code == 200
            and len(mdata["zones"]) == 9
            and mdata["summary"]["total_locations"] == 264
            and mdata["summary"]["total_pallets"] == 48
            and mdata["summary"]["total_weight_kg"] > 0,
            {
                "zones": len(mdata["zones"]),
                "locations": mdata["summary"]["total_locations"],
                "pallets": mdata["summary"]["total_pallets"],
                "weight_kg": mdata["summary"]["total_weight_kg"],
            },
        )

        # 5. Capacity 4-step course slide example
        r_cap = client.post(
            "/api/warehouse/calculate-capacity",
            json={
                "usable_length_m": 50,
                "usable_width_m": 30,
                "usable_height_m": 9,
                "aisle_width_m": 3.5,
                "rack_depth_m": 2.2,
                "pallet_length_m": 1.0,
                "pallet_width_m": 1.2,
                "pallet_height_m": 1.5,
                "safety_clearance_m": 0.3,
                "max_pallet_weight_kg": 1000,
                "rack_length_m": 48,
                "total_aisle_width_m": 16.8,
            },
        )
        cdata = r_cap.json()
        record(
            "capacity_4_step",
            r_cap.status_code == 200 and cdata["calc_total_pallets"] == 1200,
            cdata,
        )

        # Products list
        prods = client.get("/api/products").json()
        cold_prod = next(p for p in prods if p["storage_zone_type"] == "CL")
        prod_id = cold_prod["id"]

        # 6. Inbound + Complete (01-VT)
        today = date.today()
        r_inb_create = client.post(
            "/api/inbound",
            json={
                "source_type": "PRODUCTION",
                "source_name": "Mega Factory Bình Dương (Normal Run)",
                "deliverer_name": "Kỹ thuật viên Demo",
                "vehicle_no": "61C-123.45",
                "seal_no": "SEAL-NR-01",
                "seal_intact": True,
                "arrival_temp_c": 4.1,
                "items": [
                    {
                        "product_id": prod_id,
                        "lot_code": "LOT-NR-LIVE-01",
                        "mfg_date": str(today),
                        "exp_date": str(today + timedelta(days=35)),
                        "doc_qty": 40,
                    }
                ],
            },
        )
        inb_id = r_inb_create.json()["id"]
        inb_item_id = r_inb_create.json()["items"][0]["id"]
        r_inb_comp = client.post(
            f"/api/inbound/{inb_id}/complete",
            json={"seal_intact": True, "arrival_temp_c": 4.2, "items": [{"item_id": inb_item_id, "actual_qty": 40}]},
        )
        inb_comp = r_inb_comp.json()
        new_lot_id = inb_comp["created_lots"][0]["lot_id"]
        record(
            "inbound_01vt",
            r_inb_comp.status_code == 200 and inb_comp["status"] == "COMPLETED" and len(inb_comp["created_lots"]) == 1,
            {"doc_number": inb_comp["doc_number"], "lot_id": new_lot_id},
        )

        # 7. Putaway Suggest (FEFO) + Assign
        r_sug = client.post("/api/putaway/suggest", json={"lot_id": new_lot_id, "strategy": "FEFO"})
        loc_id = r_sug.json()["suggested_location"]["id"]
        r_ass = client.post("/api/putaway/assign", json={"lot_id": new_lot_id, "location_id": loc_id})
        ass = r_ass.json()
        record(
            "putaway_fefo",
            r_ass.status_code == 200 and ass["ok"] is True and ass["to_location"].startswith("CL-") and len(ass["animation_waypoints"]) == 5,
            {"to_location": ass["to_location"], "waypoints": len(ass["animation_waypoints"])},
        )

        # 8. Audit Session + Variance + Approve
        r_aud_c = client.post("/api/audits", json={"scope_type": "ZONE", "scope_value": "CL"})
        aud_id = r_aud_c.json()["id"]
        first_aud_item = r_aud_c.json()["items"][0]
        r_aud_u = client.put(
            f"/api/audits/{aud_id}/items",
            json={
                "items": [
                    {
                        "audit_item_id": first_aud_item["id"],
                        "actual_qty": max(0, first_aud_item["book_qty"] - 2),
                        "condition": "OK",
                        "note": "Normal Run variance check",
                    }
                ]
            },
        )
        r_aud_a = client.post(f"/api/audits/{aud_id}/approve")
        aud_a = r_aud_a.json()
        record(
            "audit_ira_approve",
            r_aud_a.status_code == 200 and aud_a["status"] == "APPROVED" and aud_a["ira_percent"] < 100.0,
            {"audit_code": aud_a["audit_code"], "ira_percent": aud_a["ira_percent"]},
        )

        # 9. Outbound + Allocate + FEFO Verify (compliant & violation) + Ship (02-VT)
        r_out_c = client.post(
            "/api/outbound",
            json={
                "customer_name": "Siêu thị Co.opmart (Normal Run)",
                "strategy": "FEFO",
                "valuation_method": "FIFO",
                "items": [{"product_id": prod_id, "requested_qty": 20}],
            },
        )
        out_id = r_out_c.json()["id"]
        r_out_alloc = client.post(f"/api/outbound/{out_id}/allocate")
        alloc_item = r_out_alloc.json()["items"][0]

        r_ver_ok = client.post(
            f"/api/outbound/{out_id}/verify-scan",
            json={"code": alloc_item["lot_code"], "outbound_item_id": alloc_item["id"]},
        )
        r_ver_bad = client.post(
            f"/api/outbound/{out_id}/verify-scan",
            json={"code": "LOT-NR-LIVE-01"},
        )
        r_ship = client.post(f"/api/outbound/{out_id}/ship")
        ship = r_ship.json()
        record(
            "outbound_fefo_02vt",
            r_ship.status_code == 200
            and ship["status"] == "SHIPPED"
            and r_ver_ok.json()["compliant"] is True
            and r_ver_bad.json()["compliant"] is False,
            {
                "doc_number": ship["doc_number"],
                "total_amount_vnd": ship["total_amount_vnd"],
                "fefo_violation_caught": not r_ver_bad.json()["compliant"],
            },
        )

        # 10. Container 3D Pack (20FT_REEFER)
        r_pack = client.post("/api/container/pack", json={"container_type": "20FT_REEFER", "outbound_order_id": out_id})
        pdata = r_pack.json()
        record(
            "container_3d_pack",
            r_pack.status_code == 200 and pdata["placed_count"] >= 1 and pdata["volume_utilization_pct"] > 0,
            {
                "plan_code": pdata["plan_code"],
                "placed": pdata["placed_count"],
                "volume_pct": pdata["volume_utilization_pct"],
                "cog_x_cm": pdata["cog_x_cm"],
                "is_balanced": pdata["is_balanced"],
            },
        )
        plan_id = pdata["id"]

        # 11. Export Excel (.xlsx) for all 5 document types
        xlsx_checks: dict[str, int] = {}
        for dtype, rec_id in [
            ("01-VT", inb_id),
            ("02-VT", out_id),
            ("S08-DNN", prod_id),
            ("AUDIT", aud_id),
            ("LOAD_PLAN", plan_id),
        ]:
            rx = client.get(f"/api/documents/{dtype}/{rec_id}/export-xlsx")
            ok_zip = rx.status_code == 200 and rx.content[:2] == b"PK"
            if not ok_zip:
                record(f"export_xlsx_{dtype}", False, {"status": rx.status_code})
            xlsx_checks[dtype] = len(rx.content)
        record("export_xlsx_all_5", True, xlsx_checks)

        # 12. KPI Dashboard & EOQ
        r_kpi = client.get("/api/kpi/dashboard")
        r_eoq = client.post("/api/eoq/calculate", json={"mode": "BASIC", "D": 1000, "S": 10, "H": 0.5})
        record(
            "kpi_and_eoq",
            r_kpi.status_code == 200 and r_eoq.status_code == 200 and r_eoq.json()["optimal_order_qty"] == 200.0,
            {"it": r_kpi.json()["inventory_turnover_it"], "eoq_q": r_eoq.json()["optimal_order_qty"]},
        )

        # 13. Restore clean demo baseline
        r_reset_end = client.post("/api/demo/reset")
        record("demo_reset_end", r_reset_end.status_code == 200 and r_reset_end.json().get("ok") is True, r_reset_end.json())

    summary = {
        "run_id": run_id,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "commit_hash": commit_hash,
        "base_url": base_url,
        "total_checks": len(checks),
        "passed_checks": sum(1 for c in checks if c["passed"]),
        "status": "PASSED",
        "checks": checks,
    }
    out_file = run_dir / "summary.json"
    out_file.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    return out_file


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Tier-2 Normal Run verification")
    parser.add_argument("--base-url", default="http://127.0.0.1:8001")
    args = parser.parse_args()
    try:
        out_path = run_verification(args.base_url)
        print(f"NORMAL RUN PASSED -> {out_path}")
    except Exception as exc:
        print(f"NORMAL RUN FAILED: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
