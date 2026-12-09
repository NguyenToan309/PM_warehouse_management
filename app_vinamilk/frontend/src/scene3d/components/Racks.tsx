import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  BAY_CODES,
  BAY_WIDTH_Z,
  LEVEL_BASE_Y,
  LEVEL_CODES,
  LEVEL_STEP_Y,
  RACK_HEIGHT_Y,
  RACK_LENGTH_Z,
  ROW_DEPTH_X,
  ROW_SPECS,
  UPRIGHT_SECTION,
} from "../layout";
import type { WarehouseMaterialLibrary } from "../materials";

interface RacksProps {
  materials: WarehouseMaterialLibrary;
}

/**
 * High-bay SSI SCHAEFER steel racking rendered via 5 InstancedMesh draw calls (SPEC §2.1 & §3.1).
 */
export function Racks({ materials }: RacksProps) {
  const uprightRef = useRef<THREE.InstancedMesh>(null);
  const guardRef = useRef<THREE.InstancedMesh>(null);
  const beamRef = useRef<THREE.InstancedMesh>(null);
  const tieRef = useRef<THREE.InstancedMesh>(null);
  const braceRef = useRef<THREE.InstancedMesh>(null);

  const counts = useMemo(() => {
    const rows = ROW_SPECS.length; // 8
    const zNodes = BAY_CODES.length + 1; // 7
    const levels = LEVEL_CODES.length; // 5
    const bays = BAY_CODES.length; // 6
    return {
      uprights: rows * zNodes * 2, // 112
      guards: rows * zNodes * 2, // 112 (base protectors)
      beams: rows * levels * 2, // 80
      ties: rows * levels * bays * 2, // 480
      braces: rows * 2 * (levels - 1), // 64 (end frames diagonal bracing)
    };
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();

    // 1. Uprights & 2. Safety Floor Guards
    if (uprightRef.current && guardRef.current) {
      let i = 0;
      for (const row of ROW_SPECS) {
        const postXs = [row.xStart + UPRIGHT_SECTION.x / 2, row.xEnd - UPRIGHT_SECTION.x / 2];
        for (let zi = 0; zi <= BAY_CODES.length; zi += 1) {
          const z = zi * BAY_WIDTH_Z;
          for (const px of postXs) {
            dummy.position.set(px, RACK_HEIGHT_Y / 2, z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            uprightRef.current.setMatrixAt(i, dummy.matrix);

            dummy.position.set(px, 0.2, z);
            dummy.updateMatrix();
            guardRef.current.setMatrixAt(i, dummy.matrix);
            i += 1;
          }
        }
      }
      uprightRef.current.instanceMatrix.needsUpdate = true;
      guardRef.current.instanceMatrix.needsUpdate = true;
    }

    // 3. Orange Horizontal Load Beams
    if (beamRef.current) {
      let i = 0;
      for (const row of ROW_SPECS) {
        const beamXs = [row.xStart + 0.06, row.xEnd - 0.06];
        for (let li = 0; li < LEVEL_CODES.length; li += 1) {
          const y = LEVEL_BASE_Y + li * LEVEL_STEP_Y;
          for (const bx of beamXs) {
            dummy.position.set(bx, y, RACK_LENGTH_Z / 2);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            beamRef.current.setMatrixAt(i, dummy.matrix);
            i += 1;
          }
        }
      }
      beamRef.current.instanceMatrix.needsUpdate = true;
    }

    // 4. Cross Pallet Support Ties
    if (tieRef.current) {
      let i = 0;
      for (const row of ROW_SPECS) {
        for (let li = 0; li < LEVEL_CODES.length; li += 1) {
          const y = LEVEL_BASE_Y + li * LEVEL_STEP_Y;
          for (let bi = 0; bi < BAY_CODES.length; bi += 1) {
            const bz = (bi + 0.5) * BAY_WIDTH_Z;
            for (const dz of [-0.36, 0.36]) {
              dummy.position.set(row.xCenter, y, bz + dz);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              tieRef.current.setMatrixAt(i, dummy.matrix);
              i += 1;
            }
          }
        }
      }
      tieRef.current.instanceMatrix.needsUpdate = true;
    }

    // 5. End-frame Diagonal Cross-Bracing
    if (braceRef.current) {
      let i = 0;
      const braceAngle = Math.atan2(ROW_DEPTH_X - 0.12, LEVEL_STEP_Y);
      const braceLen = Math.hypot(ROW_DEPTH_X - 0.12, LEVEL_STEP_Y);
      for (const row of ROW_SPECS) {
        for (const ez of [0.04, RACK_LENGTH_Z - 0.04]) {
          for (let li = 0; li < LEVEL_CODES.length - 1; li += 1) {
            const cy = LEVEL_BASE_Y + li * LEVEL_STEP_Y + LEVEL_STEP_Y / 2;
            dummy.position.set(row.xCenter, cy, ez);
            dummy.rotation.set(0, 0, li % 2 === 0 ? braceAngle : -braceAngle);
            dummy.scale.set(1, braceLen, 1);
            dummy.updateMatrix();
            braceRef.current.setMatrixAt(i, dummy.matrix);
            i += 1;
          }
        }
      }
      braceRef.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  return (
    <group>
      <instancedMesh
        ref={uprightRef}
        args={[undefined, undefined, counts.uprights]}
        material={materials.galvanizedSteel}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[UPRIGHT_SECTION.x, RACK_HEIGHT_Y, UPRIGHT_SECTION.z]} />
      </instancedMesh>

      <instancedMesh
        ref={guardRef}
        args={[undefined, undefined, counts.guards]}
        material={materials.safetyYellow}
        castShadow
      >
        <boxGeometry args={[0.13, 0.4, 0.15]} />
      </instancedMesh>

      <instancedMesh
        ref={beamRef}
        args={[undefined, undefined, counts.beams]}
        material={materials.orangeBeam}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[0.07, 0.12, RACK_LENGTH_Z]} />
      </instancedMesh>

      <instancedMesh
        ref={tieRef}
        args={[undefined, undefined, counts.ties]}
        material={materials.orangeBeam}
      >
        <boxGeometry args={[ROW_DEPTH_X - 0.14, 0.05, 0.06]} />
      </instancedMesh>

      <instancedMesh
        ref={braceRef}
        args={[undefined, undefined, counts.braces]}
        material={materials.galvanizedSteel}
      >
        <boxGeometry args={[0.035, 1, 0.035]} />
      </instancedMesh>
    </group>
  );
}
