import type { WarehouseLocation } from "../types/wms";

/**
 * Pure meter-scale coordinate & layout constants for Vinamilk AS/RS Digital Twin (SPEC §3.1 - §3.2).
 * Origin (0, 0, 0) = front-left corner of Aisle A01 on the epoxy floor.
 * Axes: X = across aisles (A01 -> A08), Z = along racks (B01 -> B06), Y = up.
 */

export const PALLET_SIZE = { x: 1.0, y: 0.15, z: 1.2 } as const;
export const CARGO_SIZE = { x: 0.95, y: 1.2, z: 1.1 } as const;
export const BAY_WIDTH_Z = 1.4;
export const ROW_DEPTH_X = 1.1;
export const LEVEL_BASE_Y = 0.25;
export const LEVEL_STEP_Y = 1.75;
export const RACK_HEIGHT_Y = 9.2;
export const UPRIGHT_SECTION = { x: 0.08, z: 0.1 } as const;
export const BEAM_SECTION = { x: 0.12, y: 0.05 } as const;
export const CRANE_AISLE_WIDTH = 1.6;
export const FLUE_GAP = 0.3;
export const COLD_WALL_THICKNESS = 0.15;
export const COLD_WALL_GAP = 1.0;
export const COLD_WALL_X = 8.4; // midpoint of 7.90..8.90
export const RACK_LENGTH_Z = 6 * BAY_WIDTH_Z; // 8.40m
export const CRANE_RAIL_Y_TOP = 9.4;
export const RGV_RAIL_Z = 11.5;

export interface RowSpec {
  aisle: "A01" | "A02" | "A03" | "A04" | "A05" | "A06" | "A07" | "A08";
  rowIndex: number;
  zone: "CL" | "ST";
  xStart: number;
  xEnd: number;
  xCenter: number;
  craneAisleIndex: 0 | 1 | 2 | 3;
  craneX: number;
  sideFromCrane: -1 | 1;
}

export const ROW_SPECS: RowSpec[] = [
  { aisle: "A01", rowIndex: 0, zone: "CL", xStart: 0.0, xEnd: 1.1, xCenter: 0.55, craneAisleIndex: 0, craneX: 1.9, sideFromCrane: -1 },
  { aisle: "A02", rowIndex: 1, zone: "CL", xStart: 2.7, xEnd: 3.8, xCenter: 3.25, craneAisleIndex: 0, craneX: 1.9, sideFromCrane: 1 },
  { aisle: "A03", rowIndex: 2, zone: "CL", xStart: 4.1, xEnd: 5.2, xCenter: 4.65, craneAisleIndex: 1, craneX: 6.0, sideFromCrane: -1 },
  { aisle: "A04", rowIndex: 3, zone: "CL", xStart: 6.8, xEnd: 7.9, xCenter: 7.35, craneAisleIndex: 1, craneX: 6.0, sideFromCrane: 1 },
  { aisle: "A05", rowIndex: 4, zone: "ST", xStart: 8.9, xEnd: 10.0, xCenter: 9.45, craneAisleIndex: 2, craneX: 10.8, sideFromCrane: -1 },
  { aisle: "A06", rowIndex: 5, zone: "ST", xStart: 11.6, xEnd: 12.7, xCenter: 12.15, craneAisleIndex: 2, craneX: 10.8, sideFromCrane: 1 },
  { aisle: "A07", rowIndex: 6, zone: "ST", xStart: 13.0, xEnd: 14.1, xCenter: 13.55, craneAisleIndex: 3, craneX: 14.9, sideFromCrane: -1 },
  { aisle: "A08", rowIndex: 7, zone: "ST", xStart: 15.7, xEnd: 16.8, xCenter: 16.25, craneAisleIndex: 3, craneX: 14.9, sideFromCrane: 1 },
];

export const CRANE_AISLES: Array<{
  aisleIndex: 0 | 1 | 2 | 3;
  craneX: number;
  pair: [string, string];
  zone: "CL" | "ST";
}> = [
  { aisleIndex: 0, craneX: 1.9, pair: ["A01", "A02"], zone: "CL" },
  { aisleIndex: 1, craneX: 6.0, pair: ["A03", "A04"], zone: "CL" },
  { aisleIndex: 2, craneX: 10.8, pair: ["A05", "A06"], zone: "ST" },
  { aisleIndex: 3, craneX: 14.9, pair: ["A07", "A08"], zone: "ST" },
];

export const BAY_CODES = ["B01", "B02", "B03", "B04", "B05", "B06"] as const;
export const LEVEL_CODES = ["L1", "L2", "L3", "L4", "L5"] as const;

export interface CellLayout {
  instanceIndex: number;
  cellId: string;
  aisle: RowSpec["aisle"];
  bay: (typeof BAY_CODES)[number];
  level: (typeof LEVEL_CODES)[number];
  rowIndex: number;
  colIndex: number;
  levelIndex: number;
  zone: "CL" | "ST";
  x: number;
  y: number;
  z: number;
  craneAisleIndex: 0 | 1 | 2 | 3;
  craneX: number;
  sideFromCrane: -1 | 1;
}

