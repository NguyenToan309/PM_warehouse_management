"""Inventory slotting, picking, ABC Pareto, JIT/Cross-docking, and FEFO compliance rules."""

from __future__ import annotations

import random
from datetime import date, datetime
from typing import Any


def _to_date(val: date | datetime | str | None) -> date | None:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    if isinstance(val, str):
        return date.fromisoformat(val[:10])
    raise TypeError(f"Unsupported date value: {type(val)}")


def _to_datetime(val: datetime | date | str | None) -> datetime:
    if val is None:
        return datetime.min
    if isinstance(val, datetime):
        return val
    if isinstance(val, date):
        return datetime.combine(val, datetime.min.time())
    if isinstance(val, str):
        return datetime.fromisoformat(val)
    raise TypeError(f"Unsupported datetime value: {type(val)}")


def classify_abc(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Classify inventory items into A / B / C groups using Pareto annual consumption value."""
    if not items:
        return []

    enriched: list[dict[str, Any]] = []
    total_value = 0.0
    for item in items:
        demand = float(item.get("annual_demand", 0.0))
        cost = float(item.get("unit_cost_vnd", 0.0))
        if demand < 0 or cost < 0:
            raise ValueError("annual_demand and unit_cost_vnd must be >= 0")
        annual_val = demand * cost
        total_value += annual_val
        copy_item = dict(item)
        copy_item["annual_value"] = round(annual_val, 2)
        enriched.append(copy_item)

    enriched.sort(key=lambda x: x["annual_value"], reverse=True)

    cumulative = 0.0
    for row in enriched:
        if total_value > 0:
            share_pct = (row["annual_value"] / total_value) * 100.0
        else:
            share_pct = 0.0
        prev_cum = cumulative
        cumulative += share_pct
        row["value_share_pct"] = round(share_pct, 2)
        row["cumulative_share_pct"] = round(cumulative, 2)

        # Standard Pareto: items bringing cumulative share up to ~80% are A, next ~15% (<=95%) are B, rest C.
        # Include the first item or boundary item whose prev_cum < 80% in A if it keeps A meaningful,
        # or strict cumulative <= 80.0% with first item always A when total_value > 0.
        if total_value == 0:
            row["abc_class"] = "C"
        elif prev_cum == 0.0 or cumulative <= 80.0001:
            row["abc_class"] = "A"
        elif prev_cum < 80.0 and (80.0 - prev_cum) >= (cumulative - 80.0):
            row["abc_class"] = "A"
        elif cumulative <= 95.0001 or (prev_cum < 95.0 and (95.0 - prev_cum) >= (cumulative - 95.0)):
            row["abc_class"] = "B"
        else:
            row["abc_class"] = "C"

    return enriched


def compute_location_status(
    is_locked: bool,
    current_qty: int,
    max_capacity: int,
    exp_date: date | datetime | str | None = None,
    today: date | None = None,
    near_expiry_days: int = 30,
) -> str:
    """Determine standard warehouse location status matching course layout conventions."""
    if is_locked:
        return "Khóa"
    if current_qty <= 0:
        return "Trống"

    ref_today = today if today is not None else date.today()
    exp = _to_date(exp_date)
    if exp is not None:
        days_left = (exp - ref_today).days
        if days_left < 0:
            return "Hết hạn"
        if days_left <= near_expiry_days:
            return "Cận hạn"

    if max_capacity > 0 and current_qty >= max_capacity:
        return "Đầy"
    return "Đang dùng"


def _bay_num(loc: dict[str, Any]) -> int:
    bay = str(loc.get("bay", "B99"))
    digits = "".join(ch for ch in bay if ch.isdigit())
    return int(digits) if digits else 99


def _level_num(loc: dict[str, Any]) -> int:
    lvl = str(loc.get("level", "L99"))
    digits = "".join(ch for ch in lvl if ch.isdigit())
    return int(digits) if digits else 99


def suggest_putaway_location(
    lot_info: dict[str, Any],
    candidate_locations: list[dict[str, Any]],
    strategy: str = "FEFO",
    rng_seed: int | None = None,
) -> dict[str, Any] | None:
    """Suggest the best storage location respecting temperature zone, weight, and lock constraints."""
    strat = strategy.strip().upper()
    valid_strategies = {"FEFO", "FIFO", "LIFO", "ABC", "JIT", "CHAOTIC"}
    if strat not in valid_strategies:
        raise ValueError(f"Unsupported putaway strategy '{strategy}'")

    required_zone = str(lot_info.get("storage_zone_type", "ST")).upper()
    lot_weight = float(lot_info.get("weight_kg", 0.0))
    abc_class = str(lot_info.get("abc_class", "B")).upper()
    is_jit = bool(lot_info.get("is_jit", False)) or strat == "JIT"

    eligible: list[dict[str, Any]] = []
    for loc in candidate_locations:
        if loc.get("is_locked", False):
            continue
        if int(loc.get("current_qty", 0)) > 0:
            continue
        max_w = float(loc.get("max_weight_kg", 0.0))
        if max_w > 0 and lot_weight > max_w:
            continue

        loc_zone = str(loc.get("zone_code") or loc.get("zone_type") or "").upper()
        if is_jit and loc_zone in ("SG", "SH", "PK"):
            eligible.append(loc)
            continue

        if loc_zone == required_zone:
            eligible.append(loc)

    if not eligible:
        # If JIT requested but no staging/picking slots free, fallback to matching storage zone
        if is_jit:
            for loc in candidate_locations:
                if (
                    not loc.get("is_locked", False)
                    and int(loc.get("current_qty", 0)) == 0
                    and str(loc.get("zone_code") or loc.get("zone_type") or "").upper() == required_zone
                    and (float(loc.get("max_weight_kg", 0.0)) == 0 or lot_weight <= float(loc.get("max_weight_kg", 0.0)))
                ):
                    eligible.append(loc)
        if not eligible:
            return None

    if strat == "CHAOTIC":
        rng = random.Random(rng_seed)
        return rng.choice(eligible)

    if strat == "ABC":
        def abc_key(loc: dict[str, Any]) -> tuple[int, int, int, str]:
            loc_abc = str(loc.get("abc_zone", "")).upper()
            abc_mismatch = 0 if loc_abc == abc_class else 1
            bay = _bay_num(loc)
            lvl = _level_num(loc)
            if abc_class == "A":
                return (abc_mismatch, lvl, bay, str(loc.get("location_code", "")))
            if abc_class == "C":
                return (abc_mismatch, -bay, -lvl, str(loc.get("location_code", "")))
            return (abc_mismatch, bay, lvl, str(loc.get("location_code", "")))

        return min(eligible, key=abc_key)

    if strat == "LIFO":
        # Place deeper/higher or reverse-bay for LIFO demonstration
        return min(
            eligible,
            key=lambda l: (-_bay_num(l), _level_num(l), str(l.get("location_code", ""))),
        )

    if strat == "JIT":
        # Prefer SG/PK staging slots near outbound first, then front bays
        zone_prio = {"SG": 0, "PK": 1, "SH": 2}
        return min(
            eligible,
            key=lambda l: (
                zone_prio.get(str(l.get("zone_code", "")).upper(), 5),
                _level_num(l),
                _bay_num(l),
                str(l.get("location_code", "")),
            ),
        )

    # FEFO / FIFO: prioritize accessible front bays and lower levels for near-expiry or earlier lots
    today = date.today()
    exp = _to_date(lot_info.get("exp_date"))
    is_near_exp = exp is not None and (exp - today).days <= 45

    if strat == "FEFO" and is_near_exp:
        return min(
            eligible,
            key=lambda l: (_level_num(l), _bay_num(l), str(l.get("location_code", ""))),
        )

    return min(
        eligible,
        key=lambda l: (_bay_num(l), _level_num(l), str(l.get("location_code", ""))),
    )


def allocate_outbound_lots(
    available_lots: list[dict[str, Any]],
    requested_qty: int,
    strategy: str = "FEFO",
    specific_lot_code: str | None = None,
    today: date | None = None,
) -> dict[str, Any]:
    """Allocate inventory lots for an outbound order according to FEFO, FIFO, LIFO, or SPECIFIC."""
    if requested_qty <= 0:
        raise ValueError("requested_qty must be > 0")

    strat = strategy.strip().upper()
    if strat not in {"FEFO", "FIFO", "LIFO", "SPECIFIC"}:
        raise ValueError(f"Unsupported outbound strategy '{strategy}'")

    ref_today = today if today is not None else date.today()

    candidates: list[dict[str, Any]] = []
    for lot in available_lots:
        qty = int(lot.get("qty_units", 0))
        if qty <= 0:
            continue
        if str(lot.get("status", "IN_STOCK")).upper() in {"DEPLETED", "QUARANTINE"}:
            continue
        exp = _to_date(lot.get("exp_date"))
        if exp is not None and exp < ref_today:
            # Exclude expired lots
            continue
        if strat == "SPECIFIC" and specific_lot_code is not None:
            if lot.get("lot_code") != specific_lot_code:
                continue
        candidates.append(lot)

    if strat == "FEFO":
        candidates.sort(
            key=lambda l: (
                _to_date(l.get("exp_date")) or date.max,
                _to_datetime(l.get("received_at")),
                str(l.get("lot_code", "")),
            )
        )
    elif strat == "FIFO":
        candidates.sort(
            key=lambda l: (
                _to_datetime(l.get("received_at")),
                _to_date(l.get("exp_date")) or date.max,
                str(l.get("lot_code", "")),
            )
        )
    elif strat == "LIFO":
        candidates.sort(
            key=lambda l: (
                _to_datetime(l.get("received_at")),
                str(l.get("lot_code", "")),
            ),
            reverse=True,
        )

    allocations: list[dict[str, Any]] = []
    remaining = requested_qty
    for lot in candidates:
        if remaining <= 0:
            break
        avail = int(lot["qty_units"])
        take = min(avail, remaining)
        allocations.append(
            {
                "lot_id": lot.get("id"),
                "lot_code": lot.get("lot_code"),
                "pallet_code": lot.get("pallet_code"),
                "location_code": lot.get("location_code"),
                "exp_date": str(lot.get("exp_date")) if lot.get("exp_date") is not None else None,
                "received_at": str(lot.get("received_at")) if lot.get("received_at") is not None else None,
                "allocated_qty": take,
                "unit_cost_vnd": float(lot.get("unit_cost_vnd", 0.0)),
            }
        )
        remaining -= take

    allocated_qty = requested_qty - remaining
    return {
        "strategy": strat,
        "requested_qty": requested_qty,
        "allocated_qty": allocated_qty,
        "shortage_qty": remaining,
        "is_complete": remaining == 0,
        "allocations": allocations,
    }


def check_fefo_compliance(
    scanned_lot: dict[str, Any],
    available_lots_same_sku: list[dict[str, Any]],
    today: date | None = None,
) -> dict[str, Any]:
    """Verify via Camera scan that the picked lot has the earliest non-expired expiry date."""
    ref_today = today if today is not None else date.today()
    scanned_exp = _to_date(scanned_lot.get("exp_date"))
    if scanned_exp is not None and scanned_exp < ref_today:
        return {
            "compliant": False,
            "earliest_lot": None,
            "message": f"CẢNH BÁO: Lô {scanned_lot.get('lot_code')} đã HẾT HẠN ({scanned_exp}).",
        }

    valid_others = [
        lot
        for lot in available_lots_same_sku
        if int(lot.get("qty_units", 0)) > 0
        and (_to_date(lot.get("exp_date")) is None or _to_date(lot.get("exp_date")) >= ref_today)
        and _to_date(lot.get("exp_date")) is not None
    ]
    if not valid_others or scanned_exp is None:
        return {
            "compliant": True,
            "earliest_lot": scanned_lot,
            "message": "Xác thực FEFO hợp lệ.",
        }

    earliest = min(valid_others, key=lambda l: _to_date(l.get("exp_date")) or date.max)
    earliest_exp = _to_date(earliest.get("exp_date"))
    if earliest_exp is not None and scanned_exp > earliest_exp:
        return {
            "compliant": False,
            "earliest_lot": {
                "lot_code": earliest.get("lot_code"),
                "location_code": earliest.get("location_code"),
                "exp_date": str(earliest_exp),
            },
            "message": (
                f"VI PHẠM FEFO: Lô quét {scanned_lot.get('lot_code')} (HSD {scanned_exp}) "
                f"có hạn xa hơn lô {earliest.get('lot_code')} tại {earliest.get('location_code')} (HSD {earliest_exp})."
            ),
        }

    return {
        "compliant": True,
        "earliest_lot": {
            "lot_code": earliest.get("lot_code"),
            "location_code": earliest.get("location_code"),
            "exp_date": str(earliest_exp),
        },
        "message": "Xác thực FEFO hợp lệ.",
    }
