import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { DemoTask } from "../../components/scene3d/WarehouseScene3D";
import {
  CRANE_AISLES,
  CRANE_RAIL_Y_TOP,
  RACK_LENGTH_Z,
  resolveCellLayout,
} from "../layout";
import type { WarehouseMaterialLibrary } from "../materials";
import type { FlowPose } from "../flow/flowMachine";

export type CraneState =
  | "IDLE"
  | "MOVING_Z"
  | "LIFTING_Y"
  | "EXTENDING_FORK"
  | "PICKING"
  | "RETRACTING_FORK"
  | "LOWERING_Y"
  | "RETURNING";

interface CranesProps {
  materials: WarehouseMaterialLibrary;
  isPlaying: boolean;
  speed: number;
  demoTask: DemoTask | null;
  activeFlowPoseRef: React.MutableRefObject<FlowPose | null>;
  activeFlowCellAisleIndex: number | null;
}

function SingleCrane({
  aisleIndex,
  craneX,
  pair,
  materials,
  isPlaying,
  speed,
  demoTask,
  activeFlowPoseRef,
  isFlowOwner,
}: {
  aisleIndex: number;
  craneX: number;
  pair: [string, string];
  materials: WarehouseMaterialLibrary;
  isPlaying: boolean;
  speed: number;
  demoTask: DemoTask | null;
  activeFlowPoseRef: React.MutableRefObject<FlowPose | null>;
  isFlowOwner: boolean;
}) {
  const craneRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Group>(null);
  const forksRef = useRef<THREE.Group>(null);
  const idleCargoRef = useRef<THREE.Group>(null);

  const phaseOffset = aisleIndex * 1.55;

  useFrame(({ clock }) => {
    if (!craneRef.current || !carriageRef.current) return;

    // 1. If the 6-stage Demo Flow job is currently in CRANE_STORE / CRANE_RETRIEVE on this aisle:
    const pose = activeFlowPoseRef.current;
    if (isFlowOwner && pose?.craneOwnedByJob) {
      craneRef.current.position.z = THREE.MathUtils.lerp(craneRef.current.position.z, pose.position[2], 0.25);
      carriageRef.current.position.y = THREE.MathUtils.lerp(
        carriageRef.current.position.y,
        Math.max(0.4, pose.position[1]),
        0.25
      );
      if (forksRef.current) {
        forksRef.current.position.x = THREE.MathUtils.lerp(
          forksRef.current.position.x,
          (pose.position[0] - craneX) * 0.65,
          0.25
        );
      }
      if (idleCargoRef.current) idleCargoRef.current.visible = false;
      return;
    }

    if (!isPlaying) return;

    // 2. Fallback: direct demoTask if flow already handed off or direct cycle
    const t = clock.getElapsedTime() * speed + phaseOffset;
    if (
      demoTask?.targetLocation &&
      pair.includes(demoTask.targetLocation.aisle) &&
      !isFlowOwner
    ) {
      const targetCell = resolveCellLayout(demoTask.targetLocation);
      if (targetCell) {
        const elapsed = ((Date.now() - demoTask.startedAt) / 1000) * speed;
        const cycle = elapsed % 8;
        const p = Math.min(1, cycle / 4);
        const z = demoTask.type === "INBOUND"
          ? THREE.MathUtils.lerp(-1.5, targetCell.z, p)
          : THREE.MathUtils.lerp(targetCell.z, 10.2, p);
        const y = demoTask.type === "INBOUND"
          ? THREE.MathUtils.lerp(0.45, targetCell.y + 0.1, p)
          : THREE.MathUtils.lerp(targetCell.y + 0.1, 0.45, p);
        craneRef.current.position.z = z;
        carriageRef.current.position.y = y;
        if (idleCargoRef.current) idleCargoRef.current.visible = true;
        return;
      }
    }

    // 3. Standard automated 24/7 Exyz AS/RS cycle (simultaneous Z travel + Y hoist)
    const z = RACK_LENGTH_Z / 2 + Math.sin(t * 0.55) * 4.5;
    const y = 3.8 + Math.sin(t * 0.9) * 3.1;
    craneRef.current.position.z = z;
    carriageRef.current.position.y = y;
    if (forksRef.current) {
      forksRef.current.position.x = Math.sin(t * 1.1) > 0.85 ? 0.55 : 0;
    }
    if (idleCargoRef.current) {
      idleCargoRef.current.visible = Math.sin(t * 0.55) > 0;
    }
  });

  return (
    <group>
      {/* Floor Running Rail & Ceiling Guide Rail (-2.2m to +10.6m) */}
      <mesh position={[craneX, 0.03, 4.2]} material={materials.galvanizedSteel}>
        <boxGeometry args={[0.22, 0.06, 13.0]} />
      </mesh>
      <mesh position={[craneX, CRANE_RAIL_Y_TOP, 4.2]} material={materials.vinamilkNavy}>
        <boxGeometry args={[0.18, 0.1, 13.0]} />
      </mesh>

      {/* SSI SCHAEFER Exyz Twin-Mast Crane */}
      <group ref={craneRef} position={[craneX, 0, 4.2]}>
        {/* Flanged Rail Wheels */}
        {[-0.58, 0.58].map((wz) => (
          <mesh key={wz} position={[0, 0.1, wz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 0.28, 12]} />
            <meshStandardMaterial color="#20252B" roughness={0.85} />
          </mesh>
        ))}
        {/* Lower Drive Bogie + Control Cabinet */}
        <mesh position={[0, 0.24, 0]} material={materials.craneCarriageYellow} castShadow>
          <boxGeometry args={[0.82, 0.24, 1.55]} />
        </mesh>
        <mesh position={[0, 0.62, -0.58]} material={materials.vinamilkNavy} castShadow>
          <boxGeometry args={[0.52, 0.58, 0.34]} />
        </mesh>
        {/* Top Guide Bogie + Status Beacon */}
        <mesh position={[0, CRANE_RAIL_Y_TOP - 0.12, 0]} material={materials.vinamilkNavy}>
          <boxGeometry args={[0.56, 0.18, 1.15]} />
        </mesh>
        <mesh position={[0, CRANE_RAIL_Y_TOP + 0.08, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.16, 10]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.6} />
        </mesh>
        {/* Twin Steel Masts + Horizontal/Diagonal Lattice Bracing */}
        <mesh position={[0, 4.75, -0.3]} material={materials.craneFrame} castShadow>
          <boxGeometry args={[0.15, 9.1, 0.17]} />
        </mesh>
        <mesh position={[0, 4.75, 0.3]} material={materials.craneFrame} castShadow>
          <boxGeometry args={[0.15, 9.1, 0.17]} />
        </mesh>
        {[1.2, 2.6, 4.0, 5.4, 6.8, 8.2].map((my, idx) => (
          <group key={my}>
            <mesh position={[0, my, 0]} material={materials.galvanizedSteel}>
              <boxGeometry args={[0.12, 0.06, 0.62]} />
            </mesh>
            <mesh
              position={[0, my + 0.7, 0]}
              rotation={[idx % 2 === 0 ? 0.42 : -0.42, 0, 0]}
              material={materials.galvanizedSteel}
            >
              <boxGeometry args={[0.07, 1.55, 0.05]} />
            </mesh>
          </group>
        ))}

        {/* Hoisting Carriage + Twin Telescopic Steel Forks */}
        <group ref={carriageRef} position={[0, 2.0, 0]}>
          <mesh material={materials.craneCarriageYellow} castShadow>
            <boxGeometry args={[1.05, 0.18, 1.25]} />
          </mesh>
          <group ref={forksRef} position={[0, 0.12, 0]}>
            <mesh position={[0, 0, -0.34]} material={materials.galvanizedSteel}>
              <boxGeometry args={[1.28, 0.05, 0.14]} />
            </mesh>
            <mesh position={[0, 0, 0.34]} material={materials.galvanizedSteel}>
              <boxGeometry args={[1.28, 0.05, 0.14]} />
            </mesh>
          </group>
          <group ref={idleCargoRef} position={[0, 0.6, 0]}>
            <mesh material={materials.hdpePallet} position={[0, -0.35, 0]}>
              <boxGeometry args={[0.95, 0.12, 1.1]} />
            </mesh>
            <mesh position={[0, 0.18, 0]} castShadow>
              <boxGeometry args={[0.9, 0.95, 1.05]} />
              <meshStandardMaterial color="#1e78c8" roughness={0.65} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

export function Cranes({
  materials,
  isPlaying,
  speed,
  demoTask,
  activeFlowPoseRef,
  activeFlowCellAisleIndex,
}: CranesProps) {
  return (
    <group>
      {CRANE_AISLES.map((aisle) => (
        <SingleCrane
          key={aisle.aisleIndex}
          aisleIndex={aisle.aisleIndex}
          craneX={aisle.craneX}
          pair={aisle.pair}
          materials={materials}
          isPlaying={isPlaying}
          speed={speed}
          demoTask={demoTask}
          activeFlowPoseRef={activeFlowPoseRef}
          isFlowOwner={activeFlowCellAisleIndex === aisle.aisleIndex}
        />
      ))}
    </group>
  );
}
