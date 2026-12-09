"""Unit tests for shared_core.documents."""

from pathlib import Path

from openpyxl import load_workbook

from shared_core.documents import amount_to_vietnamese_words, export_document_to_xlsx


def test_amount_to_vietnamese_words() -> None:
    assert amount_to_vietnamese_words(0) == "Không đồng"
    assert amount_to_vietnamese_words(1250000) == "Một triệu hai trăm năm mươi nghìn đồng chẵn"
    assert amount_to_vietnamese_words(105000) == "Một trăm lẻ năm nghìn đồng chẵn"


def test_export_documents_to_xlsx(tmp_path: Path) -> None:
    out_01 = export_document_to_xlsx(
        "01-VT",
        {
            "doc_number": "PNK-20261209-001",
            "created_at": "2026-12-09",
            "deliverer_name": "Nguyễn Văn A",
            "vehicle_no": "51C-123.45",
            "items": [
                {
                    "product_name": "Sữa tươi Vinamilk 180ml",
                    "sku": "VNM-ST-180-CO",
                    "unit": "Thùng",
                    "doc_qty": 100,
                    "actual_qty": 100,
                    "unit_price_vnd": 320000,
                }
            ],
        },
        tmp_path / "pnk.xlsx",
    )
    assert out_01.exists()
    wb = load_workbook(out_01)
    assert wb.active.title == "Phieu_Nhap_Kho_01VT"

    out_lp = export_document_to_xlsx(
        "LOAD_PLAN",
        {
            "plan_code": "CONT-001",
            "container_type": "20FT_REEFER",
            "volume_utilization_pct": 65.5,
            "total_cargo_weight_kg": 7500,
            "is_balanced": True,
            "placements": [
                {
                    "step": 1,
                    "sku": "VNM-SC-100-CD",
                    "name": "Sữa chua",
                    "pallet_code": "PLT-001",
                    "x_cm": 0,
                    "y_cm": 0,
                    "z_cm": 0,
                    "dx_cm": 120,
                    "dy_cm": 100,
                    "dz_cm": 110,
                    "weight_kg": 750,
                }
            ],
        },
        tmp_path / "load_plan.xlsx",
    )
    assert out_lp.exists()
