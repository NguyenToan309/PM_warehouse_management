"""M6 Step 4 Outbound picking, Camera FEFO verification, valuation, and Form 02-VT + S08-DNN."""

from __future__ import annotations

import json
from datetime import date, datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app_vinamilk.backend.database import get_db
from app_vinamilk.backend.models import (
    InventoryLot,
    Location,
    OutboundItem,
    OutboundOrder,
    Product,
    RfidTag,
    StockCard,
)
from app_vinamilk.backend.schemas import OutboundOrderCreate, OutboundVerifyScanRequest
from shared_core.documents import amount_to_vietnamese_words
from shared_core.strategies import allocate_outbound_lots, check_fefo_compliance
from shared_core.valuation import value_fifo, value_specific, value_weighted_average

router = APIRouter(prefix="/api/outbound", tags=["M6: Outbound"])


def _serialize_outbound(order: OutboundOrder) -> dict[str, Any]:
    total_amt = sum(it.line_total_vnd for it in order.items) or order.total_amount_vnd
    return {
        "id": order.id,
        "doc_number": order.doc_number,
        "customer_name": order.customer_name,
        "customer_address": order.customer_address,
        "reason": order.reason,
        "strategy": order.strategy,
        "valuation_method": order.valuation_method,
        "status": order.status,
        "total_amount_vnd": round(total_amt, 2),
        "total_amount_words": amount_to_vietnamese_words(round(total_amt)),
        "created_at": order.created_at.isoformat(),
        "shipped_at": order.shipped_at.isoformat() if order.shipped_at else None,
        "items": [
            {
                "id": it.id,
                "product_id": it.product_id,
                "sku": it.product.sku if it.product else "",
                "product_name": it.product.name if it.product else "",
                "unit": it.product.unit if it.product else "",
                "lot_id": it.lot_id,
                "lot_code": it.lot.lot_code if it.lot else "",
                "pallet_code": it.lot.pallet_code if it.lot else "",
                "location_code": it.lot.location.location_code if (it.lot and it.lot.location) else "",
                "exp_date": str(it.lot.exp_date) if it.lot else None,
                "requested_qty": it.requested_qty,
                "actual_qty": it.actual_qty,
                "unit_price_vnd": it.unit_price_vnd,
                "line_total_vnd": it.line_total_vnd,
                "fefo_verified": it.fefo_verified,
            }
            for it in order.items
        ],
    }


