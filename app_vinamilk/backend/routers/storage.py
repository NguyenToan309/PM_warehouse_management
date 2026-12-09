"""M4 Putaway slotting suggestions, lot assignment, and 3D Crane/AGV animation path API."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app_vinamilk.backend.database import get_db
from app_vinamilk.backend.models import InventoryLot, Location, WarehouseConfig
from app_vinamilk.backend.schemas import InventoryMoveRequest, PutawayAssignRequest, PutawaySuggestRequest
from shared_core.capacity import check_load_safety
from shared_core.strategies import suggest_putaway_location

router = APIRouter(tags=["M4: Putaway & Storage"])


def _build_putaway_waypoints(from_loc: Location | None, to_loc: Location) -> list[dict[str, float | str]]:
    """Generate 3D animation waypoints from RC/origin -> QC -> Aisle entry -> Rack Bay/Level."""
    start_x = from_loc.pos_x if from_loc else -14.0
    start_z = from_loc.pos_z if from_loc else -14.0
    return [
        {"stage": "RC_PICKUP", "x": start_x, "y": 0.4, "z": start_z, "actor": "AGV"},
        {"stage": "QC_CHECK", "x": -6.0, "y": 0.4, "z": -14.0, "actor": "AGV"},
        {"stage": "AISLE_HANDOFF", "x": to_loc.pos_x, "y": 0.4, "z": 10.5, "actor": "AGV"},
        {"stage": "CRANE_TRAVEL", "x": to_loc.pos_x, "y": 0.4, "z": to_loc.pos_z, "actor": "CRANE"},
        {"stage": "CRANE_LIFT", "x": to_loc.pos_x, "y": to_loc.pos_y, "z": to_loc.pos_z, "actor": "CRANE"},
    ]


@router.post("/api/putaway/suggest")
def suggest_putaway(req: PutawaySuggestRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Suggest optimal storage location for a lot according to FEFO/FIFO/LIFO/ABC/JIT."""
    lot = (
        db.query(InventoryLot)
        .options(joinedload(InventoryLot.product))
        .filter(InventoryLot.id == req.lot_id)
        .first()
    )
    if lot is None or lot.product is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy lô hàng")

    locations = (
        db.query(Location)
        .options(joinedload(Location.zone), joinedload(Location.lots))
        .all()
    )

    candidates = []
    for loc in locations:
        cur_qty = sum(l.qty_units for l in loc.lots if l.qty_units > 0 and l.id != lot.id)
        candidates.append(
            {
                "id": loc.id,
                "location_code": loc.location_code,
                "zone_code": loc.zone.code,
                "zone_type": loc.zone.zone_type,
                "aisle": loc.aisle,
                "bay": loc.bay,
                "level": loc.level,
                "current_qty": cur_qty,
                "is_locked": loc.is_locked,
                "max_weight_kg": loc.max_weight_kg,
                "abc_zone": loc.abc_zone,
            }
        )

    try:
        best = suggest_putaway_location(
            lot_info={
                "storage_zone_type": lot.product.storage_zone_type,
                "weight_kg": lot.weight_kg,
                "abc_class": lot.product.abc_class,
                "exp_date": lot.exp_date,
                "is_jit": req.is_jit,
            },
            candidate_locations=candidates,
            strategy=req.strategy,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if best is None:
        raise HTTPException(status_code=409, detail="Không còn vị trí trống phù hợp vùng nhiệt độ / tải trọng")

    return {
        "lot_id": lot.id,
        "lot_code": lot.lot_code,
        "strategy": req.strategy.upper(),
        "suggested_location": best,
    }


@router.post("/api/putaway/assign")
def assign_putaway(req: PutawayAssignRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Assign a lot to a warehouse location with temperature & load safety verification."""
    lot = (
        db.query(InventoryLot)
        .options(joinedload(InventoryLot.product), joinedload(InventoryLot.location))
        .filter(InventoryLot.id == req.lot_id)
        .first()
    )
    if lot is None or lot.product is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy lô hàng")

    target = (
        db.query(Location)
        .options(joinedload(Location.zone), joinedload(Location.lots))
        .filter(Location.id == req.location_id)
        .first()
    )
    if target is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy vị trí đích")
    if target.is_locked:
        raise HTTPException(status_code=400, detail=f"Vị trí {target.location_code} đang bị KHÓA")

    occupying = [l for l in target.lots if l.qty_units > 0 and l.id != lot.id]
    if occupying:
        raise HTTPException(status_code=409, detail=f"Vị trí {target.location_code} đang chứa pallet khác")

    if target.zone.code in ("CL", "ST") and target.zone.code != lot.product.storage_zone_type:
        raise HTTPException(
            status_code=400,
            detail=f"Sai vùng nhiệt độ: SKU {lot.product.sku} yêu cầu khu {lot.product.storage_zone_type}, không thể xếp vào {target.zone.code}",
        )

    cfg = db.query(WarehouseConfig).order_by(WarehouseConfig.id.desc()).first()
    max_level_w = cfg.max_level_weight_kg if cfg else 6000.0
    level_lots = (
        db.query(InventoryLot)
        .join(Location, InventoryLot.location_id == Location.id)
        .filter(
            Location.aisle == target.aisle,
            Location.level == target.level,
            InventoryLot.qty_units > 0,
            InventoryLot.id != lot.id,
        )
        .all()
    )
    level_cur_w = sum(l.weight_kg for l in level_lots)
    safety = check_load_safety(lot.weight_kg, target.max_weight_kg, level_cur_w, max_level_w)
    if not safety["is_safe"]:
        raise HTTPException(status_code=400, detail="; ".join(safety["warnings"]))

    prev_loc = lot.location
    lot.location_id = target.id
    db.commit()

    return {
        "ok": True,
        "lot_code": lot.lot_code,
        "pallet_code": lot.pallet_code,
        "from_location": prev_loc.location_code if prev_loc else "RC-DOCK",
        "to_location": target.location_code,
        "load_safety": safety,
        "animation_waypoints": _build_putaway_waypoints(prev_loc, target),
    }


@router.post("/api/inventory/move")
def move_inventory_lot(req: InventoryMoveRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Move an existing lot to another location."""
    return assign_putaway(PutawayAssignRequest(lot_id=req.lot_id, location_id=req.target_location_id), db)
