import {
  BAY_CODES,
  BAY_WIDTH_Z,
  CRANE_AISLES,
  LEVEL_BASE_Y,
  LEVEL_CODES,
  LEVEL_STEP_Y,
  ROW_DEPTH_X,
  ROW_SPECS,
  ZONE_RECTS,
} from "./layout";

export type LabelKind = "ZONE" | "AISLE" | "BAY" | "LEVEL";
export type LabelPlane = "floor" | "mezzanine" | "aisle-front" | "level-front";

export interface SceneLabelItem {
  id: string;
  kind: LabelKind;
  plane: LabelPlane;
  text: string;
  position: [number, number, number];
  rotation: [number, number, number];
  fontSize: number;
  maxWidth: number;
  color: string;
  levelCode?: string;
}

export interface LabelBBox2D {
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
}

/**
 * Compute 2D bounding box on the label's coplanar surface (SPEC §3.3).
 * Horizontal planes ("floor", "mezzanine") map (X, Z) -> (u, v).
 * Vertical front planes ("aisle-front", "level-front") map (X, Y) -> (u, v).
 */
export function getLabelBBox2D(item: SceneLabelItem): LabelBBox2D {
  const estWidth = Math.min(item.maxWidth, item.text.length * item.fontSize * 0.56);
  const estHeight = item.fontSize;
  const uCenter = item.position[0];
  const vCenter =
    item.plane === "floor" || item.plane === "mezzanine" ? item.position[2] : item.position[1];

  return {
    uMin: uCenter - estWidth / 2,
    uMax: uCenter + estWidth / 2,
    vMin: vCenter - estHeight / 2,
    vMax: vCenter + estHeight / 2,
  };
}

export function findCoplanarOverlaps(
  items: SceneLabelItem[],
  minGap = 0.1
): Array<[string, string]> {
  const overlaps: Array<[string, string]> = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i];
      const b = items[j];
      if (a.plane !== b.plane) continue;

      const boxA = getLabelBBox2D(a);
      const boxB = getLabelBBox2D(b);
      const overlapU = boxA.uMin - minGap < boxB.uMax && boxB.uMin - minGap < boxA.uMax;
      const overlapV = boxA.vMin - minGap < boxB.vMax && boxB.vMin - minGap < boxA.vMax;
      if (overlapU && overlapV) {
        overlaps.push([a.id, b.id]);
      }
    }
  }
  return overlaps;
}

export const SCENE_LABELS: SceneLabelItem[] = (() => {
  const items: SceneLabelItem[] = [];

  // 1. Operational Zone Floor Stencils (always visible)
  const floorZones: Array<{ code: string; text: string; x: number; z: number; fontSize: number; maxW: number; color: string }> = [
    { code: "RC", text: "RC • NHẬP HÀNG", x: ZONE_RECTS.RC.cx, z: -12.6, fontSize: 0.78, maxW: 9.5, color: "#0369a1" },
    { code: "QC", text: "QC • KIỂM ĐỊNH", x: ZONE_RECTS.QC.cx, z: -12.6, fontSize: 0.78, maxW: 8.5, color: "#6d28d9" },
    { code: "CL", text: "KHU MÁT CL (2–6°C)", x: 3.9, z: -3.3, fontSize: 0.56, maxW: 7.4, color: "#0284c7" },
    { code: "ST", text: "KHU THƯỜNG ST (18–25°C)", x: 12.9, z: -3.3, fontSize: 0.56, maxW: 7.4, color: "#0F4C81" },
    { code: "PK", text: "PK • SOẠN", x: ZONE_RECTS.PK.cx, z: 16.2, fontSize: 0.62, maxW: 5.4, color: "#0f766e" },
    { code: "PA", text: "PA • ĐÓNG GÓI", x: ZONE_RECTS.PA.cx, z: 16.2, fontSize: 0.62, maxW: 5.4, color: "#4338ca" },
    { code: "SG", text: "SG • JIT", x: ZONE_RECTS.SG.cx, z: 16.2, fontSize: 0.62, maxW: 5.4, color: "#b45309" },
    { code: "SH", text: "SH • XUẤT CONT LẠNH", x: ZONE_RECTS.SH.cx, z: 20.5, fontSize: 0.85, maxW: 14.0, color: "#15803d" },
  ];

  for (const z of floorZones) {
    items.push({
      id: `zone-${z.code}`,
      kind: "ZONE",
      plane: "floor",
      text: z.text,
      position: [z.x, 0.02, z.z],
      rotation: [-Math.PI / 2, 0, Math.PI],
      fontSize: z.fontSize,
      maxWidth: z.maxW,
      color: z.color,
    });
  }

  items.push({
    id: "zone-OF",
    kind: "ZONE",
    plane: "mezzanine",
    text: "OF • WMS & PCCC",
    position: [ZONE_RECTS.OF.cx, 3.07, ZONE_RECTS.OF.cz],
    rotation: [-Math.PI / 2, 0, Math.PI],
    fontSize: 0.6,
    maxWidth: 6.5,
    color: "#1e3a8a",
  });

  // 2. Aisle Plaques (A01..A08) on front rack top
  for (const row of ROW_SPECS) {
    items.push({
      id: `aisle-${row.aisle}`,
      kind: "AISLE",
      plane: "aisle-front",
      text: row.aisle,
      position: [row.xCenter, 9.6, -0.05],
      rotation: [0, Math.PI, 0],
      fontSize: 0.45,
      maxWidth: ROW_DEPTH_X - 0.1,
      color: row.zone === "CL" ? "#0284c7" : "#0F4C81",
    });
  }

  // 3. Bay Markers (B01..B06) painted on the 4 crane aisle floors
  for (const aisle of CRANE_AISLES) {
    for (let bi = 0; bi < BAY_CODES.length; bi += 1) {
      const bay = BAY_CODES[bi];
      const z = (bi + 0.5) * BAY_WIDTH_Z;
      items.push({
        id: `bay-a${aisle.aisleIndex}-${bay}`,
        kind: "BAY",
        plane: "floor",
        text: bay,
        position: [aisle.craneX, 0.02, z],
        rotation: [-Math.PI / 2, 0, Math.PI],
        fontSize: 0.34,
        maxWidth: 1.2,
        color: "#334155",
      });
    }
  }

  // 4. Level Markers (L1..L5) on front left edge of each row
  for (const row of ROW_SPECS) {
    for (let li = 0; li < LEVEL_CODES.length; li += 1) {
      const level = LEVEL_CODES[li];
      const y = LEVEL_BASE_Y + li * LEVEL_STEP_Y + 0.35;
      items.push({
        id: `lvl-${row.aisle}-${level}`,
        kind: "LEVEL",
        plane: "level-front",
        text: level,
        position: [row.xCenter, y, -0.06],
        rotation: [0, Math.PI, 0],
        fontSize: 0.25,
        maxWidth: 0.85,
        color: row.zone === "CL" ? "#0284c7" : "#e8681c",
        levelCode: level,
      });
    }
  }

  return items;
})();
