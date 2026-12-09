import { describe, expect, it } from "vitest";
import type { WarehouseLocation } from "../../types/wms";
import { getCellHexColor } from "../colorModes";
import {
  CARGO_SIZE,
  CELL_BY_ID,
  CELL_LAYOUTS,
  CRANE_AISLES,
  ROW_SPECS,
  ZONE_RECTS,
  getLgvWaypointsForAisle,
} from "../layout";

describe("Vinamilk 3D Warehouse Layout (SPEC §3.1 - §3.2)", () => {
  it("generates exactly 240 unique cells with contiguous instanceIndex 0..239", () => {
    expect(CELL_LAYOUTS).toHaveLength(240);
    const ids = new Set(CELL_LAYOUTS.map((c) => c.cellId));
    expect(ids.size).toBe(240);
    expect(CELL_LAYOUTS.map((c) => c.instanceIndex)).toEqual(
      Array.from({ length: 240 }, (_, i) => i)
    );
  });

  it("matches exact §3.1 row X bounds within 1e-6", () => {
    const expected: Array<[string, number, number]> = [
      ["A01", 0.0, 1.1],
      ["A02", 2.7, 3.8],
      ["A03", 4.1, 5.2],
      ["A04", 6.8, 7.9],
      ["A05", 8.9, 10.0],
      ["A06", 11.6, 12.7],
      ["A07", 13.0, 14.1],
      ["A08", 15.7, 16.8],
    ];
    for (const [aisle, xStart, xEnd] of expected) {
      const row = ROW_SPECS.find((r) => r.aisle === aisle);
      expect(row).toBeDefined();
      expect(Math.abs(row!.xStart - xStart)).toBeLessThan(1e-6);
      expect(Math.abs(row!.xEnd - xEnd)).toBeLessThan(1e-6);
    }
  });

  it("has zero AABB overlap among all 240 pallet/cargo cells", () => {
    const halfX = CARGO_SIZE.x / 2;
    const halfY = CARGO_SIZE.y / 2;
    const halfZ = CARGO_SIZE.z / 2;
    for (let i = 0; i < CELL_LAYOUTS.length; i += 1) {
      const a = CELL_LAYOUTS[i];
      for (let j = i + 1; j < CELL_LAYOUTS.length; j += 1) {
        const b = CELL_LAYOUTS[j];
        const overlapX = Math.abs(a.x - b.x) < halfX * 2 - 1e-4;
        const overlapY = Math.abs(a.y - b.y) < halfY * 2 - 1e-4;
        const overlapZ = Math.abs(a.z - b.z) < halfZ * 2 - 1e-4;
        expect(overlapX && overlapY && overlapZ).toBe(false);
      }
    }
  });

  it("assigns every cell to strictly one crane aisle and valid LGV waypoints", () => {
    for (const cell of CELL_LAYOUTS) {
      const aisleInfo = CRANE_AISLES[cell.craneAisleIndex];
      expect(aisleInfo.pair).toContain(cell.aisle);
      expect(cell.craneX).toBe(aisleInfo.craneX);
      const pts = getLgvWaypointsForAisle(cell.craneAisleIndex);
      expect(pts[pts.length - 1][0]).toBe(cell.craneX);
    }
    expect(CELL_BY_ID.get("A04-B06-L5")?.zone).toBe("CL");
    expect(CELL_BY_ID.get("A05-B01-L1")?.zone).toBe("ST");
    expect(ZONE_RECTS.RC.x1).toBe(ZONE_RECTS.QC.x0);
  });

  it("returns deterministic hex colors for STATUS / ABC / TEMP modes", () => {
    const sample: WarehouseLocation = {
      id: 1,
      zone_code: "CL",
      zone_name: "Kho Mát",
      aisle: "A01",
      bay: "B01",
      level: "L1",
      bin: "01",
      short_code: "A01B01L1",
      location_code: "A01-B01-L1",
      max_capacity_units: 60,
      max_weight_kg: 1000,
      current_qty: 60,
      current_weight_kg: 600,
      is_locked: false,
      lock_reason: null,
      status: "Cận hạn",
      abc_zone: "A",
      pos_x: 0,
      pos_y: 0,
      pos_z: 0,
      lot: {
        id: 1,
        lot_code: "LOT-01",
        pallet_code: "PLT-01",
        rfid_epc: "EPC",
        product_id: 1,
        sku: "VNM-01",
        product_name: "Sữa tươi",
        abc_class: "A",
        qty_units: 60,
        units_per_pallet: 60,
        weight_kg: 600,
        mfg_date: "2026-12-01",
        exp_date: "2026-12-12",
        days_to_expiry: 3,
      },
    };
    expect(getCellHexColor(sample, "STATUS")).toBe("#f0a020");
    expect(getCellHexColor(sample, "ABC")).toBe("#d64545");
    expect(getCellHexColor(sample, "TEMP")).toBe("#0ea5e9");
  });
});
