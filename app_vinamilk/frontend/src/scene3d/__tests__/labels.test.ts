import { describe, expect, it } from "vitest";
import { findCoplanarOverlaps, SCENE_LABELS } from "../labels";

describe("Vinamilk 3D Warehouse Labels (SPEC §3.3)", () => {
  it("keeps every coplanar label pair non-overlapping with >= 0.1m gap", () => {
    const overlaps = findCoplanarOverlaps(SCENE_LABELS, 0.1);
    expect(overlaps).toEqual([]);
  });

  it("includes Vietnamese zone labels and complete A01..A08, B01..B06, L1..L5 tags", () => {
    const zones = SCENE_LABELS.filter((l) => l.kind === "ZONE");
    const aisles = SCENE_LABELS.filter((l) => l.kind === "AISLE");
    const bays = SCENE_LABELS.filter((l) => l.kind === "BAY");
    const levels = SCENE_LABELS.filter((l) => l.kind === "LEVEL");

    expect(zones.some((z) => z.text.includes("KHU MÁT CL"))).toBe(true);
    expect(zones.some((z) => z.text.includes("ĐÓNG GÓI"))).toBe(true);
    expect(aisles).toHaveLength(8);
    expect(bays).toHaveLength(24);
    expect(levels).toHaveLength(40);
  });
});
