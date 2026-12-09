"""M7 Dashboard KPI, EOQ/ROP Calculator, Stock Cards S08-DNN, Excel Exports, and Camera Evidence Upload."""

from __future__ import annotations

import base64
import tempfile
import uuid
from datetime import date
from pathlib import Path
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from app_vinamilk.backend.database import UPLOADS_DIR, get_db
from app_vinamilk.backend.models import (
    AuditItem,
    AuditSession,
    ContainerPlan,
    InboundItem,
    InboundOrder,
    InventoryLot,
    Location,
    OutboundItem,
    OutboundOrder,
    Product,
    StockCard,
    WarehouseConfig,
)
from app_vinamilk.backend.schemas import EoqCalculateRequest, EvidenceBase64Upload
from shared_core.documents import export_document_to_xlsx
from shared_core.eoq import calculate_eoq_basic, calculate_eoq_quantity_discount, calculate_epq
from shared_core.strategies import classify_abc, compute_location_status

router = APIRouter(tags=["M7: KPI, EOQ, Documents & Uploads"])


@router.get("/api/kpi/dashboard")
def get_kpi_dashboard(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return full warehouse KPI summary: pallets, weight, ABC Pareto, IT turnover, alerts."""
    cfg = db.query(WarehouseConfig).order_by(WarehouseConfig.id.desc()).first()
    locations = db.query(Location).options(joinedload(Location.zone), joinedload(Location.lots)).all()
    products = db.query(Product).all()
    lots = (
        db.query(InventoryLot)
        .options(joinedload(InventoryLot.product), joinedload(InventoryLot.location).joinedload(Location.zone))
        .filter(InventoryLot.qty_units > 0, InventoryLot.status == "IN_STOCK")
        .all()
    )
    shipped_orders = db.query(OutboundOrder).filter(OutboundOrder.status == "SHIPPED").all()

    today = date.today()
    storage_locs = [l for l in locations if l.zone.code in ("CL", "ST")]
    occupied_storage = 0
    status_counts: dict[str, int] = {"Trống": 0, "Đang dùng": 0, "Đầy": 0, "Cận hạn": 0, "Hết hạn": 0, "Khóa": 0}
    for loc in storage_locs:
        active = [lt for lt in loc.lots if lt.qty_units > 0 and lt.status == "IN_STOCK"]
        qty = sum(lt.qty_units for lt in active)
        if qty > 0:
            occupied_storage += 1
        p0 = active[0] if active else None
        max_cap = p0.product.units_per_pallet if (p0 and p0.product) else loc.max_capacity_units
        near_d = 7 if (p0 and p0.product and p0.product.shelf_life_days <= 20) else 30
        st = compute_location_status(loc.is_locked, qty, max_cap, p0.exp_date if p0 else None, today, near_d)
        status_counts[st] = status_counts.get(st, 0) + 1

    total_pallets = len(lots)
    total_weight_kg = sum(l.weight_kg for l in lots)
    total_inventory_value_vnd = sum(l.qty_units * l.unit_cost_vnd for l in lots)
    total_shipped_value_vnd = sum(o.total_amount_vnd for o in shipped_orders)
    inventory_turnover_it = (
        round(total_shipped_value_vnd / total_inventory_value_vnd, 4)
        if total_inventory_value_vnd > 0
        else 0.0
    )

    cl_lots = [l for l in lots if l.location and l.location.zone.code == "CL"]
    st_lots = [l for l in lots if l.location and l.location.zone.code == "ST"]

    near_expiry_alerts = []
    for l in lots:
        days_left = (l.exp_date - today).days
        threshold = 7 if (l.product and l.product.shelf_life_days <= 20) else 30
        if days_left <= threshold:
            near_expiry_alerts.append(
                {
                    "lot_code": l.lot_code,
                    "sku": l.product.sku if l.product else "",
                    "product_name": l.product.name if l.product else "",
                    "location_code": l.location.location_code if l.location else "",
                    "exp_date": str(l.exp_date),
                    "days_left": days_left,
                    "qty_units": l.qty_units,
                }
            )

    low_stock_alerts = []
    stock_by_prod: dict[int, int] = {}
    for l in lots:
        stock_by_prod[l.product_id] = stock_by_prod.get(l.product_id, 0) + l.qty_units
    for p in products:
        cur = stock_by_prod.get(p.id, 0)
        if cur <= p.rop_units:
            low_stock_alerts.append(
                {
                    "sku": p.sku,
                    "name": p.name,
                    "current_units": cur,
                    "rop_units": p.rop_units,
                    "safety_stock_units": p.safety_stock_units,
                }
            )

    abc_analysis = classify_abc(
        [
            {
                "sku": p.sku,
                "name": p.name,
                "annual_demand": p.annual_demand,
                "unit_cost_vnd": p.unit_cost_vnd,
            }
            for p in products
        ]
    )

    design_pallets = cfg.calc_total_pallets if cfg else len(storage_locs)
    occupancy_pct = round((occupied_storage / len(storage_locs) * 100.0), 2) if storage_locs else 0.0

    return {
        "total_pallets": total_pallets,
        "design_capacity_pallets": design_pallets,
        "total_weight_kg": round(total_weight_kg, 2),
        "total_weight_tons": round(total_weight_kg / 1000.0, 3),
        "occupancy_pct": occupancy_pct,
        "total_inventory_value_vnd": round(total_inventory_value_vnd, 2),
        "total_shipped_value_vnd": round(total_shipped_value_vnd, 2),
        "inventory_turnover_it": inventory_turnover_it,
        "status_counts": status_counts,
        "zones_breakdown": {
            "CL": {
                "pallets": len(cl_lots),
                "weight_kg": round(sum(l.weight_kg for l in cl_lots), 2),
                "temp_range": "2–6°C",
            },
            "ST": {
                "pallets": len(st_lots),
                "weight_kg": round(sum(l.weight_kg for l in st_lots), 2),
                "temp_range": "18–25°C",
            },
        },
        "abc_pareto": abc_analysis,
        "near_expiry_alerts": sorted(near_expiry_alerts, key=lambda x: x["days_left"]),
        "low_stock_alerts": low_stock_alerts,
    }


@router.post("/api/eoq/calculate")
def calculate_eoq_endpoint(req: EoqCalculateRequest) -> dict[str, Any]:
    """Calculate Chapter 2 EOQ models: BASIC, EPQ, or DISCOUNT."""
    mode = req.mode.strip().upper()
    try:
        if mode == "BASIC":
            if req.H is None:
                raise ValueError("H (holding cost per unit/year) is required for BASIC mode")
            return calculate_eoq_basic(
                D=req.D,
                S=req.S,
                H=req.H,
                unit_price=req.unit_price,
                working_days=req.working_days,
                lead_time_days=req.lead_time_days,
                safety_stock=req.safety_stock,
            )
        if mode == "EPQ":
            if req.H is None or req.d is None or req.p is None:
                raise ValueError("H, d, and p are required for EPQ mode")
            return calculate_epq(
                D=req.D,
                S=req.S,
                H=req.H,
                d=req.d,
                p=req.p,
                unit_price=req.unit_price,
                working_days=req.working_days,
            )
        if mode == "DISCOUNT":
            return calculate_eoq_quantity_discount(
                D=req.D,
                S=req.S,
                price_breaks=[b.model_dump() for b in req.price_breaks],
                holding_rate=req.holding_rate,
                fixed_H=req.fixed_H,
            )
        raise ValueError(f"Unsupported EOQ mode '{req.mode}'")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/api/stock-cards/{product_id}")
def get_stock_card(product_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return Form S08-DNN Stock Card ledger for a SKU."""
    prod = db.query(Product).filter(Product.id == product_id).first()
    if prod is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy SKU")

    rows = (
        db.query(StockCard)
        .filter(StockCard.product_id == product_id)
        .order_by(StockCard.tx_date.asc(), StockCard.id.asc())
        .all()
    )
    return {
        "product_id": prod.id,
        "sku": prod.sku,
        "product_name": prod.name,
        "unit": prod.unit,
        "rows": [
            {
                "id": r.id,
                "tx_date": r.tx_date.strftime("%Y-%m-%d %H:%M"),
                "doc_number": r.doc_number,
                "tx_type": r.tx_type,
                "description": r.description,
                "qty_in": r.qty_in,
                "qty_out": r.qty_out,
                "balance_after": r.balance_after,
                "unit_cost_vnd": r.unit_cost_vnd,
            }
            for r in rows
        ],
    }


def _cleanup_temp_file(path: Path) -> None:
    try:
        if path.exists():
            path.unlink()
    except OSError:
        pass


@router.get("/api/documents/{doc_type}/{record_id}/export-xlsx")
def export_document_excel(
    doc_type: str,
    record_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> FileResponse:
    """Export standard accounting warehouse documents (01-VT, 02-VT, S08-DNN, AUDIT, LOAD_PLAN) as .xlsx."""
    dtype = doc_type.strip().upper()
    payload: dict[str, Any] = {}

    if dtype == "01-VT":
        order = (
            db.query(InboundOrder)
            .options(joinedload(InboundOrder.items).joinedload(InboundItem.product))
            .filter(InboundOrder.id == record_id)
            .first()
        )
        if order is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy phiếu nhập kho")
        payload = {
            "doc_number": order.doc_number,
            "created_at": order.created_at.strftime("%Y-%m-%d"),
            "deliverer_name": order.deliverer_name,
            "vehicle_no": order.vehicle_no,
            "items": [
                {
                    "product_name": it.product.name if it.product else "",
                    "sku": it.product.sku if it.product else "",
                    "unit": it.product.unit if it.product else "",
                    "doc_qty": it.doc_qty,
                    "actual_qty": it.actual_qty,
                    "unit_price_vnd": it.unit_price_vnd,
                }
                for it in order.items
            ],
        }
    elif dtype == "02-VT":
        order = (
            db.query(OutboundOrder)
            .options(
                joinedload(OutboundOrder.items).joinedload(OutboundItem.product),
                joinedload(OutboundOrder.items).joinedload(OutboundItem.lot).joinedload(InventoryLot.location),
            )
            .filter(OutboundOrder.id == record_id)
            .first()
        )
        if order is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy phiếu xuất kho")
        payload = {
            "doc_number": order.doc_number,
            "customer_name": order.customer_name,
            "reason": order.reason,
            "strategy": order.strategy,
            "items": [
                {
                    "product_name": it.product.name if it.product else "",
                    "sku": it.product.sku if it.product else "",
                    "lot_code": it.lot.lot_code if it.lot else "",
                    "location_code": it.lot.location.location_code if (it.lot and it.lot.location) else "",
                    "requested_qty": it.requested_qty,
                    "actual_qty": it.actual_qty,
                    "unit_price_vnd": it.unit_price_vnd,
                    "line_total_vnd": it.line_total_vnd,
                }
                for it in order.items
            ],
        }
    elif dtype == "S08-DNN":
        payload = get_stock_card(record_id, db)
    elif dtype == "AUDIT":
        session = (
            db.query(AuditSession)
            .options(
                joinedload(AuditSession.items).joinedload(AuditItem.location),
                joinedload(AuditSession.items).joinedload(AuditItem.lot),
                joinedload(AuditSession.items).joinedload(AuditItem.product),
            )
            .filter(AuditSession.id == record_id)
            .first()
        )
        if session is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy biên bản kiểm kê")
        payload = {
            "audit_code": session.audit_code,
            "scope_type": session.scope_type,
            "ira_percent": session.ira_percent,
            "items": [
                {
                    "location_code": it.location.location_code if it.location else "",
                    "sku": it.product.sku if it.product else "",
                    "lot_code": it.lot.lot_code if it.lot else "",
                    "book_qty": it.book_qty,
                    "actual_qty": it.actual_qty,
                    "variance_qty": it.variance_qty,
                    "variance_type": it.variance_type,
                    "variance_value_vnd": it.variance_value_vnd,
                }
                for it in session.items
            ],
        }
    elif dtype == "LOAD_PLAN":
        import json as _json

        plan = db.query(ContainerPlan).filter(ContainerPlan.id == record_id).first()
        if plan is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy sơ đồ đóng container")
        payload = {
            "plan_code": plan.plan_code,
            "container_type": plan.container_type,
            "volume_utilization_pct": plan.volume_utilization_pct,
            "total_cargo_weight_kg": plan.total_cargo_weight_kg,
            "is_balanced": plan.is_balanced,
            "placements": _json.loads(plan.placements_json),
        }
    else:
        raise HTTPException(status_code=400, detail=f"Loại chứng từ '{doc_type}' không được hỗ trợ")

    tmp_file = Path(tempfile.gettempdir()) / f"vinamilk_{dtype}_{record_id}_{uuid.uuid4().hex[:6]}.xlsx"
    export_document_to_xlsx(dtype, payload, tmp_file)
    background_tasks.add_task(_cleanup_temp_file, tmp_file)

    return FileResponse(
        path=tmp_file,
        filename=f"{dtype}_{record_id}.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@router.post("/api/uploads/evidence")
async def upload_camera_evidence(
    file: UploadFile | None = File(default=None),
    payload: EvidenceBase64Upload | None = None,
) -> dict[str, str]:
    """Save Camera QC / Audit snapshot safely inside UPLOADS_DIR."""
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    if file is not None:
        ext = Path(file.filename or "evidence.png").suffix.lower()
        if ext not in {".png", ".jpg", ".jpeg", ".webp"}:
            ext = ".png"
        fname = f"cam_{uuid.uuid4().hex[:12]}{ext}"
        content = await file.read()
        (UPLOADS_DIR / fname).write_bytes(content)
        return {"filename": fname, "url": f"/uploads/{fname}"}

    if payload is not None:
        raw_b64 = payload.image_base64.split(",")[-1]
        try:
            content = base64.b64decode(raw_b64)
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Dữ liệu ảnh base64 không hợp lệ") from exc
        fname = f"cam_{uuid.uuid4().hex[:12]}.png"
        (UPLOADS_DIR / fname).write_bytes(content)
        return {"filename": fname, "url": f"/uploads/{fname}"}

    raise HTTPException(status_code=400, detail="Vui lòng gửi file ảnh hoặc dữ liệu base64")
