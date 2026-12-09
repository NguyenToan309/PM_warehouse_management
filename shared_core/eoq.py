"""Chapter 2 Inventory Models: Basic EOQ, EPQ (non-instantaneous delivery), Quantity Discount, ROP."""

from __future__ import annotations

import math
from typing import Any


def calculate_eoq_basic(
    D: float,
    S: float,
    H: float,
    unit_price: float = 0.0,
    working_days: int = 365,
    lead_time_days: float = 0.0,
    safety_stock: float = 0.0,
) -> dict[str, Any]:
    """Compute Basic EOQ, total inventory cost, order frequency, cycle time, and ROP."""
    if D <= 0 or S <= 0 or H <= 0:
        raise ValueError("D, S, and H must be > 0")
    if working_days <= 0:
        raise ValueError("working_days must be > 0")
    if unit_price < 0 or lead_time_days < 0 or safety_stock < 0:
        raise ValueError("unit_price, lead_time_days, and safety_stock must be >= 0")

    q_star = math.sqrt((2.0 * D * S) / H)
    ordering_cost = (D / q_star) * S
    holding_cost = (q_star / 2.0) * H
    purchase_cost = D * unit_price
    total_inventory_cost = ordering_cost + holding_cost
    total_cost_with_purchase = total_inventory_cost + purchase_cost
    orders_per_year = D / q_star
    cycle_days = working_days / orders_per_year
    daily_demand = D / working_days
    rop = daily_demand * lead_time_days + safety_stock

    return {
        "model": "EOQ_BASIC",
        "optimal_order_qty": round(q_star, 2),
        "ordering_cost": round(ordering_cost, 2),
        "holding_cost": round(holding_cost, 2),
        "total_inventory_cost": round(total_inventory_cost, 2),
        "purchase_cost": round(purchase_cost, 2),
        "total_cost_with_purchase": round(total_cost_with_purchase, 2),
        "orders_per_year": round(orders_per_year, 2),
        "cycle_days": round(cycle_days, 2),
        "daily_demand": round(daily_demand, 4),
        "reorder_point": round(rop, 2),
    }


def calculate_epq(
    D: float,
    S: float,
    H: float,
    d: float,
    p: float,
    unit_price: float = 0.0,
    working_days: int = 365,
) -> dict[str, Any]:
    """Compute Economic Production / Non-instantaneous Delivery Quantity (EPQ)."""
    if D <= 0 or S <= 0 or H <= 0 or d <= 0 or p <= 0:
        raise ValueError("D, S, H, d, and p must be > 0")
    if p <= d:
        raise ValueError("Delivery/production rate p must be strictly greater than usage rate d")
    if unit_price < 0 or working_days <= 0:
        raise ValueError("Invalid unit_price or working_days")

    factor = 1.0 - (d / p)
    q_star = math.sqrt((2.0 * D * S) / (H * factor))
    max_inventory = q_star * factor
    ordering_cost = (D / q_star) * S
    holding_cost = (max_inventory / 2.0) * H
    total_inventory_cost = ordering_cost + holding_cost
    total_cost_with_purchase = total_inventory_cost + D * unit_price
    orders_per_year = D / q_star
    cycle_days = working_days / orders_per_year

    return {
        "model": "EPQ_NON_INSTANTANEOUS",
        "optimal_order_qty": round(q_star, 2),
        "max_inventory": round(max_inventory, 2),
        "ordering_cost": round(ordering_cost, 2),
        "holding_cost": round(holding_cost, 2),
        "total_inventory_cost": round(total_inventory_cost, 2),
        "total_cost_with_purchase": round(total_cost_with_purchase, 2),
        "orders_per_year": round(orders_per_year, 2),
        "cycle_days": round(cycle_days, 2),
    }


def calculate_eoq_quantity_discount(
    D: float,
    S: float,
    price_breaks: list[dict[str, Any]],
    holding_rate: float | None = None,
    fixed_H: float | None = None,
) -> dict[str, Any]:
    """Solve EOQ with Quantity Discounts for both H = const and H = holding_rate * unit_price."""
    if D <= 0 or S <= 0:
        raise ValueError("D and S must be > 0")
    if not price_breaks:
        raise ValueError("price_breaks must not be empty")
    if (holding_rate is None) == (fixed_H is None):
        raise ValueError("Specify exactly one of holding_rate or fixed_H")
    if holding_rate is not None and holding_rate <= 0:
        raise ValueError("holding_rate must be > 0")
    if fixed_H is not None and fixed_H <= 0:
        raise ValueError("fixed_H must be > 0")

    sorted_breaks = sorted(price_breaks, key=lambda b: float(b["unit_price"]))
    candidates: list[dict[str, Any]] = []

    for brk in sorted_breaks:
        min_q = float(brk["min_qty"])
        max_q = float(brk["max_qty"]) if brk.get("max_qty") is not None else float("inf")
        price = float(brk["unit_price"])
        if min_q <= 0 or price <= 0 or max_q < min_q:
            raise ValueError(f"Invalid price break: {brk}")

        h_val = fixed_H if fixed_H is not None else float(holding_rate) * price
        raw_eoq = math.sqrt((2.0 * D * S) / h_val)

        if min_q <= raw_eoq <= max_q:
            eval_q = raw_eoq
            feasible = True
        elif raw_eoq < min_q:
            eval_q = min_q
            feasible = False
        else:
            # raw_eoq > max_q: evaluate at max_q (rare upper-bound case)
            eval_q = max_q
            feasible = False

        tc = (D / eval_q) * S + (eval_q / 2.0) * h_val + D * price
        candidates.append(
            {
                "min_qty": min_q,
                "max_qty": None if math.isinf(max_q) else max_q,
                "unit_price": price,
                "holding_cost_per_unit": round(h_val, 4),
                "raw_eoq": round(raw_eoq, 2),
                "evaluated_qty": round(eval_q, 2),
                "is_raw_eoq_feasible": feasible,
                "total_cost": round(tc, 2),
            }
        )

    best = min(candidates, key=lambda c: c["total_cost"])
    return {
        "model": "EOQ_DISCOUNT_FIXED_H" if fixed_H is not None else "EOQ_DISCOUNT_VAR_H",
        "optimal_order_qty": best["evaluated_qty"],
        "optimal_unit_price": best["unit_price"],
        "min_total_cost": best["total_cost"],
        "evaluations": candidates,
    }
