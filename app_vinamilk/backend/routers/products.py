"""M2 Product catalog, SKU / GS1 Barcode / RFID EPC generation, and Camera lookup API."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app_vinamilk.backend.database import get_db
from app_vinamilk.backend.models import InventoryLot, Product, RfidTag
from app_vinamilk.backend.schemas import CodingGenerateRequest, ProductCreate, ProductUpdate
from shared_core.coding import (
    generate_ean13,
    generate_ean14,
    generate_pallet_code,
    generate_rfid_epc,
    generate_sku,
    validate_ean13,
)

router = APIRouter(tags=["M2: Products & Coding"])


def _serialize_product(p: Product) -> dict[str, Any]:
    try:
        symbols = json.loads(p.handling_symbols_json)
    except json.JSONDecodeError:
        symbols = []
    return {
        "id": p.id,
        "sku": p.sku,
        "name": p.name,
        "category": p.category,
        "unit": p.unit,
        "units_per_pallet": p.units_per_pallet,
        "unit_weight_kg": p.unit_weight_kg,
        "pallet_gross_weight_kg": p.pallet_gross_weight_kg,
        "length_cm": p.length_cm,
        "width_cm": p.width_cm,
        "height_cm": p.height_cm,
        "ean13": p.ean13,
        "ean14": p.ean14,
        "storage_zone_type": p.storage_zone_type,
        "temp_requirement": p.temp_requirement,
        "shelf_life_days": p.shelf_life_days,
        "abc_class": p.abc_class,
        "unit_cost_vnd": p.unit_cost_vnd,
        "annual_demand": p.annual_demand,
        "handling_symbols": symbols,
        "stackable": p.stackable,
        "rop_units": p.rop_units,
        "safety_stock_units": p.safety_stock_units,
    }


@router.get("/api/products")
def list_products(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """List all SKUs with Barcode and handling metadata."""
    products = db.query(Product).order_by(Product.id).all()
    lots = (
        db.query(InventoryLot)
        .filter(InventoryLot.qty_units > 0, InventoryLot.status == "IN_STOCK")
        .all()
    )
    stock_by_prod: dict[int, int] = {}
    weight_by_prod: dict[int, float] = {}
    pallets_by_prod: dict[int, int] = {}
    for l in lots:
        stock_by_prod[l.product_id] = stock_by_prod.get(l.product_id, 0) + l.qty_units
        weight_by_prod[l.product_id] = weight_by_prod.get(l.product_id, 0.0) + l.weight_kg
        pallets_by_prod[l.product_id] = pallets_by_prod.get(l.product_id, 0) + 1

    rows = []
    for p in products:
        d = _serialize_product(p)
        d["current_stock_units"] = stock_by_prod.get(p.id, 0)
        d["current_weight_kg"] = round(weight_by_prod.get(p.id, 0.0), 2)
        d["current_pallets"] = pallets_by_prod.get(p.id, 0)
        rows.append(d)
    return rows


@router.post("/api/products")
def create_product(req: ProductCreate, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Create a new SKU and auto-generate valid GS1 EAN-13 / EAN-14 if omitted."""
    try:
        sku = req.sku.strip().upper() if req.sku else generate_sku(
            req.brand_code, req.category_code, req.spec_code, req.variant_code
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if db.query(Product).filter(Product.sku == sku).first():
        raise HTTPException(status_code=409, detail=f"SKU '{sku}' đã tồn tại")

    next_id = (db.query(Product).count()) + 200
    if req.ean13:
        if not validate_ean13(req.ean13):
            raise HTTPException(status_code=400, detail="Mã EAN-13 không hợp lệ (sai Check Digit GS1)")
        ean13 = req.ean13
    else:
        ean13 = generate_ean13(item_code=next_id)
        while db.query(Product).filter(Product.ean13 == ean13).first():
            next_id += 1
            ean13 = generate_ean13(item_code=next_id)

    ean14 = generate_ean14(ean13, indicator="1")
    pallet_gross = req.pallet_gross_weight_kg or round(req.units_per_pallet * req.unit_weight_kg + 25.0, 2)

    p = Product(
        sku=sku,
        name=req.name,
        category=req.category,
        unit=req.unit,
        units_per_pallet=req.units_per_pallet,
        unit_weight_kg=req.unit_weight_kg,
        pallet_gross_weight_kg=pallet_gross,
        length_cm=req.length_cm,
        width_cm=req.width_cm,
        height_cm=req.height_cm,
        ean13=ean13,
        ean14=ean14,
        storage_zone_type=req.storage_zone_type.upper(),
        temp_requirement=req.temp_requirement,
        shelf_life_days=req.shelf_life_days,
        abc_class=req.abc_class.upper(),
        unit_cost_vnd=req.unit_cost_vnd,
        annual_demand=req.annual_demand,
        handling_symbols_json=json.dumps(req.handling_symbols, ensure_ascii=False),
        stackable=req.stackable,
        rop_units=req.rop_units,
        safety_stock_units=req.safety_stock_units,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return _serialize_product(p)


@router.put("/api/products/{product_id}")
def update_product(product_id: int, req: ProductUpdate, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Update product attributes."""
    p = db.query(Product).filter(Product.id == product_id).first()
    if p is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy SKU")

    for field in (
        "name",
        "category",
        "units_per_pallet",
        "unit_weight_kg",
        "storage_zone_type",
        "temp_requirement",
        "abc_class",
        "unit_cost_vnd",
        "annual_demand",
        "stackable",
        "rop_units",
        "safety_stock_units",
    ):
        val = getattr(req, field)
        if val is not None:
            setattr(p, field, val)
    if req.handling_symbols is not None:
        p.handling_symbols_json = json.dumps(req.handling_symbols, ensure_ascii=False)
    p.pallet_gross_weight_kg = round(p.units_per_pallet * p.unit_weight_kg + 25.0, 2)

    db.commit()
    db.refresh(p)
    return _serialize_product(p)


@router.post("/api/coding/generate")
def generate_codes(req: CodingGenerateRequest) -> dict[str, Any]:
    """Generate SKU, EAN-13, EAN-14, Pallet Code-128, and RFID EPC-96 preview."""
    try:
        sku = generate_sku(req.brand_code, req.category_code, req.spec_code, req.variant_code)
        ean13 = generate_ean13(req.item_code, req.country_prefix, req.company_prefix)
        ean14 = generate_ean14(ean13, req.indicator)
        pallet_code = generate_pallet_code("PLT", seq=req.pallet_seq)
        rfid_epc = generate_rfid_epc()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "sku": sku,
        "ean13": ean13,
        "ean14": ean14,
        "pallet_code": pallet_code,
        "rfid_epc": rfid_epc,
    }


@router.get("/api/coding/lookup/{code}")
def lookup_code(code: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Lookup SKU, EAN-13, EAN-14, Lot Code, Pallet Code, or RFID EPC (used by Camera Scanner)."""
    raw = code.strip()
    # Support QR JSON payloads such as {"sku": "...", "lot_code": "..."}
    if raw.startswith("{"):
        try:
            parsed = json.loads(raw)
            raw = str(parsed.get("lot_code") or parsed.get("pallet_code") or parsed.get("sku") or parsed.get("ean13") or raw)
        except json.JSONDecodeError:
            pass

    upper_code = raw.upper()

    # 1. Try RFID EPC
    tag = (
        db.query(RfidTag)
        .options(
            joinedload(RfidTag.lot).joinedload(InventoryLot.product),
            joinedload(RfidTag.lot).joinedload(InventoryLot.location),
        )
        .filter(RfidTag.epc_code == upper_code)
        .first()
    )
    if tag and tag.lot:
        lot = tag.lot
        return {
            "matched_by": "RFID_EPC",
            "product": _serialize_product(lot.product),
            "lots": [
                {
                    "id": lot.id,
                    "lot_code": lot.lot_code,
                    "pallet_code": lot.pallet_code,
                    "rfid_epc": tag.epc_code,
                    "qty_units": lot.qty_units,
                    "weight_kg": lot.weight_kg,
                    "exp_date": str(lot.exp_date),
                    "location_code": lot.location.location_code if lot.location else None,
                    "status": lot.status,
                }
            ],
        }

    # 2. Try Lot Code or Pallet Code
    lot = (
        db.query(InventoryLot)
        .options(
            joinedload(InventoryLot.product),
            joinedload(InventoryLot.location),
            joinedload(InventoryLot.rfid_tags),
        )
        .filter((InventoryLot.lot_code == upper_code) | (InventoryLot.pallet_code == upper_code))
        .first()
    )
    if lot:
        return {
            "matched_by": "LOT_OR_PALLET",
            "product": _serialize_product(lot.product),
            "lots": [
                {
                    "id": lot.id,
                    "lot_code": lot.lot_code,
                    "pallet_code": lot.pallet_code,
                    "rfid_epc": lot.rfid_tags[0].epc_code if lot.rfid_tags else None,
                    "qty_units": lot.qty_units,
                    "weight_kg": lot.weight_kg,
                    "exp_date": str(lot.exp_date),
                    "location_code": lot.location.location_code if lot.location else None,
                    "status": lot.status,
                }
            ],
        }

    # 3. Try SKU / EAN-13 / EAN-14
    product = (
        db.query(Product)
        .filter((Product.sku == upper_code) | (Product.ean13 == raw) | (Product.ean14 == raw))
        .first()
    )
    if product:
        active_lots = (
            db.query(InventoryLot)
            .options(joinedload(InventoryLot.location), joinedload(InventoryLot.rfid_tags))
            .filter(InventoryLot.product_id == product.id, InventoryLot.qty_units > 0)
            .order_by(InventoryLot.exp_date.asc())
            .all()
        )
        return {
            "matched_by": "SKU_OR_BARCODE",
            "product": _serialize_product(product),
            "lots": [
                {
                    "id": l.id,
                    "lot_code": l.lot_code,
                    "pallet_code": l.pallet_code,
                    "rfid_epc": l.rfid_tags[0].epc_code if l.rfid_tags else None,
                    "qty_units": l.qty_units,
                    "weight_kg": l.weight_kg,
                    "exp_date": str(l.exp_date),
                    "location_code": l.location.location_code if l.location else None,
                    "status": l.status,
                }
                for l in active_lots
            ],
        }

    raise HTTPException(status_code=404, detail=f"Không tìm thấy mã '{code}' trong hệ thống")
