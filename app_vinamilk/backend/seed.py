"""Realistic Vinamilk demo dataset seeder and 1-click demo reset."""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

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
    RfidTag,
    StockCard,
    WarehouseConfig,
    Zone,
)
from shared_core.coding import (
    format_location_code,
    generate_ean13,
    generate_ean14,
    generate_pallet_code,
    generate_rfid_epc,
)
from shared_core.container_packing import pack_container_3d


def _clear_all_tables(db: Session) -> None:
    """Delete all rows across all 14 tables in foreign-key safe order."""
    for model in (
        ContainerPlan,
        AuditItem,
        AuditSession,
        StockCard,
        OutboundItem,
        OutboundOrder,
        InboundItem,
        InboundOrder,
        RfidTag,
        InventoryLot,
        Product,
        Location,
        Zone,
        WarehouseConfig,
    ):
        db.query(model).delete()
    db.flush()


def generate_standard_locations(db: Session, zones_by_code: dict[str, Zone], aisles: int = 8, bays: int = 6, levels: int = 5) -> list[Location]:
    """Generate 240 storage locations (CL A01-A04, ST A05-A08) + 24 operational locations."""
    locations: list[Location] = []

    # Storage aisles: first half CL (Cold Chain), second half ST (Ambient)
    cold_aisle_count = max(1, aisles // 2)
    # X positions for paired AS/RS racks (with crane rails between A01-A02, A03-A04, A05-A06, A07-A08)
    aisle_x_offsets = {
        1: -14.0, 2: -10.0,
        3: -6.0, 4: -2.0,
        5: 2.0, 6: 6.0,
        7: 10.0, 8: 14.0,
    }

    for a_idx in range(1, aisles + 1):
        aisle_code = f"A{a_idx:02d}"
        z_code = "CL" if a_idx <= cold_aisle_count else "ST"
        zone = zones_by_code[z_code]
        pos_x = aisle_x_offsets.get(a_idx, -14.0 + (a_idx - 1) * 4.0)

        for b_idx in range(1, bays + 1):
            bay_code = f"B{b_idx:02d}"
            # B01 closest to outbound/picking, B06 deepest
            pos_z = 8.0 - (b_idx - 1) * 3.0
            abc_zone = "A" if b_idx <= 2 else ("B" if b_idx <= 4 else "C")

            for l_idx in range(1, levels + 1):
                level_code = f"L{l_idx}"
                pos_y = (l_idx - 1) * 1.8
                loc_code = format_location_code(z_code, aisle_code, bay_code, level_code, "P01")
                is_locked = loc_code in {"CL-A02-B03-L2-P01", "ST-A06-B04-L3-P01"}
                locations.append(
                    Location(
                        zone_id=zone.id,
                        aisle=aisle_code,
                        bay=bay_code,
                        level=level_code,
                        bin="P01",
                        short_code=f"{z_code}-{aisle_code}-{bay_code}",
                        location_code=loc_code,
                        max_capacity_units=100,
                        max_weight_kg=1000.0,
                        is_locked=is_locked,
                        lock_reason="Bảo trì cảm biến AS/RS" if is_locked else None,
                        pos_x=pos_x,
                        pos_y=pos_y,
                        pos_z=pos_z,
                        abc_zone=abc_zone,
                    )
                )

    # Operational zone slots: RC, PK, SG, SH (6 each = 24)
    op_specs = [
        ("RC", -14.0, -14.0),
        ("PK", -4.0, 13.0),
        ("SG", 6.0, 13.0),
        ("SH", 14.0, 13.0),
    ]
    for z_code, base_x, base_z in op_specs:
        zone = zones_by_code[z_code]
        for b_idx in range(1, 7):
            bay_code = f"B{b_idx:02d}"
            loc_code = format_location_code(z_code, "A00", bay_code, "L1", "P01")
            locations.append(
                Location(
                    zone_id=zone.id,
                    aisle="A00",
                    bay=bay_code,
                    level="L1",
                    bin="P01",
                    short_code=f"{z_code}-A00-{bay_code}",
                    location_code=loc_code,
                    max_capacity_units=120,
                    max_weight_kg=1500.0,
                    is_locked=False,
                    pos_x=base_x + (b_idx - 1) * 1.8,
                    pos_y=0.0,
                    pos_z=base_z,
                    abc_zone="A",
                )
            )

    db.add_all(locations)
    db.flush()
    return locations


def seed_vinamilk_data(db: Session, force_reset: bool = False) -> dict[str, Any]:
    """Populate realistic Vinamilk AS/RS demo data if empty (or on reset)."""
    existing_products = db.query(Product).count()
    if existing_products > 0 and not force_reset:
        return {"seeded": False, "reason": "Database already populated"}

    if force_reset:
        _clear_all_tables(db)

    now = datetime.now(timezone.utc)
    today = date.today()

    # 1. WarehouseConfig (Vinamilk AS/RS scaled model: 8 aisles x 6 bays x 5 levels = 240 pallets)
    config = WarehouseConfig(
        name="Kho Thông minh AS/RS Vinamilk (Mô hình thu nhỏ Mega Factory Bình Dương)",
        length_m=48.0,
        width_m=30.0,
        usable_height_m=9.0,
        deducted_area_m2=120.0,
        rack_type="ASRS_SELECTIVE",
        aisle_width_m=2.2,
        rack_depth_m=1.2,
        pallet_length_m=1.0,
        pallet_width_m=1.2,
        pallet_height_m=1.5,
        safety_clearance_m=0.3,
        max_pallet_weight_kg=1000.0,
        max_level_weight_kg=6000.0,
        calc_aisles=8,
        calc_bays_per_aisle=6,
        calc_levels=5,
        calc_total_pallets=240,
        calc_total_weight_kg=240000.0,
    )
    db.add(config)

    # 2. 9 Zones
    zone_defs = [
        ("RC", "Khu Tiếp nhận (Receiving)", "OPERATIONAL", 15.0, 25.0, "#0284c7", "Cửa nhập hàng từ dây chuyền sản xuất & NCC"),
        ("QC", "Khu Kiểm tra Chất lượng & Nhiệt độ (QC)", "OPERATIONAL", 2.0, 22.0, "#7c3aed", "Kiểm đếm, lấy mẫu, đo nhiệt độ cold chain"),
        ("CL", "Kho Mát Bảo quản Lạnh (2–6°C)", "STORAGE", 2.0, 6.0, "#0ea5e9", "Kệ AS/RS dãy A01–A04 cho sữa chua, sữa thanh trùng"),
        ("ST", "Kho Thường Nhiệt độ Môi trường (18–25°C)", "STORAGE", 18.0, 25.0, "#1d4ed8", "Kệ AS/RS dãy A05–A08 cho sữa tiệt trùng, sữa bột, sữa đặc"),
        ("PK", "Khu Soạn hàng (Picking)", "OPERATIONAL", 10.0, 25.0, "#0d9488", "Tập kết hàng soạn theo đơn đại lý/siêu thị"),
        ("PA", "Khu Đóng gói & Dán nhãn (Packing)", "OPERATIONAL", 15.0, 25.0, "#6366f1", "Đóng kiện, quấn màng co, dán tem Barcode/RFID"),
        ("SG", "Khu Chờ Xuất & Cross-docking (Staging)", "OPERATIONAL", 2.0, 20.0, "#f59e0b", "Đệm chờ xuất & luồng JIT Cross-docking"),
        ("SH", "Khu Xuất hàng & Đóng Container (Shipping)", "OPERATIONAL", 2.0, 20.0, "#16a34a", "2 cửa xuất Container lạnh (Reefer) & xe tải"),
        ("OF", "Văn phòng Điều hành WMS & PCCC", "ADMIN", 20.0, 25.0, "#475569", "Trung tâm điều khiển AS/RS, thẻ kho & an toàn PCCC"),
    ]
    zones_by_code: dict[str, Zone] = {}
    for code, name, ztype, tmin, tmax, color, desc in zone_defs:
        z = Zone(
            code=code,
            name=name,
            zone_type=ztype,
            temp_min_c=tmin,
            temp_max_c=tmax,
            color_hex=color,
            description=desc,
        )
        db.add(z)
        zones_by_code[code] = z
    db.flush()

    # 3. 264 Locations
    locations = generate_standard_locations(db, zones_by_code, aisles=8, bays=6, levels=5)
    loc_by_code = {loc.location_code: loc for loc in locations}

    # 4. 12 Vinamilk Products (6 CL + 6 ST)
    product_defs = [
        ("VNM-SC-100-CD", "Sữa chua ăn Vinamilk Có đường (48 hộp×100g)", "Sữa chua", "Thùng", 60, 5.2, 337.0, "CL", "2–6°C", 45, "A", 265000, 18000, ["cold_chain", "this_way_up", "fragile"], True, 180, 60),
        ("VNM-SC-100-ND", "Sữa chua ăn Vinamilk Nha đam (48 hộp×100g)", "Sữa chua", "Thùng", 60, 5.2, 337.0, "CL", "2–6°C", 45, "A", 295000, 14000, ["cold_chain", "this_way_up", "fragile"], True, 150, 50),
        ("VNM-PB-065-DA", "Sữa chua uống Probi Dâu (60 chai×65ml)", "Men sống", "Thùng", 70, 4.3, 326.0, "CL", "2–6°C", 35, "A", 240000, 16000, ["cold_chain", "this_way_up"], True, 160, 55),
        ("VNM-TT-900-CD", "Sữa tươi thanh trùng 100% Có đường 900ml", "Sữa thanh trùng", "Thùng", 40, 11.2, 473.0, "CL", "2–6°C", 14, "A", 420000, 9000, ["cold_chain", "this_way_up", "fragile"], False, 120, 40),
        ("VNM-PM-120-8M", "Phô mai Vinamilk 8 miếng (24 hộp×120g)", "Phô mai", "Thùng", 80, 3.2, 281.0, "CL", "2–6°C", 180, "B", 680000, 3500, ["cold_chain", "keep_dry"], True, 80, 30),
        ("VNM-KM-450-VA", "Kem hộp Vinamilk Vani 450ml (12 hộp)", "Kem lạnh", "Thùng", 50, 5.8, 315.0, "CL", "2–6°C", 270, "C", 510000, 1800, ["cold_chain", "this_way_up"], True, 60, 20),
        ("VNM-ST-180-CO", "Sữa tươi tiệt trùng 100% Có đường (48×180ml)", "Sữa nước UHT", "Thùng", 64, 9.2, 613.8, "ST", "18–25°C", 180, "A", 355000, 24000, ["this_way_up", "keep_dry", "no_sunlight"], True, 250, 80),
        ("VNM-ST-180-ID", "Sữa tươi tiệt trùng 100% Ít đường (48×180ml)", "Sữa nước UHT", "Thùng", 64, 9.2, 613.8, "ST", "18–25°C", 180, "A", 355000, 19000, ["this_way_up", "keep_dry", "no_sunlight"], True, 200, 70),
        ("VNM-SD-380-OT", "Sữa đặc có đường Ông Thọ Đỏ (48 lon×380g)", "Sữa đặc", "Thùng", 45, 19.0, 880.0, "ST", "18–25°C", 365, "B", 980000, 6200, ["this_way_up", "keep_dry"], True, 100, 35),
        ("VNM-SB-900-OP", "Sữa bột Optimum Gold 4 hộp 900g (6 lon)", "Sữa bột", "Thùng", 40, 6.2, 273.0, "ST", "18–25°C", 540, "B", 2350000, 2600, ["keep_dry", "fragile", "this_way_up"], True, 70, 25),
        ("VNM-VF-1000-CA", "Nước ép cam Vfresh 100% (12 hộp×1L)", "Nước giải khát", "Thùng", 50, 12.6, 655.0, "ST", "18–25°C", 270, "C", 390000, 3200, ["this_way_up", "no_sunlight"], True, 80, 25),
        ("VNM-NL-25K-DG", "Đường tinh luyện Biên Hòa (Bao 25kg NVL)", "Nguyên liệu SX", "Bao", 36, 25.0, 925.0, "ST", "18–25°C", 365, "C", 520000, 2200, ["keep_dry"], True, 90, 30),
    ]

    products: list[Product] = []
    for idx, (sku, name, cat, unit, upp, uwt, pwt, ztype, temp, shelf, abc, cost, dem, syms, stack, rop, ss) in enumerate(product_defs, start=1):
        ean13 = generate_ean13(item_code=100 + idx)
        ean14 = generate_ean14(ean13, indicator="1")
        p = Product(
            sku=sku,
            name=name,
            category=cat,
            unit=unit,
            units_per_pallet=upp,
            unit_weight_kg=uwt,
            pallet_gross_weight_kg=pwt,
            length_cm=120.0,
            width_cm=100.0,
            height_cm=140.0 if stack else 125.0,
            ean13=ean13,
            ean14=ean14,
            storage_zone_type=ztype,
            temp_requirement=temp,
            shelf_life_days=shelf,
            abc_class=abc,
            unit_cost_vnd=float(cost),
            annual_demand=float(dem),
            handling_symbols_json=json.dumps(syms, ensure_ascii=False),
            stackable=stack,
            rop_units=rop,
            safety_stock_units=ss,
        )
        db.add(p)
        products.append(p)
    db.flush()

    # 5. Distribute 48 InventoryLots + RfidTags across CL (A01-A04) & ST (A05-A08)
    cold_slots = [
        loc for loc in locations
        if loc.location_code.startswith("CL-") and not loc.is_locked
    ]
    ambient_slots = [
        loc for loc in locations
        if loc.location_code.startswith("ST-") and not loc.is_locked
    ]
    cold_idx = 0
    amb_idx = 0
    lot_seq = 0
    date_tag = today.strftime("%Y%m%d")

    lots_created: list[InventoryLot] = []
    # 4 lots per SKU = 48 lots across shelves, with varied expiry dates (including near-expiry)
    offsets_by_lot_idx = [
        # (exp_days_from_today, fill_ratio, received_days_ago)
        (8, 0.75, 25),   # Near expiry!
        (22, 1.0, 15),   # Near expiry (<= 30d) + full
        (65, 1.0, 10),   # Full normal
        (120, 0.6, 3),   # Partial fresh
    ]

    for p in products:
        for sub_idx, (exp_offset, ratio, rec_ago) in enumerate(offsets_by_lot_idx):
            lot_seq += 1
            if p.storage_zone_type == "CL":
                loc = cold_slots[cold_idx % len(cold_slots)]
                cold_idx += 2  # spread across bays/levels nicely
                actual_exp_offset = exp_offset if p.shelf_life_days >= 45 else (4 + sub_idx * 3)
            else:
                loc = ambient_slots[amb_idx % len(ambient_slots)]
                amb_idx += 2
                actual_exp_offset = exp_offset if sub_idx != 0 else 19  # make sure some ambient also near expiry

            qty = max(1, int(round(p.units_per_pallet * ratio)))
            wt = round(qty * p.unit_weight_kg + 25.0, 2)
            mfg_d = today - timedelta(days=max(2, p.shelf_life_days - actual_exp_offset))
            exp_d = today + timedelta(days=actual_exp_offset)

            lot_code = f"LOT-{p.sku.replace('VNM-', '')}-{lot_seq:03d}"
            plt_code = generate_pallet_code("PLT", date_tag, lot_seq)

            lot = InventoryLot(
                lot_code=lot_code,
                product_id=p.id,
                location_id=loc.id,
                pallet_code=plt_code,
                qty_units=qty,
                weight_kg=wt,
                unit_cost_vnd=p.unit_cost_vnd,
                mfg_date=mfg_d,
                exp_date=exp_d,
                received_at=now - timedelta(days=rec_ago),
                status="IN_STOCK",
            )
            db.add(lot)
            db.flush()
            lots_created.append(lot)

            epc = generate_rfid_epc(serial=1000 + lot_seq)
            db.add(RfidTag(epc_code=epc, lot_id=lot.id, status="ACTIVE"))

    # 6. Historical InboundOrders, OutboundOrders & StockCards (for IT & Docs)
    inb1 = InboundOrder(
        doc_number=f"PNK-{date_tag}-001",
        source_type="PRODUCTION",
        source_name="Nhà máy Sữa Việt Nam - Mega Factory Bình Dương",
        deliverer_name="Trần Minh Quân",
        vehicle_no="61C-458.92",
        container_no="VNMU-202601",
        seal_no="SEAL-88412",
        seal_intact=True,
        arrival_temp_c=4.2,
        status="COMPLETED",
        completed_at=now - timedelta(days=10),
    )
    db.add(inb1)
    db.flush()
    db.add_all([
        InboundItem(
            inbound_order_id=inb1.id,
            product_id=products[0].id,
            lot_code="LOT-HIST-SC01",
            mfg_date=today - timedelta(days=12),
            exp_date=today + timedelta(days=33),
            doc_qty=120,
            actual_qty=120,
            unit_price_vnd=products[0].unit_cost_vnd,
        ),
        InboundItem(
            inbound_order_id=inb1.id,
            product_id=products[6].id,
            lot_code="LOT-HIST-ST01",
            mfg_date=today - timedelta(days=12),
            exp_date=today + timedelta(days=168),
            doc_qty=128,
            actual_qty=128,
            unit_price_vnd=products[6].unit_cost_vnd,
        ),
    ])

    inb2 = InboundOrder(
        doc_number=f"PNK-{date_tag}-002",
        source_type="SUPPLIER",
        source_name="Công ty Đường Biên Hòa (Nguyên liệu SX)",
        deliverer_name="Lê Hoàng Nam",
        vehicle_no="51D-771.20",
        container_no="CONT-55210",
        seal_no="SEAL-99104",
        seal_intact=True,
        arrival_temp_c=23.5,
        status="COMPLETED",
        completed_at=now - timedelta(days=5),
    )
    db.add(inb2)
    db.flush()
    db.add(
        InboundItem(
            inbound_order_id=inb2.id,
            product_id=products[11].id,
            lot_code="LOT-HIST-NL01",
            mfg_date=today - timedelta(days=20),
            exp_date=today + timedelta(days=345),
            doc_qty=72,
            actual_qty=72,
            unit_price_vnd=products[11].unit_cost_vnd,
        )
    )

    out1 = OutboundOrder(
        doc_number=f"PXK-{date_tag}-001",
        customer_name="Hệ thống Siêu thị Co.opmart TP.HCM",
        customer_address="Quận 1, TP.HCM",
        reason="Xuất bán phân phối Cold Chain (FEFO)",
        strategy="FEFO",
        valuation_method="FIFO",
        status="SHIPPED",
        total_amount_vnd=21200000.0,
        shipped_at=now - timedelta(days=4),
    )
    db.add(out1)
    db.flush()
    db.add(
        OutboundItem(
            outbound_order_id=out1.id,
            product_id=products[0].id,
            lot_id=lots_created[0].id,
            requested_qty=80,
            actual_qty=80,
            unit_price_vnd=products[0].unit_cost_vnd,
            line_total_vnd=80 * products[0].unit_cost_vnd,
            fefo_verified=True,
        )
    )

    out2 = OutboundOrder(
        doc_number=f"PXK-{date_tag}-002",
        customer_name="Hệ thống WinMart Miền Nam",
        customer_address="Bình Dương",
        reason="Xuất đơn hàng sữa UHT định kỳ",
        strategy="FEFO",
        valuation_method="FIFO",
        status="SHIPPED",
        total_amount_vnd=34080000.0,
        shipped_at=now - timedelta(days=2),
    )
    db.add(out2)
    db.flush()
    db.add(
        OutboundItem(
            outbound_order_id=out2.id,
            product_id=products[6].id,
            lot_id=lots_created[24].id,
            requested_qty=96,
            actual_qty=96,
            unit_price_vnd=products[6].unit_cost_vnd,
            line_total_vnd=96 * products[6].unit_cost_vnd,
            fefo_verified=True,
        )
    )

    # Stock cards reflecting current balances for seeded SKUs
    for p in products:
        cur_qty = sum(l.qty_units for l in lots_created if l.product_id == p.id)
        db.add(
            StockCard(
                product_id=p.id,
                tx_date=now - timedelta(days=10),
                doc_number=f"PNK-{date_tag}-001",
                tx_type="IN",
                description="Nhập kho thành phẩm / tồn chuẩn ban đầu",
                qty_in=cur_qty + (80 if p.id == products[0].id else (96 if p.id == products[6].id else 0)),
                qty_out=0,
                balance_after=cur_qty + (80 if p.id == products[0].id else (96 if p.id == products[6].id else 0)),
                unit_cost_vnd=p.unit_cost_vnd,
            )
        )
        if p.id == products[0].id:
            db.add(
                StockCard(
                    product_id=p.id,
                    tx_date=now - timedelta(days=4),
                    doc_number=f"PXK-{date_tag}-001",
                    tx_type="OUT",
                    description="Xuất bán Siêu thị Co.opmart TP.HCM (FEFO)",
                    qty_in=0,
                    qty_out=80,
                    balance_after=cur_qty,
                    unit_cost_vnd=p.unit_cost_vnd,
                )
            )
        elif p.id == products[6].id:
            db.add(
                StockCard(
                    product_id=p.id,
                    tx_date=now - timedelta(days=2),
                    doc_number=f"PXK-{date_tag}-002",
                    tx_type="OUT",
                    description="Xuất bán WinMart Miền Nam (FEFO)",
                    qty_in=0,
                    qty_out=96,
                    balance_after=cur_qty,
                    unit_cost_vnd=p.unit_cost_vnd,
                )
            )

    # 7. Sample ContainerPlan (20ft Reefer)
    sample_pack = pack_container_3d(
        "20FT_REEFER",
        [
            {
                "sku": products[0].sku,
                "name": products[0].name,
                "lot_code": lots_created[0].lot_code,
                "pallet_code": lots_created[0].pallet_code,
                "length_cm": 120.0,
                "width_cm": 100.0,
                "height_cm": 110.0,
                "weight_kg": 337.0,
                "qty": 6,
                "stackable": True,
                "color": "#0ea5e9",
            },
            {
                "sku": products[2].sku,
                "name": products[2].name,
                "lot_code": lots_created[8].lot_code,
                "pallet_code": lots_created[8].pallet_code,
                "length_cm": 120.0,
                "width_cm": 100.0,
                "height_cm": 110.0,
                "weight_kg": 326.0,
                "qty": 4,
                "stackable": True,
                "color": "#1d4ed8",
            },
        ],
    )
    db.add(
        ContainerPlan(
            plan_code=f"CONT-{date_tag}-001",
            outbound_order_id=out1.id,
            container_type=sample_pack["container_type"],
            inner_l_cm=sample_pack["inner_l_cm"],
            inner_w_cm=sample_pack["inner_w_cm"],
            inner_h_cm=sample_pack["inner_h_cm"],
            max_payload_kg=sample_pack["max_payload_kg"],
            total_cargo_weight_kg=sample_pack["total_cargo_weight_kg"],
            volume_utilization_pct=sample_pack["volume_utilization_pct"],
            weight_utilization_pct=sample_pack["weight_utilization_pct"],
            cog_x_cm=sample_pack["cog_x_cm"],
            cog_y_cm=sample_pack["cog_y_cm"],
            cog_z_cm=sample_pack["cog_z_cm"],
            is_balanced=sample_pack["is_balanced"],
            placements_json=json.dumps(sample_pack["placements"], ensure_ascii=False),
            unplaced_json=json.dumps(sample_pack["unplaced"], ensure_ascii=False),
        )
    )

    db.commit()
    return {
        "seeded": True,
        "products": len(products),
        "locations": len(locations),
        "lots": len(lots_created),
    }


def reset_demo_db(db: Session) -> dict[str, Any]:
    """Reset the database to the initial Vinamilk demo snapshot."""
    return seed_vinamilk_data(db, force_reset=True)
