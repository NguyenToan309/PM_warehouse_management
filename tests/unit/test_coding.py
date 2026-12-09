"""Unit tests for shared_core.coding."""

import re

import pytest

from shared_core.coding import (
    compute_gs1_check_digit,
    format_location_code,
    generate_ean13,
    generate_ean14,
    generate_pallet_code,
    generate_rfid_epc,
    generate_sku,
    parse_location_code,
    validate_ean13,
    validate_ean14,
)


def test_generate_sku() -> None:
    assert generate_sku("vnm", "st", "180", "co") == "VNM-ST-180-CO"
    with pytest.raises(ValueError):
        generate_sku("vnm", "", "180", "co")


def test_ean13_and_ean14_gs1_check_digits() -> None:
    # Known valid Vietnam GS1 EAN-13 (e.g. 893467300001 -> check digit)
    ean13 = generate_ean13(item_code=1, country_prefix="893", company_prefix="4673")
    assert len(ean13) == 13
    assert ean13.startswith("8934673")
    assert validate_ean13(ean13) is True
    # Flip last digit -> invalid
    bad_last = str((int(ean13[-1]) + 1) % 10)
    assert validate_ean13(ean13[:-1] + bad_last) is False

    # Known real EAN-13: 8935002301010 from Chapter 4 slide p.50? Let's verify GS1 check digit function directly
    assert compute_gs1_check_digit("400638133393") == "1"
    assert validate_ean13("4006381333931") is True

    ean14 = generate_ean14(ean13, indicator="1")
    assert len(ean14) == 14
    assert ean14.startswith("1")
    assert validate_ean14(ean14) is True


def test_pallet_and_rfid_epc_generation() -> None:
    plt = generate_pallet_code("plt", date_str="20261209", seq=7)
    assert plt == "PLT-20261209-0007"

    epc1 = generate_rfid_epc(serial=1)
    epc2 = generate_rfid_epc()
    epc3 = generate_rfid_epc()
    assert re.fullmatch(r"[0-9A-F]{24}", epc1)
    assert epc1 == "E28011606000020400000001"
    assert re.fullmatch(r"[0-9A-F]{24}", epc2)
    assert epc2 != epc3


def test_location_code_format_and_parse() -> None:
    code = format_location_code("cl", "a01", "b02", "l3", "p01")
    assert code == "CL-A01-B02-L3-P01"
    parsed = parse_location_code(code)
    assert parsed == {
        "zone": "CL",
        "aisle": "A01",
        "bay": "B02",
        "level": "L3",
        "bin": "P01",
        "short_code": "CL-A01-B02",
    }
    with pytest.raises(ValueError):
        parse_location_code("CL-A01-B02")
