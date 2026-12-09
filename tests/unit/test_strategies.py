"""Unit tests for shared_core.strategies."""

from datetime import date, timedelta

from shared_core.strategies import (
    allocate_outbound_lots,
    check_fefo_compliance,
    classify_abc,
    compute_location_status,
    suggest_putaway_location,
)


def test_classify_abc_pareto() -> None:
    items = [
        {"sku": "SKU-1", "annual_demand": 1000, "unit_cost_vnd": 750},  # 750,000 (~75%) -> A
        {"sku": "SKU-2", "annual_demand": 1000, "unit_cost_vnd": 150},  # 150,000 (~15%, cum 90%) -> B
        {"sku": "SKU-3", "annual_demand": 500, "unit_cost_vnd": 100},   # 50,000 (~5%, cum 95%) -> B
        {"sku": "SKU-4", "annual_demand": 500, "unit_cost_vnd": 100},   # 50,000 (~5%, cum 100%) -> C
    ]
    res = classify_abc(items)
    by_sku = {r["sku"]: r["abc_class"] for r in res}
    assert by_sku["SKU-1"] == "A"
    assert by_sku["SKU-2"] == "B"
    assert by_sku["SKU-4"] == "C"


def test_compute_location_status_all_states() -> None:
    today = date(2026, 12, 9)
    assert compute_location_status(True, 50, 100, today + timedelta(days=60), today) == "Khóa"
    assert compute_location_status(False, 0, 100, None, today) == "Trống"
    assert compute_location_status(False, 50, 100, today - timedelta(days=1), today) == "Hết hạn"
    assert compute_location_status(False, 50, 100, today + timedelta(days=15), today) == "Cận hạn"
    assert compute_location_status(False, 100, 100, today + timedelta(days=90), today) == "Đầy"
    assert compute_location_status(False, 40, 100, today + timedelta(days=90), today) == "Đang dùng"


def test_suggest_putaway_location_respects_cold_chain_and_weight() -> None:
    locs = [
        {"location_code": "ST-A05-B01-L1-P01", "zone_code": "ST", "bay": "B01", "level": "L1", "current_qty": 0, "is_locked": False, "max_weight_kg": 1000, "abc_zone": "A"},
        {"location_code": "CL-A01-B01-L1-P01", "zone_code": "CL", "bay": "B01", "level": "L1", "current_qty": 0, "is_locked": True, "max_weight_kg": 1000, "abc_zone": "A"},
        {"location_code": "CL-A01-B02-L1-P01", "zone_code": "CL", "bay": "B02", "level": "L1", "current_qty": 0, "is_locked": False, "max_weight_kg": 500, "abc_zone": "A"},
        {"location_code": "CL-A01-B03-L1-P01", "zone_code": "CL", "bay": "B03", "level": "L1", "current_qty": 0, "is_locked": False, "max_weight_kg": 1000, "abc_zone": "B"},
        {"location_code": "SG-A00-B01-L1-P01", "zone_code": "SG", "bay": "B01", "level": "L1", "current_qty": 0, "is_locked": False, "max_weight_kg": 1500, "abc_zone": "A"},
    ]
    cold_lot = {"storage_zone_type": "CL", "weight_kg": 800, "abc_class": "A", "exp_date": date.today() + timedelta(days=10)}
    picked = suggest_putaway_location(cold_lot, locs, strategy="FEFO")
    assert picked is not None
    # Skips locked B01, skips overweight B02 (max 500), skips ST -> chooses CL-A01-B03-L1-P01
    assert picked["location_code"] == "CL-A01-B03-L1-P01"

    # JIT cross-docking picks SG staging slot
    jit_picked = suggest_putaway_location(cold_lot, locs, strategy="JIT")
    assert jit_picked is not None
    assert jit_picked["location_code"] == "SG-A00-B01-L1-P01"


def test_outbound_allocation_and_fefo_compliance() -> None:
    today = date(2026, 12, 9)
    lots = [
        {"id": 1, "lot_code": "LOT-EXP", "location_code": "CL-A01-B01-L1-P01", "qty_units": 50, "exp_date": "2026-12-01", "received_at": "2026-11-01T08:00:00", "unit_cost_vnd": 100},
        {"id": 2, "lot_code": "LOT-OLD-NEAR", "location_code": "CL-A01-B02-L1-P01", "qty_units": 30, "exp_date": "2026-12-20", "received_at": "2026-11-20T08:00:00", "unit_cost_vnd": 100},
        {"id": 3, "lot_code": "LOT-FIRST-IN-FAR", "location_code": "CL-A01-B03-L1-P01", "qty_units": 40, "exp_date": "2027-02-01", "received_at": "2026-11-10T08:00:00", "unit_cost_vnd": 100},
    ]

    fefo = allocate_outbound_lots(lots, 50, strategy="FEFO", today=today)
    assert fefo["is_complete"] is True
    assert [a["lot_code"] for a in fefo["allocations"]] == ["LOT-OLD-NEAR", "LOT-FIRST-IN-FAR"]
    assert fefo["allocations"][0]["allocated_qty"] == 30
    assert fefo["allocations"][1]["allocated_qty"] == 20

    fifo = allocate_outbound_lots(lots, 50, strategy="FIFO", today=today)
    assert [a["lot_code"] for a in fifo["allocations"]] == ["LOT-FIRST-IN-FAR", "LOT-OLD-NEAR"]

    lifo = allocate_outbound_lots(lots, 20, strategy="LIFO", today=today)
    assert [a["lot_code"] for a in lifo["allocations"]] == ["LOT-OLD-NEAR"]

    # FEFO compliance camera check
    bad_scan = check_fefo_compliance(lots[2], lots, today=today)
    assert bad_scan["compliant"] is False
    assert "VI PHẠM FEFO" in bad_scan["message"]

    good_scan = check_fefo_compliance(lots[1], lots, today=today)
    assert good_scan["compliant"] is True
