"""M1 Warehouse configuration, 4-step capacity calculator, and 2D/3D warehouse map API."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app_vinamilk.backend.database import get_db
from app_vinamilk.backend.models import InventoryLot, Location, WarehouseConfig, Zone
from app_vinamilk.backend.schemas import CapacityCalcRequest, LocationLockRequest, WarehouseConfigOut
from app_vinamilk.backend.seed import generate_standard_locations
from shared_core.capacity import CapacityInput, calculate_warehouse_capacity
from shared_core.strategies import compute_location_status

router = APIRouter(prefix="/api/warehouse", tags=["M1: Warehouse"])


@router.get("/config", response_model=WarehouseConfigOut)
def get_warehouse_config(db: Session = Depends(get_db)) -> WarehouseConfig:
    """Return active warehouse configuration."""
    cfg = db.query(WarehouseConfig).order_by(WarehouseConfig.id.desc()).first()
    if cfg is None:
        raise HTTPException(status_code=404, detail="Chưa có cấu hình kho")
    return cfg


@router.post("/calculate-capacity")
def preview_capacity(req: CapacityCalcRequest) -> dict[str, Any]:
    """Run the 4-step capacity calculator without persisting to DB."""
    try:
        res = calculate_warehouse_capacity(
            CapacityInput(
                usable_length_m=req.usable_length_m,
                usable_width_m=req.usable_width_m,
                usable_height_m=req.usable_height_m,
                aisle_width_m=req.aisle_width_m,
                rack_depth_m=req.rack_depth_m,
                pallet_length_m=req.pallet_length_m,
                pallet_width_m=req.pallet_width_m,
                pallet_height_m=req.pallet_height_m,
                safety_clearance_m=req.safety_clearance_m,
                max_pallet_weight_kg=req.max_pallet_weight_kg,
                deducted_area_m2=req.deducted_area_m2,
                rack_length_m=req.rack_length_m,
                total_aisle_width_m=req.total_aisle_width_m,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "calc_aisles": res.calc_aisles,
        "calc_bays_per_aisle": res.calc_bays_per_aisle,
        "calc_levels": res.calc_levels,
        "calc_total_pallets": res.calc_total_pallets,
        "calc_total_weight_kg": res.calc_total_weight_kg,
        "calc_total_weight_tons": res.calc_total_weight_tons,
        "effective_area_m2": res.effective_area_m2,
        "volume_m3": res.volume_m3,
    }


@router.post("/apply-config")
def apply_warehouse_config(req: CapacityCalcRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Persist new warehouse configuration and optionally regenerate empty grid."""
    calc = preview_capacity(req)
    cfg = db.query(WarehouseConfig).order_by(WarehouseConfig.id.desc()).first()
    if cfg is None:
        cfg = WarehouseConfig(
            name=req.name,
            length_m=req.usable_length_m,
            width_m=req.usable_width_m,
            usable_height_m=req.usable_height_m,
            deducted_area_m2=req.deducted_area_m2,
            rack_type=req.rack_type,
            aisle_width_m=req.aisle_width_m,
            rack_depth_m=req.rack_depth_m,
            pallet_length_m=req.pallet_length_m,
            pallet_width_m=req.pallet_width_m,
            pallet_height_m=req.pallet_height_m,
            safety_clearance_m=req.safety_clearance_m,
            max_pallet_weight_kg=req.max_pallet_weight_kg,
            max_level_weight_kg=req.max_level_weight_kg,
            calc_aisles=calc["calc_aisles"],
            calc_bays_per_aisle=calc["calc_bays_per_aisle"],
            calc_levels=calc["calc_levels"],
            calc_total_pallets=calc["calc_total_pallets"],
            calc_total_weight_kg=calc["calc_total_weight_kg"],
        )
        db.add(cfg)
    else:
        cfg.name = req.name
        cfg.length_m = req.usable_length_m
        cfg.width_m = req.usable_width_m
        cfg.usable_height_m = req.usable_height_m
        cfg.deducted_area_m2 = req.deducted_area_m2
        cfg.rack_type = req.rack_type
        cfg.aisle_width_m = req.aisle_width_m
        cfg.rack_depth_m = req.rack_depth_m
        cfg.pallet_length_m = req.pallet_length_m
        cfg.pallet_width_m = req.pallet_width_m
        cfg.pallet_height_m = req.pallet_height_m
        cfg.safety_clearance_m = req.safety_clearance_m
        cfg.max_pallet_weight_kg = req.max_pallet_weight_kg
        cfg.max_level_weight_kg = req.max_level_weight_kg
        cfg.calc_aisles = calc["calc_aisles"]
        cfg.calc_bays_per_aisle = calc["calc_bays_per_aisle"]
        cfg.calc_levels = calc["calc_levels"]
        cfg.calc_total_pallets = calc["calc_total_pallets"]
        cfg.calc_total_weight_kg = calc["calc_total_weight_kg"]

    regenerated = False
    if req.regenerate_grid:
        active_lots = db.query(InventoryLot).filter(InventoryLot.qty_units > 0).count()
        if active_lots > 0:
            raise HTTPException(
                status_code=400,
                detail="Không thể tái sinh lưới vị trí khi kho đang có hàng tồn. Hãy xuất hết hoặc reset demo trước.",
            )
        db.query(Location).delete()
        db.flush()
        zones_by_code = {z.code: z for z in db.query(Zone).all()}
        generate_standard_locations(
            db,
            zones_by_code,
            aisles=min(max(calc["calc_aisles"], 2), 12),
            bays=min(max(calc["calc_bays_per_aisle"], 2), 12),
            levels=min(max(calc["calc_levels"], 2), 8),
        )
        regenerated = True

    db.commit()
    db.refresh(cfg)
    return {"config": WarehouseConfigOut.model_validate(cfg), "calc": calc, "regenerated_grid": regenerated}


