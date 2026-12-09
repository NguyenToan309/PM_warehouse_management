"""Vietnamese accounting warehouse documents (TT 200/2014 & TT 133/2016) and Excel export."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

_DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"]
_SCALES = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ"]


def _read_three_digits(num: int, full: bool) -> str:
    hundreds = num // 100
    tens = (num % 100) // 10
    units = num % 10
    parts: list[str] = []

    if hundreds > 0 or full:
        parts.append(f"{_DIGITS[hundreds]} trăm")
        if tens == 0 and units > 0:
            parts.append("lẻ")

    if tens > 1:
        parts.append(f"{_DIGITS[tens]} mươi")
        if units == 1:
            parts.append("mốt")
        elif units == 4:
            parts.append("tư")
        elif units == 5:
            parts.append("lăm")
        elif units > 0:
            parts.append(_DIGITS[units])
    elif tens == 1:
        parts.append("mười")
        if units == 5:
            parts.append("lăm")
        elif units > 0:
            parts.append(_DIGITS[units])
    elif units > 0 and (hundreds == 0 and not full):
        parts.append(_DIGITS[units])
    elif units > 0:
        parts.append(_DIGITS[units])

    return " ".join(parts)


def amount_to_vietnamese_words(amount: int | float) -> str:
    """Convert an integer VND amount into formal Vietnamese currency words."""
    n = round(float(amount))
    if n < 0:
        raise ValueError("amount must be >= 0")
    if n == 0:
        return "Không đồng"

    groups: list[int] = []
    temp = n
    while temp > 0:
        groups.append(temp % 1000)
        temp //= 1000

    parts: list[str] = []
    highest_idx = len(groups) - 1
    for i in range(highest_idx, -1, -1):
        grp = groups[i]
        if grp == 0:
            continue
        full = i < highest_idx
        text = _read_three_digits(grp, full)
        scale = _SCALES[i] if i < len(_SCALES) else ""
        parts.append(f"{text} {scale}".strip())

    sentence = " ".join(parts).strip()
    return sentence[0].upper() + sentence[1:] + " đồng chẵn"


def _style_header(ws: Any, row_idx: int, col_count: int) -> None:
    fill = PatternFill(start_color="0F4C81", end_color="0F4C81", fill_type="solid")
    font = Font(bold=True, color="FFFFFF")
    thin = Side(border_style="thin", color="CCCCCC")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    for col in range(1, col_count + 1):
        cell = ws.cell(row=row_idx, column=col)
        cell.fill = fill
        cell.font = font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border


def export_document_to_xlsx(
    doc_type: str,
    payload: dict[str, Any],
    output_path: str | Path,
) -> Path:
    """Export standard warehouse documents (01-VT, 02-VT, S08-DNN, AUDIT, LOAD_PLAN) to .xlsx."""
    dtype = doc_type.strip().upper()
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    wb = Workbook()
    ws = wb.active

    title_font = Font(bold=True, size=14, color="0F4C81")
    bold_font = Font(bold=True)
    thin = Side(border_style="thin", color="999999")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    if dtype == "01-VT":
        ws.title = "Phieu_Nhap_Kho_01VT"
        ws["A1"] = "Đơn vị: CÔNG TY CỔ PHẦN SỮA VIỆT NAM (VINAMILK)"
        ws["F1"] = "Mẫu số: 01 - VT (TT 200/2014/TT-BTC)"
        ws["A3"] = "PHIẾU NHẬP KHO"
        ws["A3"].font = title_font
        ws["A4"] = f"Số phiếu: {payload.get('doc_number', '')}"
        ws["D4"] = f"Ngày: {payload.get('created_at', '')}"
        ws["A5"] = f"Người giao: {payload.get('deliverer_name', '')} | Xe/Cont: {payload.get('vehicle_no', '')}"

        headers = ["STT", "Tên hàng hóa", "SKU", "ĐVT", "SL Chứng từ", "SL Thực nhập", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)"]
        ws.append([])
        ws.append(headers)
        header_row = ws.max_row
        _style_header(ws, header_row, len(headers))

        total_amount = 0.0
        for idx, item in enumerate(payload.get("items", []), start=1):
            line_total = float(item.get("actual_qty", 0)) * float(item.get("unit_price_vnd", 0))
            total_amount += line_total
            ws.append([
                idx,
                item.get("product_name", ""),
                item.get("sku", ""),
                item.get("unit", ""),
                item.get("doc_qty", 0),
                item.get("actual_qty", 0),
                item.get("unit_price_vnd", 0),
                round(line_total, 2),
            ])
            for col in range(1, len(headers) + 1):
                ws.cell(row=ws.max_row, column=col).border = border

        ws.append(["", "Cộng", "", "", "", "", "", round(total_amount, 2)])
        ws.cell(row=ws.max_row, column=2).font = bold_font
        ws.cell(row=ws.max_row, column=8).font = bold_font
        ws.append([f"Tổng số tiền viết bằng chữ: {amount_to_vietnamese_words(round(total_amount))}"])

    elif dtype == "02-VT":
        ws.title = "Phieu_Xuat_Kho_02VT"
        ws["A1"] = "Đơn vị: CÔNG TY CỔ PHẦN SỮA VIỆT NAM (VINAMILK)"
        ws["F1"] = "Mẫu số: 02 - VT (TT 200/2014/TT-BTC)"
        ws["A3"] = "PHIẾU XUẤT KHO"
        ws["A3"].font = title_font
        ws["A4"] = f"Số phiếu: {payload.get('doc_number', '')}"
        ws["D4"] = f"Khách hàng: {payload.get('customer_name', '')}"
        ws["A5"] = f"Lý do xuất: {payload.get('reason', '')} | Chiến lược: {payload.get('strategy', '')}"

        headers = ["STT", "Tên hàng hóa", "SKU", "Lô / Vị trí", "SL Yêu cầu", "SL Thực xuất", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)"]
        ws.append([])
        ws.append(headers)
        _style_header(ws, ws.max_row, len(headers))

        total_amount = 0.0
        for idx, item in enumerate(payload.get("items", []), start=1):
            line_total = float(item.get("line_total_vnd", float(item.get("actual_qty", 0)) * float(item.get("unit_price_vnd", 0))))
            total_amount += line_total
            ws.append([
                idx,
                item.get("product_name", ""),
                item.get("sku", ""),
                f"{item.get('lot_code', '')} ({item.get('location_code', '')})",
                item.get("requested_qty", 0),
                item.get("actual_qty", 0),
                item.get("unit_price_vnd", 0),
                round(line_total, 2),
            ])
            for col in range(1, len(headers) + 1):
                ws.cell(row=ws.max_row, column=col).border = border

        ws.append(["", "Cộng", "", "", "", "", "", round(total_amount, 2)])
        ws.append([f"Tổng số tiền viết bằng chữ: {amount_to_vietnamese_words(round(total_amount))}"])

    elif dtype == "S08-DNN":
        ws.title = "The_Kho_S08_DNN"
        ws["A1"] = "Đơn vị: CÔNG TY CỔ PHẦN SỮA VIỆT NAM (VINAMILK)"
        ws["F1"] = "Mẫu số: S08-DNN (TT 133/2016/TT-BTC)"
        ws["A3"] = f"THẺ KHO - {payload.get('sku', '')} ({payload.get('product_name', '')})"
        ws["A3"].font = title_font

        headers = ["STT", "Ngày tháng", "Số chứng từ", "Loại GD", "Diễn giải", "Nhập", "Xuất", "Tồn cuối"]
        ws.append([])
        ws.append(headers)
        _style_header(ws, ws.max_row, len(headers))

        for idx, row in enumerate(payload.get("rows", []), start=1):
            ws.append([
                idx,
                row.get("tx_date", ""),
                row.get("doc_number", ""),
                row.get("tx_type", ""),
                row.get("description", ""),
                row.get("qty_in", 0),
                row.get("qty_out", 0),
                row.get("balance_after", 0),
            ])
            for col in range(1, len(headers) + 1):
                ws.cell(row=ws.max_row, column=col).border = border

    elif dtype == "AUDIT":
        ws.title = "Bien_Ban_Kiem_Ke"
        ws["A1"] = f"BIÊN BẢN KIỂM KÊ HÀNG HÓA - {payload.get('audit_code', '')}"
        ws["A1"].font = title_font
        ws["A2"] = f"Phạm vi: {payload.get('scope_type', '')} | IRA: {payload.get('ira_percent', 0)}%"

        headers = ["STT", "Vị trí", "SKU", "Lô", "Tồn sổ sách", "Thực tế", "Chênh lệch", "Phân loại", "Giá trị lệch (VNĐ)"]
        ws.append([])
        ws.append(headers)
        _style_header(ws, ws.max_row, len(headers))

        for idx, item in enumerate(payload.get("items", []), start=1):
            ws.append([
                idx,
                item.get("location_code", ""),
                item.get("sku", ""),
                item.get("lot_code", ""),
                item.get("book_qty", 0),
                item.get("actual_qty", 0),
                item.get("variance_qty", 0),
                item.get("variance_type", ""),
                item.get("variance_value_vnd", 0),
            ])
            for col in range(1, len(headers) + 1):
                ws.cell(row=ws.max_row, column=col).border = border

    elif dtype == "LOAD_PLAN":
        ws.title = "Container_Load_Plan"
        ws["A1"] = f"SƠ ĐỒ ĐÓNG CONTAINER - {payload.get('plan_code', '')}"
        ws["A1"].font = title_font
        ws["A2"] = (
            f"Loại Cont: {payload.get('container_type', '')} | "
            f"Lấp đầy: {payload.get('volume_utilization_pct', 0)}% | "
            f"Trọng lượng: {payload.get('total_cargo_weight_kg', 0)} kg | "
            f"Cân bằng: {'Đạt' if payload.get('is_balanced') else 'Lệch tâm'}"
        )

        headers = ["Bước", "SKU", "Tên hàng", "Pallet", "X (cm)", "Y (cm)", "Z (cm)", "Dài×Rộng×Cao (cm)", "Trọng lượng (kg)"]
        ws.append([])
        ws.append(headers)
        _style_header(ws, ws.max_row, len(headers))

        for p in payload.get("placements", []):
            ws.append([
                p.get("step", 0),
                p.get("sku", ""),
                p.get("name", ""),
                p.get("pallet_code", ""),
                p.get("x_cm", 0),
                p.get("y_cm", 0),
                p.get("z_cm", 0),
                f"{p.get('dx_cm')}×{p.get('dy_cm')}×{p.get('dz_cm')}",
                p.get("weight_kg", 0),
            ])
            for col in range(1, len(headers) + 1):
                ws.cell(row=ws.max_row, column=col).border = border
    else:
        raise ValueError(f"Unsupported document type '{doc_type}'")

    for col in ws.columns:
        max_len = max((len(str(c.value or "")) for c in col), default=10)
        ws.column_dimensions[col[0].column_letter].width = min(max(max_len + 3, 12), 42)

    wb.save(out)
    return out
