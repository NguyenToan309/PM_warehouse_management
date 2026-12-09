"""Unit tests for shared_core.valuation and shared_core.eoq matching course slides."""

import pytest

from shared_core.eoq import calculate_eoq_basic, calculate_eoq_quantity_discount, calculate_epq
from shared_core.valuation import value_fifo, value_specific, value_weighted_average


def test_valuation_specific_slide_ch4_p17() -> None:
    res = value_specific([
        {"lot_code": "LOT-02-01", "qty": 30, "unit_cost_vnd": 5100},
        {"lot_code": "LOT-OPEN", "qty": 10, "unit_cost_vnd": 5000},
    ])
    assert res["total_issued_qty"] == 40
    assert res["total_issued_value_vnd"] == 203000.0


def test_valuation_fifo_slide_ch4_p19() -> None:
    res = value_fifo(
        opening_lots=[{"qty": 20000, "unit_cost_vnd": 8000}],
        movements=[
            {"date": "2020-01-05", "type": "IN", "qty": 5000, "unit_cost_vnd": 8200},
            {"date": "2020-01-10", "type": "OUT", "qty": 21000},
            {"date": "2020-01-15", "type": "IN", "qty": 15000, "unit_cost_vnd": 8300},
            {"date": "2020-01-25", "type": "OUT", "qty": 8000},
        ],
    )
    assert res["issues"][0]["value_vnd"] == 168200000.0
    assert res["issues"][1]["value_vnd"] == 66000000.0
    assert res["total_issued_value_vnd"] == 234200000.0
    assert res["ending_qty"] == 11000.0
    assert res["ending_value_vnd"] == 91300000.0


def test_valuation_weighted_avg_slide_ch4_p21() -> None:
    res = value_weighted_average(
        opening_qty=20000,
        opening_unit_cost=8000,
        receipts=[
            {"qty": 5000, "unit_cost_vnd": 8200},
            {"qty": 8000, "unit_cost_vnd": 8200},
        ],
        total_issued_qty=21000,
    )
    expected_avg = 266600000 / 33000
    assert res["weighted_avg_unit_cost_vnd"] == pytest.approx(expected_avg, rel=1e-4)
    assert res["total_issued_value_vnd"] == pytest.approx(21000 * expected_avg, rel=1e-4)
    assert res["ending_qty"] == 12000.0


def test_eoq_basic_epq_and_discounts() -> None:
    basic = calculate_eoq_basic(D=1000, S=10, H=0.5, unit_price=20, working_days=250, lead_time_days=5, safety_stock=10)
    assert basic["optimal_order_qty"] == 200.0
    assert basic["ordering_cost"] == 50.0
    assert basic["holding_cost"] == 50.0
    assert basic["reorder_point"] == 30.0  # (1000/250)*5 + 10

    epq = calculate_epq(D=1000, S=10, H=0.5, d=4, p=8)
    assert epq["optimal_order_qty"] == pytest.approx(282.84, rel=1e-3)
    assert epq["max_inventory"] == pytest.approx(141.42, rel=1e-3)

    with pytest.raises(ValueError):
        calculate_epq(D=1000, S=10, H=0.5, d=10, p=8)

    disc_var = calculate_eoq_quantity_discount(
        D=5000,
        S=49,
        price_breaks=[
            {"min_qty": 1, "max_qty": 999, "unit_price": 5.0},
            {"min_qty": 1000, "max_qty": 1999, "unit_price": 4.8},
            {"min_qty": 2000, "max_qty": None, "unit_price": 4.75},
        ],
        holding_rate=0.2,
    )
    assert disc_var["optimal_order_qty"] == 1000.0
    assert disc_var["optimal_unit_price"] == 4.8

    disc_fixed = calculate_eoq_quantity_discount(
        D=1200,
        S=25,
        price_breaks=[
            {"min_qty": 1, "max_qty": 199, "unit_price": 10.0},
            {"min_qty": 200, "max_qty": None, "unit_price": 9.0},
        ],
        fixed_H=2.0,
    )
    assert disc_fixed["optimal_unit_price"] == 9.0
