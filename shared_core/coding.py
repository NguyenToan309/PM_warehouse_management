"""SKU, GS1 Barcode (EAN-13 / EAN-14), Pallet Code, RFID EPC-96, and Location Code utilities."""

from __future__ import annotations

import re
import uuid
from datetime import date


def generate_sku(
    brand_code: str,
    category_code: str,
    spec_code: str,
    variant_code: str,
) -> str:
    """Build a structured uppercase SKU such as VNM-ST-180-CO."""
    parts = [brand_code, category_code, spec_code, variant_code]
    cleaned: list[str] = []
    for p in parts:
        token = re.sub(r"[^A-Za-z0-9]", "", p.strip().upper())
        if not token:
            raise ValueError("All SKU components must be non-empty alphanumeric strings")
        cleaned.append(token)
    return "-".join(cleaned)


def compute_gs1_check_digit(digits: str) -> str:
    """Compute GS1 Modulo-10 check digit for 12-digit (EAN-13) or 13-digit (EAN-14) bodies."""
    if not digits.isdigit() or len(digits) not in (7, 11, 12, 13):
        raise ValueError(f"Expected 7, 11, 12, or 13 numeric digits, got '{digits}'")
    # GS1 standard: alternating weights 3 and 1 starting from rightmost body digit
    total = 0
    for idx, ch in enumerate(reversed(digits)):
        weight = 3 if idx % 2 == 0 else 1
        total += int(ch) * weight
    check = (10 - (total % 10)) % 10
    return str(check)


def generate_ean13(
    item_code: int | str,
    country_prefix: str = "893",
    company_prefix: str = "4673",
) -> str:
    """Generate a valid 13-digit EAN-13 barcode (default Vietnam prefix 893)."""
    if not country_prefix.isdigit() or len(country_prefix) != 3:
        raise ValueError("country_prefix must be 3 digits")
    if not company_prefix.isdigit() or not (3 <= len(company_prefix) <= 6):
        raise ValueError("company_prefix must be 3 to 6 digits")

    item_digits_len = 12 - len(country_prefix) - len(company_prefix)
    item_str = str(item_code).strip()
    if not item_str.isdigit():
        raise ValueError("item_code must be numeric")
    if len(item_str) > item_digits_len:
        raise ValueError(f"item_code exceeds {item_digits_len} digits")

    body12 = f"{country_prefix}{company_prefix}{item_str.zfill(item_digits_len)}"
    return body12 + compute_gs1_check_digit(body12)


def validate_ean13(code: str) -> bool:
    """Validate a 13-digit EAN-13 string using its GS1 check digit."""
    if not isinstance(code, str) or len(code) != 13 or not code.isdigit():
        return False
    return compute_gs1_check_digit(code[:12]) == code[12]


def generate_ean14(ean13: str, indicator: str = "1") -> str:
    """Generate a 14-digit EAN-14/ITF-14 outer-carton barcode from an EAN-13."""
    if not validate_ean13(ean13):
        raise ValueError(f"Invalid EAN-13 input: '{ean13}'")
    if not indicator.isdigit() or len(indicator) != 1 or indicator == "9":
        # Indicator 0..8 are standard packaging indicators; 9 is variable measure
        if not (indicator.isdigit() and len(indicator) == 1):
            raise ValueError("indicator must be a single digit 0-9")
    body13 = indicator + ean13[:12]
    return body13 + compute_gs1_check_digit(body13)


def validate_ean14(code: str) -> bool:
    """Validate a 14-digit EAN-14 string using its GS1 check digit."""
    if not isinstance(code, str) or len(code) != 14 or not code.isdigit():
        return False
    return compute_gs1_check_digit(code[:13]) == code[13]


def generate_pallet_code(
    prefix: str = "PLT",
    date_str: str | None = None,
    seq: int = 1,
) -> str:
    """Generate a Code-128 compatible pallet license-plate code (LPN)."""
    if seq < 1:
        raise ValueError("seq must be >= 1")
    clean_prefix = re.sub(r"[^A-Za-z0-9]", "", prefix.upper()) or "PLT"
    d_str = date_str if date_str is not None else date.today().strftime("%Y%m%d")
    if not re.fullmatch(r"\d{8}", d_str):
        raise ValueError("date_str must be YYYYMMDD")
    return f"{clean_prefix}-{d_str}-{seq:04d}"


def generate_rfid_epc(
    header: str = "E2801160",
    company_hex: str = "60000204",
    serial: int | None = None,
) -> str:
    """Generate a 24-character uppercase hex EPC-96 RFID tag identifier."""
    clean_header = header.strip().upper()
    clean_company = company_hex.strip().upper()
    if not re.fullmatch(r"[0-9A-F]{8}", clean_header):
        raise ValueError("header must be 8 hex chars")
    if not re.fullmatch(r"[0-9A-F]{8}", clean_company):
        raise ValueError("company_hex must be 8 hex chars")

    if serial is None:
        serial_hex = uuid.uuid4().hex[:8].upper()
    else:
        if serial < 0 or serial > 0xFFFFFFFF:
            raise ValueError("serial must fit in 32-bit unsigned int")
        serial_hex = f"{serial:08X}"

    return f"{clean_header}{clean_company}{serial_hex}"


def format_location_code(
    zone: str,
    aisle: str,
    bay: str,
    level: str,
    bin_code: str = "P01",
) -> str:
    """Format a 5-level warehouse location code: Zone-Aisle-Bay-Level-Bin."""
    parts = [p.strip().upper() for p in (zone, aisle, bay, level, bin_code)]
    if any(not p for p in parts):
        raise ValueError("All location code parts must be non-empty")
    return "-".join(parts)


def parse_location_code(code: str) -> dict[str, str]:
    """Parse a 5-level location code into its structured components."""
    parts = code.strip().upper().split("-")
    if len(parts) != 5 or any(not p for p in parts):
        raise ValueError(
            f"Location code must have 5 hyphen-separated parts (Zone-Aisle-Bay-Level-Bin), got '{code}'"
        )
    return {
        "zone": parts[0],
        "aisle": parts[1],
        "bay": parts[2],
        "level": parts[3],
        "bin": parts[4],
        "short_code": f"{parts[0]}-{parts[1]}-{parts[2]}",
    }
