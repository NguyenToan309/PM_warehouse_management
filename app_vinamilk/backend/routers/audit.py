"""M5 Step 3 Inventory Audit API (book vs physical variance, shrinkage, IRA %, StockCard adjustment)."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app_vinamilk.backend.database import get_db
from app_vinamilk.backend.models import AuditItem, AuditSession, InventoryLot, Location, Product, StockCard
from app_vinamilk.backend.schemas import AuditCreateRequest, AuditItemsUpdateRequest
from shared_core.audit import evaluate_audit_items

router = APIRouter(prefix="/api/audits", tags=["M5: Inventory Audit"])


def _serialize_audit(session: AuditSession) -> dict[str, Any]:
    return {
        "id": session.id,
        "audit_code": session.audit_code,
        "scope_type": session.scope_type,
        "scope_value": session.scope_value,
        "status": session.status,
        "ira_percent": session.ira_percent,
        "total_variance_value_vnd": session.total_variance_value_vnd,
        "created_by": session.created_by,
        "created_at": session.created_at.isoformat(),
        "approved_at": session.approved_at.isoformat() if session.approved_at else None,
        "items": [
            {
                "id": it.id,
                "location_id": it.location_id,
                "location_code": it.location.location_code if it.location else "",
                "lot_id": it.lot_id,
                "lot_code": it.lot.lot_code if it.lot else "",
                "pallet_code": it.lot.pallet_code if it.lot else "",
                "product_id": it.product_id,
                "sku": it.product.sku if it.product else "",
                "product_name": it.product.name if it.product else "",
                "unit_cost_vnd": it.product.unit_cost_vnd if it.product else 0.0,
                "book_qty": it.book_qty,
                "actual_qty": it.actual_qty,
                "variance_qty": it.variance_qty,
                "variance_type": it.variance_type,
                "variance_value_vnd": it.variance_value_vnd,
                "evidence_image_path": it.evidence_image_path,
                "note": it.note,
            }
            for it in session.items
        ],
    }


@router.get("")
def list_audits(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """List all audit sessions."""
    sessions = (
        db.query(AuditSession)
        .options(
            joinedload(AuditSession.items).joinedload(AuditItem.location),
            joinedload(AuditSession.items).joinedload(AuditItem.lot),
            joinedload(AuditSession.items).joinedload(AuditItem.product),
        )
        .order_by(AuditSession.id.desc())
        .all()
    )
    return [_serialize_audit(s) for s in sessions]


@router.get("/{audit_id}")
def get_audit(audit_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return details of a single audit session."""
    s = (
        db.query(AuditSession)
        .options(
            joinedload(AuditSession.items).joinedload(AuditItem.location),
            joinedload(AuditSession.items).joinedload(AuditItem.lot),
            joinedload(AuditSession.items).joinedload(AuditItem.product),
        )
        .filter(AuditSession.id == audit_id)
        .first()
    )
    if s is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên kiểm kê")
    return _serialize_audit(s)


