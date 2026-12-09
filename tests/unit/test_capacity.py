"""Unit tests for shared_core.capacity."""

import pytest

from shared_core.capacity import CapacityInput, calculate_warehouse_capacity, check_load_safety


def test_capacity_4_steps_matches_course_slide_example() -> None:
    # Course slide example: 6 rows * 40 pallets/row * 5 levels = 1,200 pallets
    inp = CapacityInput(
        usable_length_m=50.0,
        usable_width_m=30.0,
        usable_height_m=9.0,
        aisle_width_m=3.5,
        rack_depth_m=2.2,
        pallet_length_m=1.0,
        pallet_width_m=1.2,
        pallet_height_m=1.5,
        safety_clearance_m=0.3,
        max_pallet_weight_kg=1000.0,
        rack_length_m=48.0,
        total_aisle_width_m=16.8,
    )
    res = calculate_warehouse_capacity(inp)
    assert res.calc_aisles == 6
    assert res.calc_bays_per_aisle == 40
    assert res.calc_levels == 5
    assert res.calc_total_pallets == 1200
    assert res.calc_total_weight_kg == 1200000.0
    assert res.calc_total_weight_tons == 1200.0


def test_capacity_pitch_mode_and_deducted_area() -> None:
    inp = CapacityInput(
        usable_length_m=20.0,
        usable_width_m=24.0,
        usable_height_m=9.0,
        aisle_width_m=3.0,
        rack_depth_m=1.2,
        pallet_length_m=1.0,
        pallet_width_m=1.2,
        pallet_height_m=1.5,
        safety_clearance_m=0.3,
        max_pallet_weight_kg=1200.0,
        deducted_area_m2=40.0,
    )
    res = calculate_warehouse_capacity(inp)
    # floor(24 / (1.2 + 3.0)) = 5; floor(20 / 1.2) = 16; floor(9 / 1.8) = 5
    assert res.calc_aisles == 5
    assert res.calc_bays_per_aisle == 16
    assert res.calc_levels == 5
    assert res.calc_total_pallets == 400
    assert res.effective_area_m2 == 440.0


def test_capacity_invalid_inputs_raise_value_error() -> None:
    with pytest.raises(ValueError):
        calculate_warehouse_capacity(
            CapacityInput(
                usable_length_m=0.0,
                usable_width_m=10.0,
                usable_height_m=9.0,
                aisle_width_m=3.0,
                rack_depth_m=2.0,
                pallet_length_m=1.0,
                pallet_width_m=1.2,
                pallet_height_m=1.5,
            )
        )


def test_check_load_safety_detects_overload() -> None:
    safe = check_load_safety(900.0, 1000.0, 4000.0, 5000.0)
    assert safe["is_safe"] is True
    assert safe["warnings"] == []

    over = check_load_safety(1100.0, 1000.0, 4200.0, 5000.0)
    assert over["is_safe"] is False
    assert over["pallet_ok"] is False
    assert over["level_ok"] is False
    assert len(over["warnings"]) == 2
