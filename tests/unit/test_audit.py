"""Unit tests for shared_core.audit."""

from shared_core.audit import evaluate_audit_items


def test_evaluate_audit_items_variance_and_ira() -> None:
    res = evaluate_audit_items([
        {"location_code": "CL-A01-B01-L1-P01", "book_qty": 100, "actual_qty": 100, "unit_cost_vnd": 10000, "condition": "OK"},
        {"location_code": "CL-A01-B02-L1-P01", "book_qty": 80, "actual_qty": 75, "unit_cost_vnd": 10000, "condition": "OK"},
        {"location_code": "ST-A05-B01-L1-P01", "book_qty": 50, "actual_qty": 53, "unit_cost_vnd": 20000, "condition": "OK"},
        {"location_code": "ST-A05-B02-L1-P01", "book_qty": 40, "actual_qty": 40, "unit_cost_vnd": 15000, "condition": "DAMAGED"},
    ])
    assert res["total_locations_checked"] == 4
    assert res["matched_locations"] == 1
    assert res["ira_percent"] == 25.0
    assert res["total_shortage_qty"] == 5
    assert res["total_surplus_qty"] == 3
    assert res["total_loss_value_vnd"] == 50000.0
    assert res["items"][1]["variance_type"] == "LOSS"
    assert res["items"][2]["variance_type"] == "SURPLUS"
    assert res["items"][3]["variance_type"] == "DAMAGED"