@router.get("")
def list_outbound_orders(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """List all outbound orders."""
    orders = (
        db.query(OutboundOrder)
        .options(
            joinedload(OutboundOrder.items).joinedload(OutboundItem.product),
            joinedload(OutboundOrder.items).joinedload(OutboundItem.lot).joinedload(InventoryLot.location),
        )
        .order_by(OutboundOrder.id.desc())
        .all()
    )
    return [_serialize_outbound(o) for o in orders]


@router.get("/{order_id}")
def get_outbound_order(order_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return details of an outbound order (Form 02-VT)."""
    order = (
        db.query(OutboundOrder)
        .options(
            joinedload(OutboundOrder.items).joinedload(OutboundItem.product),
            joinedload(OutboundOrder.items).joinedload(OutboundItem.lot).joinedload(InventoryLot.location),
        )
        .filter(OutboundOrder.id == order_id)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu xuất kho")
    return _serialize_outbound(order)


@router.post("")
def create_outbound_order(req: OutboundOrderCreate, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Create a new outbound order."""
    date_tag = date.today().strftime("%Y%m%d")
    seq = db.query(OutboundOrder).count() + 1
    doc_number = f"PXK-{date_tag}-{seq:03d}"
    while db.query(OutboundOrder).filter(OutboundOrder.doc_number == doc_number).first():
        seq += 1
        doc_number = f"PXK-{date_tag}-{seq:03d}"

    order = OutboundOrder(
        doc_number=doc_number,
        customer_name=req.customer_name,
        customer_address=req.customer_address,
        reason=req.reason,
        strategy=req.strategy.upper(),
        valuation_method=req.valuation_method.upper(),
        status="DRAFT",
    )
    db.add(order)
    db.flush()

    for it_in in req.items:
        prod = db.query(Product).filter(Product.id == it_in.product_id).first()
        if prod is None:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy sản phẩm ID {it_in.product_id}")
        lot_id = None
        if it_in.specific_lot_code:
            lot = db.query(InventoryLot).filter(InventoryLot.lot_code == it_in.specific_lot_code).first()
            if lot:
                lot_id = lot.id
        db.add(
            OutboundItem(
                outbound_order_id=order.id,
                product_id=prod.id,
                lot_id=lot_id,
                requested_qty=it_in.requested_qty,
                actual_qty=0,
                unit_price_vnd=prod.unit_cost_vnd,
                line_total_vnd=0.0,
            )
        )

    db.commit()
    return get_outbound_order(order.id, db)


@router.post("/{order_id}/allocate")
def allocate_outbound_order(order_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Allocate inventory lots for picking according to order strategy (FEFO/FIFO/LIFO/SPECIFIC)."""
    order = (
        db.query(OutboundOrder)
        .options(joinedload(OutboundOrder.items).joinedload(OutboundItem.product))
        .filter(OutboundOrder.id == order_id)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu xuất kho")
    if order.status == "SHIPPED":
        raise HTTPException(status_code=400, detail="Đơn xuất đã hoàn tất trước đó")

    # Group original requested quantities per product so re-allocation is idempotent
    req_by_prod: dict[int, int] = {}
    specific_lot_by_prod: dict[int, str | None] = {}
    for it in order.items:
        req_by_prod[it.product_id] = req_by_prod.get(it.product_id, 0) + it.requested_qty
        if it.lot_id and it.product_id not in specific_lot_by_prod:
            lot_obj = db.query(InventoryLot).filter(InventoryLot.id == it.lot_id).first()
            specific_lot_by_prod[it.product_id] = lot_obj.lot_code if lot_obj else None

    db.query(OutboundItem).filter(OutboundItem.outbound_order_id == order.id).delete()
    db.flush()

    shortages: list[dict[str, Any]] = []
    for prod_id, total_req in req_by_prod.items():
        lots = (
            db.query(InventoryLot)
            .options(joinedload(InventoryLot.location))
            .filter(InventoryLot.product_id == prod_id, InventoryLot.qty_units > 0, InventoryLot.status == "IN_STOCK")
            .all()
        )
        lot_dicts = [
            {
                "id": l.id,
                "lot_code": l.lot_code,
                "pallet_code": l.pallet_code,
                "location_code": l.location.location_code if l.location else "RC",
                "qty_units": l.qty_units,
                "exp_date": l.exp_date,
                "received_at": l.received_at,
                "unit_cost_vnd": l.unit_cost_vnd,
                "status": l.status,
            }
            for l in lots
        ]
        res = allocate_outbound_lots(
            lot_dicts,
            total_req,
            strategy=order.strategy,
            specific_lot_code=specific_lot_by_prod.get(prod_id),
        )
        if not res["is_complete"]:
            prod = db.query(Product).filter(Product.id == prod_id).first()
            shortages.append({"sku": prod.sku if prod else str(prod_id), "shortage_qty": res["shortage_qty"]})

        for alloc in res["allocations"]:
            db.add(
                OutboundItem(
                    outbound_order_id=order.id,
                    product_id=prod_id,
                    lot_id=alloc["lot_id"],
                    requested_qty=alloc["allocated_qty"],
                    actual_qty=alloc["allocated_qty"],
                    unit_price_vnd=alloc["unit_cost_vnd"],
                    line_total_vnd=round(alloc["allocated_qty"] * alloc["unit_cost_vnd"], 2),
                    fefo_verified=False,
                )
            )

    order.status = "PICKING"
    db.commit()
    payload = get_outbound_order(order.id, db)
    payload["shortages"] = shortages
    return payload


@router.post("/{order_id}/verify-scan")
def verify_outbound_scan(
    order_id: int,
    req: OutboundVerifyScanRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Verify scanned pallet/lot via Camera against FEFO rules."""
    order = (
        db.query(OutboundOrder)
        .options(joinedload(OutboundOrder.items).joinedload(OutboundItem.lot))
        .filter(OutboundOrder.id == order_id)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu xuất kho")

    raw = req.code.strip()
    if raw.startswith("{"):
        try:
            parsed = json.loads(raw)
            raw = str(parsed.get("lot_code") or parsed.get("pallet_code") or parsed.get("sku") or raw)
        except json.JSONDecodeError:
            pass
    upper = raw.upper()

    lot = (
        db.query(InventoryLot)
        .options(joinedload(InventoryLot.location))
        .filter((InventoryLot.lot_code == upper) | (InventoryLot.pallet_code == upper))
        .first()
    )
    if lot is None:
        tag = db.query(RfidTag).options(joinedload(RfidTag.lot).joinedload(InventoryLot.location)).filter(RfidTag.epc_code == upper).first()
        if tag and tag.lot:
            lot = tag.lot

    if lot is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy lô/pallet khớp mã '{req.code}'")

    same_sku_lots = (
        db.query(InventoryLot)
        .options(joinedload(InventoryLot.location))
        .filter(InventoryLot.product_id == lot.product_id, InventoryLot.qty_units > 0, InventoryLot.status == "IN_STOCK")
        .all()
    )
    scanned_dict = {
        "lot_code": lot.lot_code,
        "location_code": lot.location.location_code if lot.location else "",
        "exp_date": lot.exp_date,
        "qty_units": lot.qty_units,
    }
    all_dicts = [
        {
            "lot_code": l.lot_code,
            "location_code": l.location.location_code if l.location else "",
            "exp_date": l.exp_date,
            "qty_units": l.qty_units,
        }
        for l in same_sku_lots
    ]

    check = check_fefo_compliance(scanned_dict, all_dicts)

    if check["compliant"]:
        for it in order.items:
            if it.lot_id == lot.id or (req.outbound_item_id and it.id == req.outbound_item_id and it.product_id == lot.product_id):
                it.fefo_verified = True
        db.commit()

    return {
        "order_id": order.id,
        "scanned_lot_code": lot.lot_code,
        "compliant": check["compliant"],
        "earliest_lot": check["earliest_lot"],
        "message": check["message"],
    }


@router.post("/{order_id}/ship")
def ship_outbound_order(order_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Complete outbound shipment, value issued stock, deduct inventory, and log StockCards."""
    order = (
        db.query(OutboundOrder)
        .options(
            joinedload(OutboundOrder.items).joinedload(OutboundItem.product),
            joinedload(OutboundOrder.items).joinedload(OutboundItem.lot).joinedload(InventoryLot.location),
        )
        .filter(OutboundOrder.id == order_id)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu xuất kho")
    if order.status == "SHIPPED":
        raise HTTPException(status_code=400, detail="Phiếu xuất kho đã hoàn tất trước đó")
    if not order.items:
        raise HTTPException(status_code=400, detail="Chưa phân bổ lô hàng cho phiếu xuất")

    now = datetime.now(timezone.utc)
    total_amount = 0.0
    animation_paths: list[dict[str, Any]] = []
    method = order.valuation_method.upper()

    for it in order.items:
        if it.lot is None or it.actual_qty <= 0:
            continue
        lot = it.lot
        if lot.qty_units < it.actual_qty:
            raise HTTPException(
                status_code=400,
                detail=f"Lô {lot.lot_code} không đủ tồn kho ({lot.qty_units} < {it.actual_qty})",
            )

        # Compute valuation according to order.valuation_method
        if method == "WEIGHTED_AVG":
            all_prod_lots = db.query(InventoryLot).filter(InventoryLot.product_id == it.product_id, InventoryLot.qty_units > 0).all()
            open_qty = sum(l.qty_units for l in all_prod_lots)
            avg_res = value_weighted_average(
                opening_qty=open_qty,
                opening_unit_cost=it.product.unit_cost_vnd if it.product else lot.unit_cost_vnd,
                receipts=[],
                total_issued_qty=it.actual_qty,
            )
            unit_val = avg_res["weighted_avg_unit_cost_vnd"]
            line_val = avg_res["total_issued_value_vnd"]
        elif method == "FIFO":
            fifo_res = value_fifo(
                opening_lots=[{"qty": lot.qty_units, "unit_cost_vnd": lot.unit_cost_vnd}],
                movements=[{"type": "OUT", "qty": it.actual_qty}],
            )
            line_val = fifo_res["total_issued_value_vnd"]
            unit_val = line_val / it.actual_qty
        else:
            spec_res = value_specific([{"lot_code": lot.lot_code, "qty": it.actual_qty, "unit_cost_vnd": lot.unit_cost_vnd}])
            line_val = spec_res["total_issued_value_vnd"]
            unit_val = lot.unit_cost_vnd

        it.unit_price_vnd = round(unit_val, 2)
        it.line_total_vnd = round(line_val, 2)
        total_amount += it.line_total_vnd

        from_loc = lot.location
        if from_loc:
            animation_paths.append(
                {
                    "lot_code": lot.lot_code,
                    "pallet_code": lot.pallet_code,
                    "from_location": from_loc.location_code,
                    "waypoints": [
                        {"stage": "CRANE_RETRIEVE", "x": from_loc.pos_x, "y": from_loc.pos_y, "z": from_loc.pos_z, "actor": "CRANE"},
                        {"stage": "CRANE_DOWN", "x": from_loc.pos_x, "y": 0.4, "z": from_loc.pos_z, "actor": "CRANE"},
                        {"stage": "AGV_TO_PK", "x": -2.0, "y": 0.4, "z": 13.0, "actor": "AGV"},
                        {"stage": "AGV_TO_SH", "x": 14.0, "y": 0.4, "z": 13.0, "actor": "AGV"},
                    ],
                }
            )

        lot.qty_units -= it.actual_qty
        lot.weight_kg = round(lot.qty_units * it.product.unit_weight_kg + (25.0 if lot.qty_units > 0 else 0.0), 2)
        if lot.qty_units == 0:
            lot.status = "DEPLETED"
            lot.location_id = None

        prod_lots = db.query(InventoryLot).filter(InventoryLot.product_id == it.product_id, InventoryLot.qty_units > 0).all()
        new_balance = sum(l.qty_units for l in prod_lots)
        db.add(
            StockCard(
                product_id=it.product_id,
                tx_date=now,
                doc_number=order.doc_number,
                tx_type="OUT",
                description=f"Xuất kho cho {order.customer_name} (Lô {lot.lot_code}, {order.strategy})",
                qty_in=0,
                qty_out=it.actual_qty,
                balance_after=new_balance,
                unit_cost_vnd=it.unit_price_vnd,
            )
        )

    order.total_amount_vnd = round(total_amount, 2)
    order.status = "SHIPPED"
    order.shipped_at = now
    db.commit()

    payload = get_outbound_order(order.id, db)
    payload["animation_paths"] = animation_paths
    return payload
