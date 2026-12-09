"""M6 Container 3D Packing & Load Plan API."""

from __future__ import annotations

import json
import math
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app_vinamilk.backend.database import get_db
from app_vinamilk.backend.models import ContainerPlan, OutboundItem, OutboundOrder
from app_vinamilk.backend.schemas import ContainerPackRequest
from shared_core.container_packing import CONTAINER_SPECS, pack_container_3d

router = APIRouter(prefix="/api/container", tags=["M6: Container 3D"])

_PALETTE = ["#0284c7", "#1d4ed8", "#0d9488", "#6366f1", "#f59e0b", "#16a34a"]


def _serialize_plan(plan: ContainerPlan) -> dict[str, Any]:
    return {
        "id": plan.id,
        "plan_code": plan.plan_code,
        "outbound_order_id": plan.outbound_order_id,
        "container_type": plan.container_type,
        "inner_l_cm": plan.inner_l_cm,
        "inner_w_cm": plan.inner_w_cm,
        "inner_h_cm": plan.inner_h_cm,
        "max_payload_kg": plan.max_payload_kg,
        "total_cargo_weight_kg": plan.total_cargo_weight_kg,
        "volume_utilization_pct": plan.volume_utilization_pct,
        "weight_utilization_pct": plan.weight_utilization_pct,
        "cog_x_cm": plan.cog_x_cm,
        "cog_y_cm": plan.cog_y_cm,
        "cog_z_cm": plan.cog_z_cm,
        "is_balanced": plan.is_balanced,
        "placements": json.loads(plan.placements_json),
        "unplaced": json.loads(plan.unplaced_json),
        "created_at": plan.created_at.isoformat(),
    }


@router.get("/specs")
def get_container_specs() -> dict[str, Any]:
    """Return available container types and internal dimensions."""
    return CONTAINER_SPECS


@router.get("/plans")
def list_container_plans(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """List saved container load plans."""
    plans = db.query(ContainerPlan).order_by(ContainerPlan.id.desc()).all()
    return [_serialize_plan(p) for p in plans]


@router.get("/plans/{plan_id}")
def get_container_plan(plan_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Get a single container load plan."""
    plan = db.query(ContainerPlan).filter(ContainerPlan.id == plan_id).first()
    if plan is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phương án đóng container")
    return _serialize_plan(plan)


@router.post("/pack")
def pack_container(req: ContainerPackRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Run 3D container packing from an outbound order or custom pallet list and save plan."""
    pack_items: list[dict[str, Any]] = []

    if req.outbound_order_id is not None and not req.items:
        order = (
            db.query(OutboundOrder)
            .options(joinedload(OutboundOrder.items).joinedload(OutboundItem.product), joinedload(OutboundOrder.items).joinedload(OutboundItem.lot))
            .filter(OutboundOrder.id == req.outbound_order_id)
            .first()
        )
        if order is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy phiếu xuất kho")

        for idx, it in enumerate(order.items):
            prod = it.product
            if prod is None:
                continue
            qty_units = it.actual_qty or it.requested_qty
            num_pallets = max(1, math.ceil(qty_units / prod.units_per_pallet))
            wt_per_pallet = round((qty_units * prod.unit_weight_kg) / num_pallets + 25.0, 2)
            pack_items.append(
                {
                    "sku": prod.sku,
                    "name": prod.name,
                    "lot_code": it.lot.lot_code if it.lot else "",
                    "pallet_code": it.lot.pallet_code if it.lot else f"PLT-{idx+1:02d}",
                    "length_cm": prod.length_cm,
                    "width_cm": prod.width_cm,
                    "height_cm": min(prod.height_cm, 115.0) if prod.stackable else prod.height_cm,
                    "weight_kg": wt_per_pallet,
                    "qty": num_pallets,
                    "stackable": prod.stackable,
                    "color": _PALETTE[idx % len(_PALETTE)],
                }
            )
    else:
        for idx, ci in enumerate(req.items):
            d = ci.model_dump()
            if not d.get("color"):
                d["color"] = _PALETTE[idx % len(_PALETTE)]
            pack_items.append(d)

    if not pack_items:
        raise HTTPException(status_code=400, detail="Danh sách hàng đóng container đang trống")

    try:
        res = pack_container_3d(req.container_type, pack_items)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    date_tag = date.today().strftime("%Y%m%d")
    seq = db.query(ContainerPlan).count() + 1
    plan_code = f"CONT-{date_tag}-{seq:03d}"
    while db.query(ContainerPlan).filter(ContainerPlan.plan_code == plan_code).first():
        seq += 1
        plan_code = f"CONT-{date_tag}-{seq:03d}"

    plan = ContainerPlan(
        plan_code=plan_code,
        outbound_order_id=req.outbound_order_id,
        container_type=res["container_type"],
        inner_l_cm=res["inner_l_cm"],
        inner_w_cm=res["inner_w_cm"],
        inner_h_cm=res["inner_h_cm"],
        max_payload_kg=res["max_payload_kg"],
        total_cargo_weight_kg=res["total_cargo_weight_kg"],
        volume_utilization_pct=res["volume_utilization_pct"],
        weight_utilization_pct=res["weight_utilization_pct"],
        cog_x_cm=res["cog_x_cm"],
        cog_y_cm=res["cog_y_cm"],
        cog_z_cm=res["cog_z_cm"],
        is_balanced=res["is_balanced"],
        placements_json=json.dumps(res["placements"], ensure_ascii=False),
        unplaced_json=json.dumps(res["unplaced"], ensure_ascii=False),
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)

    out = _serialize_plan(plan)
    out["placed_count"] = res["placed_count"]
    out["unplaced_count"] = res["unplaced_count"]
    out["cog_x_offset_pct"] = res["cog_x_offset_pct"]
    out["cog_y_offset_pct"] = res["cog_y_offset_pct"]
    out["container_name"] = res["container_name"]
    return out
