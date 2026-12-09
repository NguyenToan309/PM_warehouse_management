"""Pydantic v2 schemas for Vinamilk Smart WMS 3D REST API."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field


class CapacityCalcRequest(BaseModel):
    name: str = "Kho Thông minh AS/RS Vinamilk (Mô hình)"
    usable_length_m: float = Field(gt=0)
    usable_width_m: float = Field(gt=0)
    usable_height_m: float = Field(gt=0)
    aisle_width_m: float = Field(gt=0)
    rack_depth_m: float = Field(gt=0)
    pallet_length_m: float = Field(gt=0)
    pallet_width_m: float = Field(gt=0)
    pallet_height_m: float = Field(gt=0)
    safety_clearance_m: float = Field(default=0.3, ge=0)
    max_pallet_weight_kg: float = Field(default=1000.0, gt=0)
    max_level_weight_kg: float = Field(default=6000.0, gt=0)
    deducted_area_m2: float = Field(default=0.0, ge=0)
    rack_length_m: Optional[float] = None
    total_aisle_width_m: Optional[float] = None
    rack_type: str = "ASRS_SELECTIVE"
    regenerate_grid: bool = False


class LocationLockRequest(BaseModel):
    is_locked: bool
    lock_reason: Optional[str] = None


class ProductCreate(BaseModel):
    sku: Optional[str] = None
    brand_code: str = "VNM"
    category_code: str = "ST"
    spec_code: str = "180"
    variant_code: str = "CO"
    name: str
    category: str
    unit: str = "Thùng"
    units_per_pallet: int = Field(default=50, ge=1)
    unit_weight_kg: float = Field(default=12.0, gt=0)
    pallet_gross_weight_kg: Optional[float] = None
    length_cm: float = Field(default=120.0, gt=0)
    width_cm: float = Field(default=100.0, gt=0)
    height_cm: float = Field(default=140.0, gt=0)
    ean13: Optional[str] = None
    storage_zone_type: str = "ST"
    temp_requirement: str = "18–25°C"
    shelf_life_days: int = Field(default=180, ge=1)
    abc_class: str = "B"
    unit_cost_vnd: float = Field(default=300000.0, ge=0)
    annual_demand: float = Field(default=1200.0, ge=0)
    handling_symbols: list[str] = Field(default_factory=lambda: ["this_way_up"])
    stackable: bool = True
    rop_units: int = Field(default=100, ge=0)
    safety_stock_units: int = Field(default=40, ge=0)


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    units_per_pallet: Optional[int] = Field(default=None, ge=1)
    unit_weight_kg: Optional[float] = Field(default=None, gt=0)
    storage_zone_type: Optional[str] = None
    temp_requirement: Optional[str] = None
    abc_class: Optional[str] = None
    unit_cost_vnd: Optional[float] = Field(default=None, ge=0)
    annual_demand: Optional[float] = Field(default=None, ge=0)
    handling_symbols: Optional[list[str]] = None
    stackable: Optional[bool] = None
    rop_units: Optional[int] = Field(default=None, ge=0)
    safety_stock_units: Optional[int] = Field(default=None, ge=0)


class CodingGenerateRequest(BaseModel):
    brand_code: str = "VNM"
    category_code: str = "ST"
    spec_code: str = "180"
    variant_code: str = "CO"
    item_code: int = Field(default=1, ge=0, le=99999)
    country_prefix: str = "893"
    company_prefix: str = "4673"
    indicator: str = "1"
    pallet_seq: int = Field(default=1, ge=1)


class InboundItemCreate(BaseModel):
    product_id: int
    lot_code: Optional[str] = None
    mfg_date: date
    exp_date: date
    doc_qty: int = Field(ge=1)
    actual_qty: Optional[int] = Field(default=None, ge=0)
    unit_price_vnd: Optional[float] = Field(default=None, ge=0)
    target_location_id: Optional[int] = None


class InboundOrderCreate(BaseModel):
    source_type: str = "PRODUCTION"
    source_name: str
    deliverer_name: str = ""
    vehicle_no: str = ""
    container_no: str = ""
    seal_no: str = ""
    seal_intact: bool = True
    arrival_temp_c: Optional[float] = None
    discrepancy_note: str = ""
    items: list[InboundItemCreate] = Field(min_length=1)


class InboundItemComplete(BaseModel):
    item_id: int
    actual_qty: int = Field(ge=0)
    target_location_id: Optional[int] = None


class InboundCompleteRequest(BaseModel):
    seal_intact: bool = True
    arrival_temp_c: Optional[float] = None
    discrepancy_note: str = ""
    evidence_image_path: Optional[str] = None
    items: list[InboundItemComplete] = Field(default_factory=list)


class PutawaySuggestRequest(BaseModel):
    lot_id: int
    strategy: str = "FEFO"
    is_jit: bool = False


class PutawayAssignRequest(BaseModel):
    lot_id: int
    location_id: int


class InventoryMoveRequest(BaseModel):
    lot_id: int
    target_location_id: int


class AuditCreateRequest(BaseModel):
    scope_type: str = "FULL"
    scope_value: str = "ALL"
    created_by: str = "Thủ kho Vinamilk"


class AuditItemUpdateInput(BaseModel):
    audit_item_id: int
    actual_qty: int = Field(ge=0)
    condition: str = "OK"
    evidence_image_path: Optional[str] = None
    note: str = ""


class AuditItemsUpdateRequest(BaseModel):
    items: list[AuditItemUpdateInput] = Field(min_length=1)


class OutboundItemCreate(BaseModel):
    product_id: int
    requested_qty: int = Field(ge=1)
    specific_lot_code: Optional[str] = None


class OutboundOrderCreate(BaseModel):
    customer_name: str
    customer_address: str = ""
    reason: str = "Xuất bán đại lý / siêu thị"
    strategy: str = "FEFO"
    valuation_method: str = "FIFO"
    items: list[OutboundItemCreate] = Field(min_length=1)


class OutboundVerifyScanRequest(BaseModel):
    code: str
    outbound_item_id: Optional[int] = None


class ContainerPackItemInput(BaseModel):
    sku: str
    name: str
    lot_code: str = ""
    pallet_code: str = ""
    length_cm: float = Field(gt=0)
    width_cm: float = Field(gt=0)
    height_cm: float = Field(gt=0)
    weight_kg: float = Field(gt=0)
    qty: int = Field(default=1, ge=1)
    stackable: bool = True
    color: str = "#1d4ed8"


class ContainerPackRequest(BaseModel):
    container_type: str = "20FT_REEFER"
    outbound_order_id: Optional[int] = None
    items: list[ContainerPackItemInput] = Field(default_factory=list)


class PriceBreakInput(BaseModel):
    min_qty: float = Field(gt=0)
    max_qty: Optional[float] = None
    unit_price: float = Field(gt=0)


class EoqCalculateRequest(BaseModel):
    mode: str = "BASIC"  # BASIC | EPQ | DISCOUNT
    D: float = Field(gt=0)
    S: float = Field(gt=0)
    H: Optional[float] = None
    unit_price: float = Field(default=0.0, ge=0)
    working_days: int = Field(default=365, gt=0)
    lead_time_days: float = Field(default=0.0, ge=0)
    safety_stock: float = Field(default=0.0, ge=0)
    d: Optional[float] = None
    p: Optional[float] = None
    holding_rate: Optional[float] = None
    fixed_H: Optional[float] = None
    price_breaks: list[PriceBreakInput] = Field(default_factory=list)


class EvidenceBase64Upload(BaseModel):
    image_base64: str
    filename_hint: str = "evidence.png"


class WarehouseConfigOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    length_m: float
    width_m: float
    usable_height_m: float
    deducted_area_m2: float
    rack_type: str
    aisle_width_m: float
    rack_depth_m: float
    pallet_length_m: float
    pallet_width_m: float
    pallet_height_m: float
    safety_clearance_m: float
    max_pallet_weight_kg: float
    max_level_weight_kg: float
    calc_aisles: int
    calc_bays_per_aisle: int
    calc_levels: int
    calc_total_pallets: int
    calc_total_weight_kg: float
    updated_at: datetime


class GenericSuccess(BaseModel):
    ok: bool = True
    message: str
    data: Optional[dict[str, Any]] = None
