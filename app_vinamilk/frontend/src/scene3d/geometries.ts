import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CARGO_SIZE, PALLET_SIZE } from "./layout";

function boxPart(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

/**
 * Food-grade HDPE plastic pallet (1.0 x 0.15 x 1.2 m) with 3 bottom runners,
 * 9 block feet (visible fork slots), and 5 top deck slats merged into 1 draw call.
 */
export function createHdpePalletGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const { x: pw, z: pd } = PALLET_SIZE;

  // 3 bottom runners along Z
  for (const rx of [-0.42, 0, 0.42]) {
    parts.push(boxPart(0.13, 0.03, pd, rx, -0.06, 0));
  }

  // 9 structural block feet creating authentic fork tine openings
  for (const rx of [-0.42, 0, 0.42]) {
    for (const rz of [-0.51, 0, 0.51]) {
      parts.push(boxPart(0.13, 0.08, 0.14, rx, -0.005, rz));
    }
  }

  // 5 top deck slats across X
  for (const sz of [-0.5, -0.25, 0, 0.25, 0.5]) {
    parts.push(boxPart(pw, 0.036, 0.185, 0, 0.055, sz));
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) return new THREE.BoxGeometry(pw, PALLET_SIZE.y, pd);
  merged.computeBoundingSphere();
  return merged;
}

/**
 * 2 x 2 x 2 stacked dairy carton clusters fitting within CARGO_SIZE (0.95 x 1.2 x 1.1 m)
 * so every instanced pallet load has authentic multi-carton silhouette.
 */
export function createMilkCartonStackGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const { x: cw, y: ch, z: cd } = CARGO_SIZE;
  const gap = 0.035;
  const bx = (cw - gap) / 2;
  const by = (ch - gap) / 2;
  const bz = (cd - gap) / 2;

  for (const ix of [-0.5, 0.5]) {
    for (const iy of [-0.5, 0.5]) {
      for (const iz of [-0.5, 0.5]) {
        parts.push(
          boxPart(
            bx,
            by,
            bz,
            ix * (bx + gap),
            iy * (by + gap),
            iz * (bz + gap)
          )
        );
      }
    }
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) return new THREE.BoxGeometry(cw, ch, cd);
  merged.computeBoundingSphere();
  return merged;
}
