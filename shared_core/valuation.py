"""Inventory outbound valuation methods per Chapter 4 slides: Specific, FIFO, Weighted Average."""

from __future__ import annotations

from collections import deque
from typing import Any


def value_specific(picks: list[dict[str, Any]]) -> dict[str, Any]:
    """Calculate issued inventory value using Specific Identification."""
    lines: list[dict[str, Any]] = []
    total_qty = 0.0
    total_value = 0.0
    for p in picks:
        qty = float(p["qty"])
        cost = float(p["unit_cost_vnd"])
        if qty < 0 or cost < 0:
            raise ValueError("qty and unit_cost_vnd must be >= 0")
        val = qty * cost
        total_qty += qty
        total_value += val
        lines.append(
            {
                "lot_code": p.get("lot_code"),
                "qty": qty,
                "unit_cost_vnd": cost,
                "line_total_vnd": round(val, 2),
            }
        )
    return {
        "method": "SPECIFIC",
        "total_issued_qty": round(total_qty, 4),
        "total_issued_value_vnd": round(total_value, 2),
        "lines": lines,
    }


def value_fifo(
    opening_lots: list[dict[str, Any]],
    movements: list[dict[str, Any]],
) -> dict[str, Any]:
    """Calculate chronological FIFO outbound valuation and ending inventory."""
    queue: deque[dict[str, float]] = deque()
    for lot in opening_lots:
        qty = float(lot["qty"])
        cost = float(lot["unit_cost_vnd"])
        if qty < 0 or cost < 0:
            raise ValueError("Opening lot qty and unit_cost_vnd must be >= 0")
        if qty > 0:
            queue.append({"qty": qty, "unit_cost_vnd": cost})

    issues: list[dict[str, Any]] = []
    total_issued_qty = 0.0
    total_issued_value = 0.0

    for mv in movements:
        mv_type = str(mv["type"]).strip().upper()
        qty = float(mv["qty"])
        if qty <= 0:
            raise ValueError("Movement qty must be > 0")

        if mv_type == "IN":
            cost = float(mv["unit_cost_vnd"])
            if cost < 0:
                raise ValueError("Receipt unit_cost_vnd must be >= 0")
            queue.append({"qty": qty, "unit_cost_vnd": cost})
        elif mv_type == "OUT":
            remaining = qty
            issue_value = 0.0
            breakdown: list[dict[str, float]] = []
            while remaining > 0:
                if not queue:
                    raise ValueError("Insufficient inventory during FIFO issue")
                head = queue[0]
                take = min(head["qty"], remaining)
                line_val = take * head["unit_cost_vnd"]
                issue_value += line_val
                breakdown.append(
                    {
                        "qty": round(take, 4),
                        "unit_cost_vnd": head["unit_cost_vnd"],
                        "value_vnd": round(line_val, 2),
                    }
                )
                head["qty"] -= take
                remaining -= take
                if head["qty"] <= 1e-9:
                    queue.popleft()

            total_issued_qty += qty
            total_issued_value += issue_value
            issues.append(
                {
                    "date": mv.get("date"),
                    "qty": qty,
                    "value_vnd": round(issue_value, 2),
                    "breakdown": breakdown,
                }
            )
        else:
            raise ValueError(f"Unsupported movement type '{mv['type']}', expected IN or OUT")

    ending_qty = sum(item["qty"] for item in queue)
    ending_value = sum(item["qty"] * item["unit_cost_vnd"] for item in queue)

    return {
        "method": "FIFO",
        "issues": issues,
        "total_issued_qty": round(total_issued_qty, 4),
        "total_issued_value_vnd": round(total_issued_value, 2),
        "ending_qty": round(ending_qty, 4),
        "ending_value_vnd": round(ending_value, 2),
    }


def value_weighted_average(
    opening_qty: float,
    opening_unit_cost: float,
    receipts: list[dict[str, Any]],
    total_issued_qty: float,
) -> dict[str, Any]:
    """Calculate end-of-period weighted average unit cost and issued value."""
    if opening_qty < 0 or opening_unit_cost < 0 or total_issued_qty < 0:
        raise ValueError("Quantities and unit cost must be >= 0")

    total_qty = float(opening_qty)
    total_value = float(opening_qty) * float(opening_unit_cost)
    for r in receipts:
        rq = float(r["qty"])
        rc = float(r["unit_cost_vnd"])
        if rq < 0 or rc < 0:
            raise ValueError("Receipt qty and unit_cost_vnd must be >= 0")
        total_qty += rq
        total_value += rq * rc

    if total_qty <= 0:
        raise ValueError("Total available quantity must be > 0")
    if total_issued_qty > total_qty + 1e-9:
        raise ValueError("total_issued_qty cannot exceed total available quantity")

    avg_unit_cost = total_value / total_qty
    issued_value = total_issued_qty * avg_unit_cost
    ending_qty = total_qty - total_issued_qty
    ending_value = ending_qty * avg_unit_cost

    return {
        "method": "WEIGHTED_AVG",
        "weighted_avg_unit_cost_vnd": round(avg_unit_cost, 4),
        "total_available_qty": round(total_qty, 4),
        "total_issued_qty": round(total_issued_qty, 4),
        "total_issued_value_vnd": round(issued_value, 2),
        "ending_qty": round(ending_qty, 4),
        "ending_value_vnd": round(ending_value, 2),
    }
