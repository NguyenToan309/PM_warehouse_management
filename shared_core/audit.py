"""Step 3 Inventory Audit reconciliation: book vs physical variance, shrinkage, and IRA %."""

from __future__ import annotations

from typing import Any


def evaluate_audit_items(items: list[dict[str, Any]]) -> dict[str, Any]:
    """Evaluate audit counts against book stock and compute IRA % and shrinkage value."""
    evaluated: list[dict[str, Any]] = []
    matched_count = 0
    total_book = 0
    total_actual = 0
    total_shortage = 0
    total_surplus = 0
    total_loss_value = 0.0
    total_variance_value = 0.0

    for item in items:
        book_qty = int(item.get("book_qty", 0))
        actual_qty = int(item.get("actual_qty", 0))
        unit_cost = float(item.get("unit_cost_vnd", 0.0))
        condition = str(item.get("condition", "OK")).strip().upper()
        if book_qty < 0 or actual_qty < 0 or unit_cost < 0:
            raise ValueError("book_qty, actual_qty, and unit_cost_vnd must be >= 0")

        variance_qty = actual_qty - book_qty
        variance_val = variance_qty * unit_cost

        if condition == "DAMAGED":
            variance_type = "DAMAGED"
        elif condition == "EXPIRED":
            variance_type = "EXPIRED"
        elif variance_qty == 0:
            variance_type = "MATCH"
            matched_count += 1
        elif variance_qty > 0:
            variance_type = "SURPLUS"
            total_surplus += variance_qty
        else:
            variance_type = "LOSS"
            total_shortage += abs(variance_qty)

        if variance_qty < 0:
            total_loss_value += abs(variance_qty) * unit_cost
        total_book += book_qty
        total_actual += actual_qty
        total_variance_value += variance_val

        row = dict(item)
        row["variance_qty"] = variance_qty
        row["variance_type"] = variance_type
        row["variance_value_vnd"] = round(variance_val, 2)
        evaluated.append(row)

    total_items = len(items)
    ira_percent = (matched_count / total_items * 100.0) if total_items > 0 else 100.0

    return {
        "total_locations_checked": total_items,
        "matched_locations": matched_count,
        "ira_percent": round(ira_percent, 2),
        "total_book_qty": total_book,
        "total_actual_qty": total_actual,
        "total_shortage_qty": total_shortage,
        "total_surplus_qty": total_surplus,
        "total_loss_value_vnd": round(total_loss_value, 2),
        "net_variance_value_vnd": round(total_variance_value, 2),
        "items": evaluated,
    }
