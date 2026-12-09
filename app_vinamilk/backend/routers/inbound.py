"""M3 Inbound receiving workflow (6-step Chapter 4 flow & Form 01-VT + S08-DNN)."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app_vinamilk.backend.database import get_db
from app_vinamilk.backend.models import (
    InboundItem,
    InboundOrder,
    InventoryLot,
    Location,
    Product,
    RfidTag,
    StockCard,
    Zone,
)
from app_vinamilk.backend.schemas import InboundCompleteRequest, InboundOrderCreate
from shared_core.coding import generate_pallet_code, generate_rfid_epc
from shared_core.documents import amount_to_vietnamese_words

router = APIRouter(prefix="/api/inbound", tags=["M3: Inbound"])


def _serialize_inbound(order: InboundOrder) -> dict[str, Any]:
    total_amount = sum(i.actual_qty * i.unit_price_vnd for i in order.items)
    has_discrepancy = any(i.actual_qty != i.doc_qty for i in order.items)
    return {
        "id": order.id,
        "doc_number": order.doc_number,
        "source_type": order.source_type,
        "source_name": order.source_name,
        "deliverer_name": order.deliverer_name,
        "vehicle_no": order.vehicle_no,
        "container_no": order.container_no,
        "seal_no": order.seal_no,
        "seal_intact": order.seal_intact,
        "arrival_temp_c": order.arrival_temp_c,
        "status": order.status,
        "discrepancy_note": order.discrepancy_note,
        "has_discrepancy": has_discrepancy,
        "evidence_image_path": order.evidence_image_path,
        "total_amount_vnd": round(total_amount, 2),
        "total_amount_words": amount_to_vietnamese_words(round(total_amount)),
        "created_at": order.created_at.isoformat(),
        "completed_at": order.completed_at.isoformat() if order.completed_at else None,
        "items": [
            {
                "id": it.id,
                "product_id": it.product_id,
                "sku": it.product.sku if it.product else "",
                "product_name": it.product.name if it.product else "",
                "unit": it.product.unit if it.product else "",
                "storage_zone_type": it.product.storage_zone_type if it.product else "ST",
                "lot_code": it.lot_code,
                "mfg_date": str(it.mfg_date),
                "exp_date": str(it.exp_date),
                "doc_qty": it.doc_qty,
                "actual_qty": it.actual_qty,
                "variance_qty": it.actual_qty - it.doc_qty,
                "unit_price_vnd": it.unit_price_vnd,
                "line_total_vnd": round(it.actual_qty * it.unit_price_vnd, 2),
                "target_location_id": it.target_location_id,
            }
            for it in order.items
        ],
    }


@router.get("")
def list_inbound_orders(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """List all inbound orders."""
    orders = (
        db.query(InboundOrder)
        .options(joinedload(InboundOrder.items).joinedload(InboundItem.product))
        .order_by(InboundOrder.id.desc())
        .all()
    )
    return [_serialize_inbound(o) for o in orders]


@router.get("/{order_id}")
def get_inbound_order(order_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Get details of an inbound order (Form 01-VT data)."""
    order = (
        db.query(InboundOrder)
        .options(joinedload(InboundOrder.items).joinedload(InboundItem.product))
        .filter(InboundOrder.id == order_id)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu nhập kho")
    return _serialize_inbound(order)


@router.post("")
def create_inbound_order(req: InboundOrderCreate, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Create a new inbound request / PO (Step 1-2 of Inbound workflow)."""
    date_tag = date.today().strftime("%Y%m%d")
    seq = db.query(InboundOrder).count() + 1
    doc_number = f"PNK-{date_tag}-{seq:03d}"
    while db.query(InboundOrder).filter(InboundOrder.doc_number == doc_number).first():
        seq += 1
        doc_number = f"PNK-{date_tag}-{seq:03d}"

    order = InboundOrder(
        doc_number=doc_number,
        source_type=req.source_type,
        source_name=req.source_name,
        deliverer_name=req.deliverer_name,
        vehicle_no=req.vehicle_no,
        container_no=req.container_no,
        seal_no=req.seal_no,
        seal_intact=req.seal_intact,
        arrival_temp_c=req.arrival_temp_c,
        status="QC_CHECK",
        discrepancy_note=req.discrepancy_note,
    )
    db.add(order)
    db.flush()

    for idx, item_in in enumerate(req.items, start=1):
        prod = db.query(Product).filter(Product.id == item_in.product_id).first()
        if prod is None:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy sản phẩm ID {item_in.product_id}")
        if item_in.exp_date <= item_in.mfg_date:
            raise HTTPException(status_code=400, detail="Hạn sử dụng (exp_date) phải sau ngày sản xuất (mfg_date)")

        lot_code = item_in.lot_code or f"LOT-{prod.sku.replace('VNM-', '')}-{date_tag}-{seq:02d}{idx:02d}"
        db.add(
            InboundItem(
                inbound_order_id=order.id,
                product_id=prod.id,
                lot_code=lot_code,
                mfg_date=item_in.mfg_date,
                exp_date=item_in.exp_date,
                doc_qty=item_in.doc_qty,
                actual_qty=item_in.actual_qty if item_in.actual_qty is not None else item_in.doc_qty,
                unit_price_vnd=item_in.unit_price_vnd if item_in.unit_price_vnd is not None else prod.unit_cost_vnd,
                target_location_id=item_in.target_location_id,
            )
        )

    db.commit()
    return get_inbound_order(order.id, db)


@router.post("/{order_id}/complete")
def complete_inbound_order(
    order_id: int,
    req: InboundCompleteRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Complete QC check, create InventoryLots + RFID tags, update StockCard S08-DNN, and issue 01-VT."""
    order = (
        db.query(InboundOrder)
        .options(joinedload(InboundOrder.items).joinedload(InboundItem.product))
        .filter(InboundOrder.id == order_id)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu nhập kho")
    if order.status == "COMPLETED":
        raise HTTPException(status_code=400, detail="Phiếu nhập kho đã hoàn tất trước đó")

    order.seal_intact = req.seal_intact
    if req.arrival_temp_c is not None:
        order.arrival_temp_c = req.arrival_temp_c
    if req.discrepancy_note:
        order.discrepancy_note = req.discrepancy_note
    if req.evidence_image_path:
        order.evidence_image_path = req.evidence_image_path

    # Cold-chain temperature guard warning
    has_cold = any(it.product and it.product.storage_zone_type == "CL" for it in order.items)
    temp_warning = None
    if has_cold and order.arrival_temp_c is not None and not (2.0 <= order.arrival_temp_c <= 8.0):
        temp_warning = f"Cảnh báo Cold Chain: Nhiệt độ nhận hàng ({order.arrival_temp_c}°C) ngoài ngưỡng khuyến nghị 2–6°C."

    updates_by_id = {u.item_id: u for u in req.items}

    # Find default Receiving (RC) slots as fallback staging location
    rc_zone = db.query(Zone).filter(Zone.code == "RC").first()
    rc_slots = (
        db.query(Location).filter(Location.zone_id == rc_zone.id).order_by(Location.id).all()
        if rc_zone
        else []
    )

    now = datetime.now(timezone.utc)
    date_tag = date.today().strftime("%Y%m%d")
    lot_counter = db.query(InventoryLot).count()
    created_lots: list[dict[str, Any]] = []

    for idx, it in enumerate(order.items):
        if it.id in updates_by_id:
            it.actual_qty = updates_by_id[it.id].actual_qty
            if updates_by_id[it.id].target_location_id is not None:
                it.target_location_id = updates_by_id[it.id].target_location_id

        if it.actual_qty <= 0:
            continue

        prod = it.product
        target_loc_id = it.target_location_id
        if target_loc_id is None and rc_slots:
            # Pick an empty RC slot or first RC slot
            free_rc = next((s for s in rc_slots if not s.lots), rc_slots[idx % len(rc_slots)])
            target_loc_id = free_rc.id

        lot_counter += 1
        plt_code = generate_pallet_code("PLT", date_tag, lot_counter)
        while db.query(InventoryLot).filter(InventoryLot.pallet_code == plt_code).first():
            lot_counter += 1
            plt_code = generate_pallet_code("PLT", date_tag, lot_counter)

        lot_code = it.lot_code
        if db.query(InventoryLot).filter(InventoryLot.lot_code == lot_code).first():
            lot_code = f"{lot_code}-{lot_counter}"

        weight_kg = round(it.actual_qty * prod.unit_weight_kg + 25.0, 2)
        lot = InventoryLot(
            lot_code=lot_code,
            product_id=prod.id,
            location_id=target_loc_id,
            pallet_code=plt_code,
            qty_units=it.actual_qty,
            weight_kg=weight_kg,
            unit_cost_vnd=it.unit_price_vnd,
            mfg_date=it.mfg_date,
            exp_date=it.exp_date,
            received_at=now,
            status="IN_STOCK",
        )
        db.add(lot)
        db.flush()

        epc = generate_rfid_epc(serial=5000 + lot.id)
        db.add(RfidTag(epc_code=epc, lot_id=lot.id, status="ACTIVE"))

        # Update StockCard S08-DNN
        total_balance = (
            db.query(InventoryLot)
            .filter(InventoryLot.product_id == prod.id, InventoryLot.qty_units > 0)
            .all()
        )
        new_balance = sum(l.qty_units for l in total_balance)
        db.add(
            StockCard(
                product_id=prod.id,
                tx_date=now,
                doc_number=order.doc_number,
                tx_type="IN",
                description=f"Nhập kho từ {order.source_name} (Lô {lot.lot_code})",
                qty_in=it.actual_qty,
                qty_out=0,
                balance_after=new_balance,
                unit_cost_vnd=it.unit_price_vnd,
            )
        )

        created_lots.append(
            {
                "lot_id": lot.id,
                "lot_code": lot.lot_code,
                "pallet_code": lot.pallet_code,
                "rfid_epc": epc,
                "location_id": lot.location_id,
                "qty_units": lot.qty_units,
                "weight_kg": lot.weight_kg,
            }
        )

    order.status = "COMPLETED"
    order.completed_at = now
    db.commit()

    payload = get_inbound_order(order.id, db)
    payload["created_lots"] = created_lots
    payload["temp_warning"] = temp_warning
    return payload