export const CELL_LAYOUTS: CellLayout[] = (() => {
  const list: CellLayout[] = [];
  let idx = 0;
  for (const row of ROW_SPECS) {
    for (let colIndex = 0; colIndex < BAY_CODES.length; colIndex += 1) {
      const bay = BAY_CODES[colIndex];
      const z = (colIndex + 0.5) * BAY_WIDTH_Z;
      for (let levelIndex = 0; levelIndex < LEVEL_CODES.length; levelIndex += 1) {
        const level = LEVEL_CODES[levelIndex];
        const y = LEVEL_BASE_Y + levelIndex * LEVEL_STEP_Y + 0.05;
        list.push({
          instanceIndex: idx,
          cellId: `${row.aisle}-${bay}-${level}`,
          aisle: row.aisle,
          bay,
          level,
          rowIndex: row.rowIndex,
          colIndex,
          levelIndex,
          zone: row.zone,
          x: Number(row.xCenter.toFixed(4)),
          y: Number(y.toFixed(4)),
          z: Number(z.toFixed(4)),
          craneAisleIndex: row.craneAisleIndex,
          craneX: row.craneX,
          sideFromCrane: row.sideFromCrane,
        });
        idx += 1;
      }
    }
  }
  return list;
})();

export const CELL_BY_ID = new Map<string, CellLayout>(CELL_LAYOUTS.map((c) => [c.cellId, c]));
export const CELL_BY_INDEX = new Map<number, CellLayout>(
  CELL_LAYOUTS.map((c) => [c.instanceIndex, c])
);

/** Map an API WarehouseLocation to its exact metric CellLayout. */
export function resolveCellLayout(loc: WarehouseLocation): CellLayout | undefined {
  const normalized = `${loc.aisle}-${loc.bay}-${loc.level}`;
  return CELL_BY_ID.get(normalized) || CELL_BY_ID.get(loc.location_code);
}

export interface ZoneRect {
  code: string;
  title: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cx: number;
  cz: number;
  w: number;
  d: number;
  accent: string;
  floorColor: string;
}

function makeRect(
  code: string,
  title: string,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  accent: string,
  floorColor: string
): ZoneRect {
  return {
    code,
    title,
    x0,
    x1,
    z0,
    z1,
    cx: (x0 + x1) / 2,
    cz: (z0 + z1) / 2,
    w: x1 - x0,
    d: z1 - z0,
    accent,
    floorColor,
  };
}

export const ZONE_RECTS = {
  RC: makeRect("RC", "CỬA NHẬP & RFID", -24, -12, -14, -4, "#0284c7", "#dbeafe"),
  QC: makeRect("QC", "KIỂM ĐỊNH & CO MÀNG", -12, -2, -14, -4, "#7c3aed", "#ede9fe"),
  OF: makeRect("OF", "PHÒNG WMS & PCCC", -12, -4, -3, 3, "#1e3a8a", "#e2e8f0"),
  PD_IN: makeRect("P&D IN", "TRẠM P&D NHẬP", 0, 16.8, -2.5, -0.3, "#0369a1", "#e0f2fe"),
  ASRS_CL: makeRect("CL", "KHO MÁT 2–6°C", -0.6, 8.35, -2.5, 10.9, "#0284c7", "#8fa5b0"),
  ASRS_ST: makeRect("ST", "KHO THƯỜNG 18–25°C", 8.45, 17.4, -2.5, 10.9, "#0F4C81", "#9aa3a6"),
  RGV: makeRect("RGV", "RAY ĐIỆN RGV", -1, 18, 10.8, 12.2, "#eab308", "#cbd5e1"),
  PK: makeRect("PK", "SOẠN HÀNG", 0, 6, 13, 19, "#0f766e", "#ccfbf1"),
  PA: makeRect("PA", "ĐÓNG GÓI", 6, 12, 13, 19, "#4338ca", "#e0e7ff"),
  SG: makeRect("SG", "TẬP KẾT JIT", 12, 18, 13, 19, "#d97706", "#fef3c7"),
  SH: makeRect("SH", "XUẤT CONT LẠNH", 0, 18, 19, 30, "#15803d", "#dcfce7"),
} as const;

export function getLgvWaypointsForAisle(aisleIndex: 0 | 1 | 2 | 3): Array<[number, number, number]> {
  const craneX = CRANE_AISLES[aisleIndex].craneX;
  return [
    [-4.5, 0, -9.0],
    [-4.5, 0, -4.6],
    [craneX, 0, -4.6],
    [craneX, 0, -1.5],
  ];
}

export interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: "overview", label: "Toàn cảnh 3/4", position: [-22, 20, -22], target: [4, 3.0, 5] },
  { id: "inbound", label: "1. Nhập & RFID (RC/QC)", position: [-22, 9.5, -16], target: [-10, 1.5, -8] },
  { id: "cold", label: "2. Kho Mát CL (2–6°C)", position: [-10, 12, -10], target: [4.2, 3.8, 4.2] },
  { id: "ambient", label: "3. Kho Thường ST", position: [28, 13, -8], target: [12.8, 3.8, 4.2] },
  { id: "rgv", label: "4. Ray RGV & Soạn hàng", position: [-10, 10, 22], target: [9, 2.0, 14] },
  { id: "shipping", label: "5. Xuất Cont Lạnh (SH)", position: [24, 9.5, 32], target: [9, 2.2, 23] },
  { id: "top", label: "Nhìn từ trên", position: [2, 46, 6], target: [2, 0, 5] },
];
