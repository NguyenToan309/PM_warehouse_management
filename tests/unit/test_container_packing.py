"""Unit tests for shared_core.container_packing."""

from shared_core.container_packing import pack_container_3d


def _boxes_overlap(a: dict, b: dict, eps: float = 1e-5) -> bool:
    return (
        a["x_cm"] < b["x_cm"] + b["dx_cm"] - eps
        and a["x_cm"] + a["dx_cm"] > b["x_cm"] + eps
        and a["y_cm"] < b["y_cm"] + b["dy_cm"] - eps
        and a["y_cm"] + a["dy_cm"] > b["y_cm"] + eps
        and a["z_cm"] < b["z_cm"] + b["dz_cm"] - eps
        and a["z_cm"] + a["dz_cm"] > b["z_cm"] + eps
    )


def test_pack_20ft_reefer_no_overlap_and_bounds() -> None:
    items = [
        {
            "sku": "VNM-SC-100-CD",
            "name": "Sữa chua Vinamilk 100g",
            "lot_code": "LOT-01",
            "pallet_code": "PLT-01",
            "length_cm": 120.0,
            "width_cm": 100.0,
            "height_cm": 110.0,
            "weight_kg": 750.0,
            "qty": 10,
            "stackable": True,
        }
    ]
    res = pack_container_3d("20FT_REEFER", items)
    assert res["placed_count"] == 10
    assert res["unplaced_count"] == 0
    assert res["total_cargo_weight_kg"] == 7500.0
    assert res["total_cargo_weight_kg"] <= res["max_payload_kg"]
    assert 0.0 < res["volume_utilization_pct"] <= 100.0

    placements = res["placements"]
    for p in placements:
        assert p["x_cm"] >= 0 and p["x_cm"] + p["dx_cm"] <= res["inner_l_cm"] + 1e-5
        assert p["y_cm"] >= 0 and p["y_cm"] + p["dy_cm"] <= res["inner_w_cm"] + 1e-5
        assert p["z_cm"] >= 0 and p["z_cm"] + p["dz_cm"] <= res["inner_h_cm"] + 1e-5

    for i in range(len(placements)):
        for j in range(i + 1, len(placements)):
            assert not _boxes_overlap(placements[i], placements[j])


def test_pack_container_handles_overload_into_unplaced() -> None:
    items = [
        {
            "sku": "VNM-ST-180-CO",
            "name": "Sữa tươi 180ml",
            "length_cm": 120.0,
            "width_cm": 100.0,
            "height_cm": 100.0,
            "weight_kg": 15000.0,
            "qty": 2,
            "stackable": False,
        }
    ]
    res = pack_container_3d("20FT_REEFER", items)
    assert res["placed_count"] == 1
    assert res["unplaced_count"] == 1
    assert res["total_cargo_weight_kg"] == 15000.0
