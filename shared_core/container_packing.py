"""3D Container Packing engine with Center of Gravity (CoG) balance validation."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

# Inner dimensions in cm, max payload in kg
CONTAINER_SPECS: dict[str, dict[str, float | str]] = {
    "20FT_REEFER": {
        "name": "20ft Reefer (Container Lạnh)",
        "inner_l_cm": 544.0,
        "inner_w_cm": 229.0,
        "inner_h_cm": 227.0,
        "max_payload_kg": 27400.0,
    },
    "40FT_REEFER": {
        "name": "40ft Reefer (Container Lạnh)",
        "inner_l_cm": 1156.0,
        "inner_w_cm": 229.0,
        "inner_h_cm": 250.0,
        "max_payload_kg": 29500.0,
    },
    "20FT_DC": {
        "name": "20ft Dry Container",
        "inner_l_cm": 590.0,
        "inner_w_cm": 235.0,
        "inner_h_cm": 239.0,
        "max_payload_kg": 28200.0,
    },
    "40FT_DC": {
        "name": "40ft Dry Container",
        "inner_l_cm": 1203.0,
        "inner_w_cm": 235.0,
        "inner_h_cm": 239.0,
        "max_payload_kg": 28750.0,
    },
    "40FT_HC": {
        "name": "40ft High Cube",
        "inner_l_cm": 1203.0,
        "inner_w_cm": 235.0,
        "inner_h_cm": 269.0,
        "max_payload_kg": 28600.0,
    },
}


@dataclass(frozen=True)
class _Box:
    x: float
    y: float
    z: float
    dx: float
    dy: float
    dz: float
    stackable: bool


def _overlaps(a: _Box, b: _Box, eps: float = 1e-6) -> bool:
    return (
        a.x < b.x + b.dx - eps
        and a.x + a.dx > b.x + eps
        and a.y < b.y + b.dy - eps
        and a.y + a.dy > b.y + eps
        and a.z < b.z + b.dz - eps
        and a.z + a.dz > b.z + eps
    )


def _has_support(candidate: _Box, placed: list[_Box], eps: float = 1e-6) -> bool:
    """Verify either floor placement (z == 0) or sufficient support on stackable boxes below."""
    if candidate.z <= eps:
        return True
    supported_area = 0.0
    cand_area = candidate.dx * candidate.dy
    for p in placed:
        if abs((p.z + p.dz) - candidate.z) <= eps:
            if not p.stackable:
                continue
            ix = max(0.0, min(candidate.x + candidate.dx, p.x + p.dx) - max(candidate.x, p.x))
            iy = max(0.0, min(candidate.y + candidate.dy, p.y + p.dy) - max(candidate.y, p.y))
            supported_area += ix * iy
    return supported_area >= 0.75 * cand_area - eps


def pack_container_3d(
    container_type: str,
    items: list[dict[str, Any]],
) -> dict[str, Any]:
    """Pack pallets/cartons into a 3D container using deterministic extreme points.

    Coordinates:
      x: length [0 .. inner_l_cm] (front/nose=0 to door=inner_l_cm)
      y: width  [0 .. inner_w_cm] (left=0 to right=inner_w_cm)
      z: height [0 .. inner_h_cm] (floor=0 to ceiling=inner_h_cm)
    """
    ctype = container_type.strip().upper()
    if ctype not in CONTAINER_SPECS:
        raise ValueError(f"Unsupported container_type '{container_type}'")

    spec = CONTAINER_SPECS[ctype]
    cont_l = float(spec["inner_l_cm"])
    cont_w = float(spec["inner_w_cm"])
    cont_h = float(spec["inner_h_cm"])
    max_payload = float(spec["max_payload_kg"])

    # Expand quantity if an item specifies qty > 1
    expanded: list[dict[str, Any]] = []
    for idx, it in enumerate(items):
        qty = int(it.get("qty", 1))
        if qty < 1:
            raise ValueError("Item qty must be >= 1")
        l_cm = float(it["length_cm"])
        w_cm = float(it["width_cm"])
        h_cm = float(it["height_cm"])
        wt_kg = float(it["weight_kg"])
        if l_cm <= 0 or w_cm <= 0 or h_cm <= 0 or wt_kg <= 0:
            raise ValueError("Item dimensions and weight_kg must be > 0")
        for sub_idx in range(qty):
            copy_it = dict(it)
            copy_it["unit_seq"] = f"{idx + 1}-{sub_idx + 1}"
            copy_it["stackable"] = bool(it.get("stackable", True))
            expanded.append(copy_it)

    # Sort: heavy items first, then stackable items first, then larger footprint
    expanded.sort(
        key=lambda x: (
            -float(x["weight_kg"]),
            0 if x["stackable"] else 1,
            -(float(x["length_cm"]) * float(x["width_cm"])),
        )
    )

    placed_boxes: list[_Box] = []
    placements: list[dict[str, Any]] = []
    unplaced: list[dict[str, Any]] = []
    extreme_points: list[tuple[float, float, float]] = [(0.0, 0.0, 0.0)]

    current_weight = 0.0
    step_no = 0

    for item in expanded:
        wt = float(item["weight_kg"])
        if current_weight + wt > max_payload + 1e-6:
            unplaced.append({**item, "reason": "Vượt tải trọng tối đa của Container"})
            continue

        l_cm = float(item["length_cm"])
        w_cm = float(item["width_cm"])
        h_cm = float(item["height_cm"])
        orientations = [(l_cm, w_cm, h_cm)]
        if abs(l_cm - w_cm) > 1e-6:
            orientations.append((w_cm, l_cm, h_cm))

        # Sort extreme points: bottom-first (z), nose-to-door (x), left-to-right (y)
        sorted_pts = sorted(set(extreme_points), key=lambda pt: (pt[2], pt[0], pt[1]))

        chosen_box: _Box | None = None
        rotated = False

        for px, py, pz in sorted_pts:
            for orient_idx, (dx, dy, dz) in enumerate(orientations):
                if px + dx > cont_l + 1e-6 or py + dy > cont_w + 1e-6 or pz + dz > cont_h + 1e-6:
                    continue
                cand = _Box(px, py, pz, dx, dy, dz, item["stackable"])
                if any(_overlaps(cand, b) for b in placed_boxes):
                    continue
                if not _has_support(cand, placed_boxes):
                    continue
                chosen_box = cand
                rotated = orient_idx == 1
                break
            if chosen_box is not None:
                break

        if chosen_box is None:
            unplaced.append({**item, "reason": "Không còn không gian phù hợp trong Container"})
            continue

        placed_boxes.append(chosen_box)
        current_weight += wt
        step_no += 1

        extreme_points.append((round(chosen_box.x + chosen_box.dx, 3), chosen_box.y, chosen_box.z))
        extreme_points.append((chosen_box.x, round(chosen_box.y + chosen_box.dy, 3), chosen_box.z))
        if chosen_box.stackable:
            extreme_points.append((chosen_box.x, chosen_box.y, round(chosen_box.z + chosen_box.dz, 3)))

        placements.append(
            {
                "step": step_no,
                "sku": item.get("sku", ""),
                "name": item.get("name", ""),
                "lot_code": item.get("lot_code", ""),
                "pallet_code": item.get("pallet_code", ""),
                "x_cm": round(chosen_box.x, 2),
                "y_cm": round(chosen_box.y, 2),
                "z_cm": round(chosen_box.z, 2),
                "dx_cm": round(chosen_box.dx, 2),
                "dy_cm": round(chosen_box.dy, 2),
                "dz_cm": round(chosen_box.dz, 2),
                "weight_kg": round(wt, 2),
                "rotated": rotated,
                "stackable": chosen_box.stackable,
                "color": item.get("color", "#1d4ed8"),
            }
        )

    cont_vol = cont_l * cont_w * cont_h
    cargo_vol = sum(p["dx_cm"] * p["dy_cm"] * p["dz_cm"] for p in placements)
    vol_util_pct = (cargo_vol / cont_vol * 100.0) if cont_vol > 0 else 0.0
    weight_util_pct = (current_weight / max_payload * 100.0) if max_payload > 0 else 0.0

    if current_weight > 0:
        cog_x = sum((p["x_cm"] + p["dx_cm"] / 2.0) * p["weight_kg"] for p in placements) / current_weight
        cog_y = sum((p["y_cm"] + p["dy_cm"] / 2.0) * p["weight_kg"] for p in placements) / current_weight
        cog_z = sum((p["z_cm"] + p["dz_cm"] / 2.0) * p["weight_kg"] for p in placements) / current_weight
    else:
        cog_x, cog_y, cog_z = cont_l / 2.0, cont_w / 2.0, 0.0

    x_offset_pct = abs(cog_x - cont_l / 2.0) / cont_l * 100.0
    y_offset_pct = abs(cog_y - cont_w / 2.0) / cont_w * 100.0
    is_balanced = x_offset_pct <= 10.0 and y_offset_pct <= 5.0

    return {
        "container_type": ctype,
        "container_name": spec["name"],
        "inner_l_cm": cont_l,
        "inner_w_cm": cont_w,
        "inner_h_cm": cont_h,
        "max_payload_kg": max_payload,
        "placed_count": len(placements),
        "unplaced_count": len(unplaced),
        "total_cargo_weight_kg": round(current_weight, 2),
        "volume_utilization_pct": round(vol_util_pct, 2),
        "weight_utilization_pct": round(weight_util_pct, 2),
        "cog_x_cm": round(cog_x, 2),
        "cog_y_cm": round(cog_y, 2),
        "cog_z_cm": round(cog_z, 2),
        "cog_x_offset_pct": round(x_offset_pct, 2),
        "cog_y_offset_pct": round(y_offset_pct, 2),
        "is_balanced": is_balanced,
        "placements": placements,
        "unplaced": unplaced,
    }