@router.get("/map")
def get_warehouse_map(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return all 9 zones, 264+ locations with computed status, lot details, and weight/pallet totals."""
    zones = db.query(Zone).order_by(Zone.id).all()
    locations = (
        db.query(Location)
        .options(
            joinedload(Location.zone),
            joinedload(Location.lots).joinedload(InventoryLot.product),
            joinedload(Location.lots).joinedload(InventoryLot.rfid_tags),
        )
        .order_by(Location.id)
        .all()
    )

    today = date.today()
    status_counts: dict[str, int] = defaultdict(int)
    zone_stats: dict[str, dict[str, Any]] = {
        z.code: {"zone_code": z.code, "zone_name": z.name, "pallets": 0, "weight_kg": 0.0, "total_slots": 0}
        for z in zones
    }
    aisle_stats: dict[str, dict[str, Any]] = defaultdict(lambda: {"aisle": "", "pallets": 0, "weight_kg": 0.0, "slots": 0})
    level_stats: dict[str, dict[str, Any]] = defaultdict(lambda: {"level": "", "pallets": 0, "weight_kg": 0.0})

    total_pallets = 0
    total_weight_kg = 0.0
    location_rows: list[dict[str, Any]] = []

    for loc in locations:
        active_lots = [l for l in loc.lots if l.qty_units > 0 and l.status in ("IN_STOCK", "RESERVED")]
        cur_qty = sum(l.qty_units for l in active_lots)
        cur_weight = sum(l.weight_kg for l in active_lots)
        primary_lot = active_lots[0] if active_lots else None

        max_cap = primary_lot.product.units_per_pallet if primary_lot and primary_lot.product else loc.max_capacity_units
        near_days = 7 if (primary_lot and primary_lot.product and primary_lot.product.shelf_life_days <= 20) else 30
        status_label = compute_location_status(
            is_locked=loc.is_locked,
            current_qty=cur_qty,
            max_capacity=max_cap,
            exp_date=primary_lot.exp_date if primary_lot else None,
            today=today,
            near_expiry_days=near_days,
        )
        status_counts[status_label] += 1

        zcode = loc.zone.code
        zone_stats[zcode]["total_slots"] += 1
        if primary_lot is not None:
            p_count = len(active_lots)
            total_pallets += p_count
            total_weight_kg += cur_weight
            zone_stats[zcode]["pallets"] += p_count
            zone_stats[zcode]["weight_kg"] = round(zone_stats[zcode]["weight_kg"] + cur_weight, 2)

            if loc.aisle != "A00":
                aisle_stats[loc.aisle]["aisle"] = loc.aisle
                aisle_stats[loc.aisle]["pallets"] += p_count
                aisle_stats[loc.aisle]["weight_kg"] = round(aisle_stats[loc.aisle]["weight_kg"] + cur_weight, 2)
                level_stats[loc.level]["level"] = loc.level
                level_stats[loc.level]["pallets"] += p_count
                level_stats[loc.level]["weight_kg"] = round(level_stats[loc.level]["weight_kg"] + cur_weight, 2)

        if loc.aisle != "A00":
            aisle_stats[loc.aisle]["aisle"] = loc.aisle
            aisle_stats[loc.aisle]["slots"] += 1

        lot_payload = None
        if primary_lot is not None:
            epc = primary_lot.rfid_tags[0].epc_code if primary_lot.rfid_tags else None
            lot_payload = {
                "id": primary_lot.id,
                "lot_code": primary_lot.lot_code,
                "pallet_code": primary_lot.pallet_code,
                "rfid_epc": epc,
                "product_id": primary_lot.product_id,
                "sku": primary_lot.product.sku if primary_lot.product else "",
                "product_name": primary_lot.product.name if primary_lot.product else "",
                "abc_class": primary_lot.product.abc_class if primary_lot.product else "B",
                "qty_units": primary_lot.qty_units,
                "units_per_pallet": primary_lot.product.units_per_pallet if primary_lot.product else max_cap,
                "weight_kg": primary_lot.weight_kg,
                "mfg_date": str(primary_lot.mfg_date),
                "exp_date": str(primary_lot.exp_date),
                "days_to_expiry": (primary_lot.exp_date - today).days,
            }

        location_rows.append(
            {
                "id": loc.id,
                "zone_code": zcode,
                "zone_name": loc.zone.name,
                "aisle": loc.aisle,
                "bay": loc.bay,
                "level": loc.level,
                "bin": loc.bin,
                "short_code": loc.short_code,
                "location_code": loc.location_code,
                "max_capacity_units": max_cap,
                "max_weight_kg": loc.max_weight_kg,
                "current_qty": cur_qty,
                "current_weight_kg": round(cur_weight, 2),
                "is_locked": loc.is_locked,
                "lock_reason": loc.lock_reason,
                "status": status_label,
                "abc_zone": loc.abc_zone,
                "pos_x": loc.pos_x,
                "pos_y": loc.pos_y,
                "pos_z": loc.pos_z,
                "lot": lot_payload,
            }
        )

    return {
        "zones": [
            {
                "id": z.id,
                "code": z.code,
                "name": z.name,
                "zone_type": z.zone_type,
                "temp_min_c": z.temp_min_c,
                "temp_max_c": z.temp_max_c,
                "color_hex": z.color_hex,
                "description": z.description,
            }
            for z in zones
        ],
        "locations": location_rows,
        "summary": {
            "total_locations": len(locations),
            "total_pallets": total_pallets,
            "total_weight_kg": round(total_weight_kg, 2),
            "total_weight_tons": round(total_weight_kg / 1000.0, 3),
            "status_counts": dict(status_counts),
            "by_zone": list(zone_stats.values()),
            "by_aisle": sorted(aisle_stats.values(), key=lambda x: x["aisle"]),
            "by_level": sorted(level_stats.values(), key=lambda x: x["level"]),
        },
    }


@router.patch("/locations/{location_id}/lock")
def toggle_location_lock(
    location_id: int,
    req: LocationLockRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Lock or unlock a warehouse location."""
    loc = db.query(Location).filter(Location.id == location_id).first()
    if loc is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy vị trí")
    loc.is_locked = req.is_locked
    loc.lock_reason = req.lock_reason if req.is_locked else None
    db.commit()
    db.refresh(loc)
    return {
        "id": loc.id,
        "location_code": loc.location_code,
        "is_locked": loc.is_locked,
        "lock_reason": loc.lock_reason,
    }
