"""4-step warehouse capacity and load safety calculator."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class CapacityInput:
    """Inputs for the 4-step warehouse pallet capacity calculation."""

    usable_length_m: float
    usable_width_m: float
    usable_height_m: float
    aisle_width_m: float
    rack_depth_m: float
    pallet_length_m: float
    pallet_width_m: float
    pallet_height_m: float
    safety_clearance_m: float = 0.3
    max_pallet_weight_kg: float = 1000.0
    deducted_area_m2: float = 0.0
    rack_length_m: float | None = None
    total_aisle_width_m: float | None = None


@dataclass(frozen=True)
class CapacityResult:
    """Outputs of the 4-step warehouse capacity calculation."""

    calc_aisles: int
    calc_bays_per_aisle: int
    calc_levels: int
    calc_total_pallets: int
    calc_total_weight_kg: float
    calc_total_weight_tons: float
    effective_area_m2: float
    volume_m3: float


def _validate_positive(name: str, value: float) -> None:
    if value <= 0:
        raise ValueError(f"{name} must be > 0, got {value}")


def calculate_warehouse_capacity(inp: CapacityInput) -> CapacityResult:
    """Calculate rack rows, pallet positions, levels, total pallets, and max weight.

    Implements the 4-step calculation from the course reference slides:
    1. Number of rack rows across warehouse width
    2. Pallet positions per row per level along rack length
    3. Number of rack levels across usable height
    4. Total pallet capacity and total design weight
    """
    _validate_positive("usable_length_m", inp.usable_length_m)
    _validate_positive("usable_width_m", inp.usable_width_m)
    _validate_positive("usable_height_m", inp.usable_height_m)
    _validate_positive("aisle_width_m", inp.aisle_width_m)
    _validate_positive("rack_depth_m", inp.rack_depth_m)
    _validate_positive("pallet_length_m", inp.pallet_length_m)
    _validate_positive("pallet_width_m", inp.pallet_width_m)
    _validate_positive("pallet_height_m", inp.pallet_height_m)
    _validate_positive("max_pallet_weight_kg", inp.max_pallet_weight_kg)
    if inp.safety_clearance_m < 0:
        raise ValueError("safety_clearance_m must be >= 0")
    if inp.deducted_area_m2 < 0:
        raise ValueError("deducted_area_m2 must be >= 0")

    rack_len = inp.rack_length_m if inp.rack_length_m is not None else inp.usable_length_m
    _validate_positive("rack_length_m", rack_len)

    # Step 1: Rack rows across width
    if inp.total_aisle_width_m is not None:
        if inp.total_aisle_width_m < 0 or inp.total_aisle_width_m >= inp.usable_width_m:
            raise ValueError("total_aisle_width_m must be in [0, usable_width_m)")
        net_rack_width = inp.usable_width_m - inp.total_aisle_width_m
        calc_aisles = math.floor(net_rack_width / inp.rack_depth_m + 1e-9)
    else:
        pitch = inp.rack_depth_m + inp.aisle_width_m
        calc_aisles = math.floor(inp.usable_width_m / pitch + 1e-9)

    if calc_aisles < 1:
        raise ValueError("Warehouse width is too narrow to fit even 1 rack row")

    # Step 2: Pallet positions per rack row per level
    calc_bays_per_aisle = math.floor(rack_len / inp.pallet_width_m + 1e-9)
    if calc_bays_per_aisle < 1:
        raise ValueError("Rack length is too short to fit even 1 pallet")

    # Step 3: Number of levels across usable height
    level_pitch = inp.pallet_height_m + inp.safety_clearance_m
    calc_levels = math.floor(inp.usable_height_m / level_pitch + 1e-9)
    if calc_levels < 1:
        raise ValueError("Usable height is too low to fit even 1 pallet level")

    # Step 4: Total pallet capacity & weight
    calc_total_pallets = calc_aisles * calc_bays_per_aisle * calc_levels
    calc_total_weight_kg = float(calc_total_pallets * inp.max_pallet_weight_kg)
    calc_total_weight_tons = calc_total_weight_kg / 1000.0

    gross_area = inp.usable_length_m * inp.usable_width_m
    if inp.deducted_area_m2 >= gross_area:
        raise ValueError("deducted_area_m2 cannot exceed or equal gross area")
    effective_area_m2 = gross_area - inp.deducted_area_m2
    volume_m3 = effective_area_m2 * inp.usable_height_m

    return CapacityResult(
        calc_aisles=calc_aisles,
        calc_bays_per_aisle=calc_bays_per_aisle,
        calc_levels=calc_levels,
        calc_total_pallets=calc_total_pallets,
        calc_total_weight_kg=round(calc_total_weight_kg, 2),
        calc_total_weight_tons=round(calc_total_weight_tons, 3),
        effective_area_m2=round(effective_area_m2, 2),
        volume_m3=round(volume_m3, 2),
    )


def check_load_safety(
    pallet_weight_kg: float,
    max_pallet_weight_kg: float,
    level_current_weight_kg: float,
    max_level_weight_kg: float,
) -> dict[str, Any]:
    """Check whether a pallet and its rack level stay within safe load limits."""
    if pallet_weight_kg < 0 or level_current_weight_kg < 0:
        raise ValueError("Weights must be >= 0")
    _validate_positive("max_pallet_weight_kg", max_pallet_weight_kg)
    _validate_positive("max_level_weight_kg", max_level_weight_kg)

    pallet_ok = pallet_weight_kg <= max_pallet_weight_kg
    projected_level_weight = level_current_weight_kg + pallet_weight_kg
    level_ok = projected_level_weight <= max_level_weight_kg

    warnings: list[str] = []
    if not pallet_ok:
        warnings.append(
            f"Trọng lượng pallet ({pallet_weight_kg:.1f} kg) vượt giới hạn cho phép ({max_pallet_weight_kg:.1f} kg)."
        )
    if not level_ok:
        warnings.append(
            f"Tổng tải trọng tầng ({projected_level_weight:.1f} kg) vượt giới hạn beam ({max_level_weight_kg:.1f} kg)."
        )

    return {
        "is_safe": pallet_ok and level_ok,
        "pallet_ok": pallet_ok,
        "level_ok": level_ok,
        "projected_level_weight_kg": round(projected_level_weight, 2),
        "warnings": warnings,
    }
