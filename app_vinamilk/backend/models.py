"""SQLAlchemy 2.x ORM models for all 14 tables in docs/SPEC.md Section 4."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app_vinamilk.backend.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class WarehouseConfig(Base):
    __tablename__ = "warehouse_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    length_m: Mapped[float] = mapped_column(Float, nullable=False)
    width_m: Mapped[float] = mapped_column(Float, nullable=False)
    usable_height_m: Mapped[float] = mapped_column(Float, nullable=False)
    deducted_area_m2: Mapped[float] = mapped_column(Float, default=0.0)
    rack_type: Mapped[str] = mapped_column(String(40), default="ASRS_SELECTIVE")
    aisle_width_m: Mapped[float] = mapped_column(Float, nullable=False)
    rack_depth_m: Mapped[float] = mapped_column(Float, nullable=False)
    pallet_length_m: Mapped[float] = mapped_column(Float, nullable=False)
    pallet_width_m: Mapped[float] = mapped_column(Float, nullable=False)
    pallet_height_m: Mapped[float] = mapped_column(Float, nullable=False)
    safety_clearance_m: Mapped[float] = mapped_column(Float, default=0.3)
    max_pallet_weight_kg: Mapped[float] = mapped_column(Float, default=1000.0)
    max_level_weight_kg: Mapped[float] = mapped_column(Float, default=6000.0)
    calc_aisles: Mapped[int] = mapped_column(Integer, nullable=False)
    calc_bays_per_aisle: Mapped[int] = mapped_column(Integer, nullable=False)
    calc_levels: Mapped[int] = mapped_column(Integer, nullable=False)
    calc_total_pallets: Mapped[int] = mapped_column(Integer, nullable=False)
    calc_total_weight_kg: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)


class Zone(Base):
    __tablename__ = "zones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(10), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    zone_type: Mapped[str] = mapped_column(String(30), nullable=False)
    temp_min_c: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    temp_max_c: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    color_hex: Mapped[str] = mapped_column(String(16), default="#1d4ed8")
    description: Mapped[str] = mapped_column(Text, default="")

    locations: Mapped[list["Location"]] = relationship(back_populates="zone", cascade="all, delete-orphan")


class Location(Base):
    __tablename__ = "locations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    zone_id: Mapped[int] = mapped_column(ForeignKey("zones.id"), nullable=False)
    aisle: Mapped[str] = mapped_column(String(10), nullable=False)
    bay: Mapped[str] = mapped_column(String(10), nullable=False)
    level: Mapped[str] = mapped_column(String(10), nullable=False)
    bin: Mapped[str] = mapped_column(String(10), default="P01")
    short_code: Mapped[str] = mapped_column(String(32), nullable=False)
    location_code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False, index=True)
    max_capacity_units: Mapped[int] = mapped_column(Integer, default=100)
    max_weight_kg: Mapped[float] = mapped_column(Float, default=1000.0)
    is_locked: Mapped[bool] = mapped_column(Boolean, default=False)
    lock_reason: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    pos_x: Mapped[float] = mapped_column(Float, default=0.0)
    pos_y: Mapped[float] = mapped_column(Float, default=0.0)
    pos_z: Mapped[float] = mapped_column(Float, default=0.0)
    abc_zone: Mapped[str] = mapped_column(String(4), default="B")

    zone: Mapped["Zone"] = relationship(back_populates="locations")
    lots: Mapped[list["InventoryLot"]] = relationship(back_populates="location")


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sku: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    unit: Mapped[str] = mapped_column(String(30), default="Thùng")
    units_per_pallet: Mapped[int] = mapped_column(Integer, default=50)
    unit_weight_kg: Mapped[float] = mapped_column(Float, default=12.0)
    pallet_gross_weight_kg: Mapped[float] = mapped_column(Float, default=625.0)
    length_cm: Mapped[float] = mapped_column(Float, default=120.0)
    width_cm: Mapped[float] = mapped_column(Float, default=100.0)
    height_cm: Mapped[float] = mapped_column(Float, default=140.0)
    ean13: Mapped[str] = mapped_column(String(13), unique=True, nullable=False, index=True)
    ean14: Mapped[str] = mapped_column(String(14), nullable=False)
    storage_zone_type: Mapped[str] = mapped_column(String(10), default="ST")
    temp_requirement: Mapped[str] = mapped_column(String(40), default="18–25°C")
    shelf_life_days: Mapped[int] = mapped_column(Integer, default=180)
    abc_class: Mapped[str] = mapped_column(String(4), default="B")
    unit_cost_vnd: Mapped[float] = mapped_column(Float, default=300000.0)
    annual_demand: Mapped[float] = mapped_column(Float, default=1200.0)
    handling_symbols_json: Mapped[str] = mapped_column(Text, default='["this_way_up"]')
    stackable: Mapped[bool] = mapped_column(Boolean, default=True)
    rop_units: Mapped[int] = mapped_column(Integer, default=100)
    safety_stock_units: Mapped[int] = mapped_column(Integer, default=40)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    lots: Mapped[list["InventoryLot"]] = relationship(back_populates="product")
    stock_cards: Mapped[list["StockCard"]] = relationship(back_populates="product")


class RfidTag(Base):
    __tablename__ = "rfid_tags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    epc_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    lot_id: Mapped[int] = mapped_column(ForeignKey("inventory_lots.id"), nullable=False)
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE")

    lot: Mapped["InventoryLot"] = relationship(back_populates="rfid_tags")


class InventoryLot(Base):
    __tablename__ = "inventory_lots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lot_code: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    location_id: Mapped[Optional[int]] = mapped_column(ForeignKey("locations.id"), nullable=True)
    pallet_code: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    qty_units: Mapped[int] = mapped_column(Integer, nullable=False)
    weight_kg: Mapped[float] = mapped_column(Float, nullable=False)
    unit_cost_vnd: Mapped[float] = mapped_column(Float, nullable=False)
    mfg_date: Mapped[date] = mapped_column(Date, nullable=False)
    exp_date: Mapped[date] = mapped_column(Date, nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    status: Mapped[str] = mapped_column(String(24), default="IN_STOCK")

    product: Mapped["Product"] = relationship(back_populates="lots")
    location: Mapped[Optional["Location"]] = relationship(back_populates="lots")
    rfid_tags: Mapped[list["RfidTag"]] = relationship(back_populates="lot", cascade="all, delete-orphan")


class InboundOrder(Base):
    __tablename__ = "inbound_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    doc_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    source_type: Mapped[str] = mapped_column(String(30), default="PRODUCTION")
    source_name: Mapped[str] = mapped_column(String(160), nullable=False)
    deliverer_name: Mapped[str] = mapped_column(String(100), default="")
    vehicle_no: Mapped[str] = mapped_column(String(40), default="")
    container_no: Mapped[str] = mapped_column(String(40), default="")
    seal_no: Mapped[str] = mapped_column(String(40), default="")
    seal_intact: Mapped[bool] = mapped_column(Boolean, default=True)
    arrival_temp_c: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="DRAFT")
    discrepancy_note: Mapped[str] = mapped_column(Text, default="")
    evidence_image_path: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    items: Mapped[list["InboundItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class InboundItem(Base):
    __tablename__ = "inbound_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    inbound_order_id: Mapped[int] = mapped_column(ForeignKey("inbound_orders.id"), nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    lot_code: Mapped[str] = mapped_column(String(60), nullable=False)
    mfg_date: Mapped[date] = mapped_column(Date, nullable=False)
    exp_date: Mapped[date] = mapped_column(Date, nullable=False)
    doc_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    actual_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price_vnd: Mapped[float] = mapped_column(Float, nullable=False)
    target_location_id: Mapped[Optional[int]] = mapped_column(ForeignKey("locations.id"), nullable=True)

    order: Mapped["InboundOrder"] = relationship(back_populates="items")
    product: Mapped["Product"] = relationship()


class OutboundOrder(Base):
    __tablename__ = "outbound_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    doc_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    customer_name: Mapped[str] = mapped_column(String(160), nullable=False)
    customer_address: Mapped[str] = mapped_column(String(200), default="")
    reason: Mapped[str] = mapped_column(String(160), default="Xuất bán đại lý / siêu thị")
    strategy: Mapped[str] = mapped_column(String(20), default="FEFO")
    valuation_method: Mapped[str] = mapped_column(String(20), default="FIFO")
    status: Mapped[str] = mapped_column(String(24), default="DRAFT")
    total_amount_vnd: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    shipped_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    items: Mapped[list["OutboundItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class OutboundItem(Base):
    __tablename__ = "outbound_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    outbound_order_id: Mapped[int] = mapped_column(ForeignKey("outbound_orders.id"), nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    lot_id: Mapped[Optional[int]] = mapped_column(ForeignKey("inventory_lots.id"), nullable=True)
    requested_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    actual_qty: Mapped[int] = mapped_column(Integer, default=0)
    unit_price_vnd: Mapped[float] = mapped_column(Float, default=0.0)
    line_total_vnd: Mapped[float] = mapped_column(Float, default=0.0)
    fefo_verified: Mapped[bool] = mapped_column(Boolean, default=False)

    order: Mapped["OutboundOrder"] = relationship(back_populates="items")
    product: Mapped["Product"] = relationship()
    lot: Mapped[Optional["InventoryLot"]] = relationship()


class StockCard(Base):
    __tablename__ = "stock_cards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    tx_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    doc_number: Mapped[str] = mapped_column(String(40), nullable=False)
    tx_type: Mapped[str] = mapped_column(String(20), nullable=False)
    description: Mapped[str] = mapped_column(String(240), default="")
    qty_in: Mapped[int] = mapped_column(Integer, default=0)
    qty_out: Mapped[int] = mapped_column(Integer, default=0)
    balance_after: Mapped[int] = mapped_column(Integer, default=0)
    unit_cost_vnd: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    product: Mapped["Product"] = relationship(back_populates="stock_cards")


class AuditSession(Base):
    __tablename__ = "audit_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    audit_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    scope_type: Mapped[str] = mapped_column(String(20), default="FULL")
    scope_value: Mapped[str] = mapped_column(String(40), default="ALL")
    status: Mapped[str] = mapped_column(String(24), default="IN_PROGRESS")
    ira_percent: Mapped[float] = mapped_column(Float, default=100.0)
    total_variance_value_vnd: Mapped[float] = mapped_column(Float, default=0.0)
    created_by: Mapped[str] = mapped_column(String(80), default="Thủ kho Vinamilk")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    items: Mapped[list["AuditItem"]] = relationship(back_populates="session", cascade="all, delete-orphan")


class AuditItem(Base):
    __tablename__ = "audit_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    audit_session_id: Mapped[int] = mapped_column(ForeignKey("audit_sessions.id"), nullable=False)
    location_id: Mapped[int] = mapped_column(ForeignKey("locations.id"), nullable=False)
    lot_id: Mapped[Optional[int]] = mapped_column(ForeignKey("inventory_lots.id"), nullable=True)
    product_id: Mapped[Optional[int]] = mapped_column(ForeignKey("products.id"), nullable=True)
    book_qty: Mapped[int] = mapped_column(Integer, default=0)
    actual_qty: Mapped[int] = mapped_column(Integer, default=0)
    variance_qty: Mapped[int] = mapped_column(Integer, default=0)
    variance_type: Mapped[str] = mapped_column(String(20), default="MATCH")
    variance_value_vnd: Mapped[float] = mapped_column(Float, default=0.0)
    evidence_image_path: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    note: Mapped[str] = mapped_column(String(240), default="")

    session: Mapped["AuditSession"] = relationship(back_populates="items")
    location: Mapped["Location"] = relationship()
    lot: Mapped[Optional["InventoryLot"]] = relationship()
    product: Mapped[Optional["Product"]] = relationship()


class ContainerPlan(Base):
    __tablename__ = "container_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    outbound_order_id: Mapped[Optional[int]] = mapped_column(ForeignKey("outbound_orders.id"), nullable=True)
    container_type: Mapped[str] = mapped_column(String(24), nullable=False)
    inner_l_cm: Mapped[float] = mapped_column(Float, nullable=False)
    inner_w_cm: Mapped[float] = mapped_column(Float, nullable=False)
    inner_h_cm: Mapped[float] = mapped_column(Float, nullable=False)
    max_payload_kg: Mapped[float] = mapped_column(Float, nullable=False)
    total_cargo_weight_kg: Mapped[float] = mapped_column(Float, nullable=False)
    volume_utilization_pct: Mapped[float] = mapped_column(Float, nullable=False)
    weight_utilization_pct: Mapped[float] = mapped_column(Float, nullable=False)
    cog_x_cm: Mapped[float] = mapped_column(Float, nullable=False)
    cog_y_cm: Mapped[float] = mapped_column(Float, nullable=False)
    cog_z_cm: Mapped[float] = mapped_column(Float, nullable=False)
    is_balanced: Mapped[bool] = mapped_column(Boolean, default=True)
    placements_json: Mapped[str] = mapped_column(Text, default="[]")
    unplaced_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