@router.post("")
def create_audit_session(req: AuditCreateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Create a new audit session snapshot of occupied storage lots."""
    scope_type = req.scope_type.strip().upper()
    scope_val = req.scope_value.strip().upper()

    lots_q = (
        db.query(InventoryLot)
        .options(joinedload(InventoryLot.location).joinedload(Location.zone), joinedload(InventoryLot.product))
        .filter(InventoryLot.qty_units > 0, InventoryLot.status == "IN_STOCK", InventoryLot.location_id.isnot(None))
    )
    lots = lots_q.all()

    filtered: list[InventoryLot] = []
    for l in lots:
        if scope_type == "ZONE" and l.location and l.location.zone.code != scope_val:
            continue
        if scope_type == "ABC" and l.product and l.product.abc_class != scope_val:
            continue
        filtered.append(l)

    if not filtered:
        raise HTTPException(status_code=400, detail="Không có lô hàng tồn kho nào thuộc phạm vi kiểm kê đã chọn")

    date_tag = date.today().strftime("%Y%m%d")
    seq = db.query(AuditSession).count() + 1
    audit_code = f"KK-{date_tag}-{seq:03d}"
    while db.query(AuditSession).filter(AuditSession.audit_code == audit_code).first():
        seq += 1
        audit_code = f"KK-{date_tag}-{seq:03d}"

    session = AuditSession(
        audit_code=audit_code,
        scope_type=scope_type,
        scope_value=scope_val,
        status="IN_PROGRESS",
        ira_percent=100.0,
        total_variance_value_vnd=0.0,
        created_by=req.created_by,
    )
    db.add(session)
    db.flush()

    for l in filtered:
        db.add(
            AuditItem(
                audit_session_id=session.id,
                location_id=l.location_id,
                lot_id=l.id,
                product_id=l.product_id,
                book_qty=l.qty_units,
                actual_qty=l.qty_units,
                variance_qty=0,
                variance_type="MATCH",
                variance_value_vnd=0.0,
            )
        )

    db.commit()
    return get_audit(session.id, db)


@router.put("/{audit_id}/items")
def update_audit_items(
    audit_id: int,
    req: AuditItemsUpdateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Update physical counts and recalculate shrinkage / IRA %."""
    session = (
        db.query(AuditSession)
        .options(joinedload(AuditSession.items).joinedload(AuditItem.product))
        .filter(AuditSession.id == audit_id)
        .first()
    )
    if session is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên kiểm kê")
    if session.status == "APPROVED":
        raise HTTPException(status_code=400, detail="Phiên kiểm kê đã được duyệt, không thể sửa")

    updates = {u.audit_item_id: u for u in req.items}
    eval_inputs: list[dict[str, Any]] = []
    items_by_id: dict[int, AuditItem] = {}

    for it in session.items:
        items_by_id[it.id] = it
        if it.id in updates:
            u = updates[it.id]
            it.actual_qty = u.actual_qty
            it.note = u.note
            if u.evidence_image_path:
                it.evidence_image_path = u.evidence_image_path
            cond = u.condition.upper()
        else:
            cond = "DAMAGED" if it.variance_type == "DAMAGED" else ("EXPIRED" if it.variance_type == "EXPIRED" else "OK")

        eval_inputs.append(
            {
                "audit_item_id": it.id,
                "book_qty": it.book_qty,
                "actual_qty": it.actual_qty,
                "unit_cost_vnd": it.product.unit_cost_vnd if it.product else 0.0,
                "condition": cond,
            }
        )

    summary = evaluate_audit_items(eval_inputs)
    for ev in summary["items"]:
        it = items_by_id[ev["audit_item_id"]]
        it.variance_qty = ev["variance_qty"]
        it.variance_type = ev["variance_type"]
        it.variance_value_vnd = ev["variance_value_vnd"]

    session.ira_percent = summary["ira_percent"]
    session.total_variance_value_vnd = summary["net_variance_value_vnd"]
    session.status = "COMPLETED"
    db.commit()

    res = get_audit(session.id, db)
    res["summary"] = {k: v for k, v in summary.items() if k != "items"}
    return res


@router.post("/{audit_id}/approve")
def approve_audit(audit_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Approve audit variances, reconcile lot quantities, and record AUDIT_ADJ in StockCards."""
    session = (
        db.query(AuditSession)
        .options(joinedload(AuditSession.items).joinedload(AuditItem.lot), joinedload(AuditSession.items).joinedload(AuditItem.product))
        .filter(AuditSession.id == audit_id)
        .first()
    )
    if session is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên kiểm kê")
    if session.status == "APPROVED":
        raise HTTPException(status_code=400, detail="Phiên kiểm kê đã được duyệt trước đó")

    now = datetime.now(timezone.utc)
    for it in session.items:
        if it.variance_qty == 0 or it.lot is None or it.product is None:
            continue

        it.lot.qty_units = it.actual_qty
        it.lot.weight_kg = round(it.actual_qty * it.product.unit_weight_kg + (25.0 if it.actual_qty > 0 else 0.0), 2)
        if it.actual_qty == 0:
            it.lot.status = "DEPLETED"

        prod_lots = db.query(InventoryLot).filter(InventoryLot.product_id == it.product_id, InventoryLot.qty_units > 0).all()
        new_balance = sum(l.qty_units for l in prod_lots)

        db.add(
            StockCard(
                product_id=it.product_id,
                tx_date=now,
                doc_number=session.audit_code,
                tx_type="AUDIT_ADJ",
                description=f"Điều chỉnh kiểm kê ({it.variance_type}) lô {it.lot.lot_code}: {it.variance_qty:+d}",
                qty_in=it.variance_qty if it.variance_qty > 0 else 0,
                qty_out=abs(it.variance_qty) if it.variance_qty < 0 else 0,
                balance_after=new_balance,
                unit_cost_vnd=it.product.unit_cost_vnd,
            )
        )

    session.status = "APPROVED"
    session.approved_at = now
    db.commit()
    return get_audit(session.id, db)
