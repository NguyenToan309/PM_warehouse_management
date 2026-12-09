import type { WarehouseLocation } from "../types/wms";

export type SceneColorMode = "STATUS" | "ABC" | "TEMP";

// Calibrated for ACESFilmicToneMapping + N8AO so saturated hues stay distinct & readable
export const STATUS_PALETTE: Record<string, string> = {
  "Đang dùng": "#1e78c8",
  Đầy: "#193b8c",
  "Cận hạn": "#f0a020",
  "Hết hạn": "#d64545",
  Khóa: "#64748b",
  Trống: "#cfd6dc",
};

export const ABC_PALETTE: Record<string, string> = {
  A: "#d64545",
  B: "#f0a020",
  C: "#2e9e5b",
};

export const TEMP_PALETTE = {
  CL: "#0ea5e9",
  ST: "#4f46e5",
} as const;

export function getCellHexColor(loc: WarehouseLocation | undefined, mode: SceneColorMode): string {
  if (!loc) return STATUS_PALETTE["Trống"];
  if (loc.is_locked) return STATUS_PALETTE["Khóa"];
  if (!loc.lot) return STATUS_PALETTE["Trống"];
  if (mode === "ABC") return ABC_PALETTE[loc.lot.abc_class] || STATUS_PALETTE["Đang dùng"];
  if (mode === "TEMP") return loc.zone_code === "CL" ? TEMP_PALETTE.CL : TEMP_PALETTE.ST;
  return STATUS_PALETTE[loc.status] || STATUS_PALETTE["Đang dùng"];
}
