import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RGV_RAIL_Z } from "../layout";
import type { WarehouseMaterialLibrary } from "../materials";
import type { FlowPose } from "../flow/flowMachine";

interface RgvProps {
  materials: WarehouseMaterialLibrary;
  isPlaying: boolean;
  speed: number;
  activeFlowPoseRef: React.MutableRefObject<FlowPose | null>;
}

function RgvCar({
  xMin,
  xMax,
  phaseOffset,
  materials,
  isPlaying,
  speed,
  followFlow,
  activeFlowPoseRef,
}: {
  xMin: number;
  xMax: number;
  phaseOffset: number;
  materials: WarehouseMaterialLibrary;
  isPlaying: boolean;
  speed: number;
  followFlow: boolean;
  activeFlowPoseRef: React.MutableRefObject<FlowPose | null>;
}) {
  const ref = useRef<THREE.Group>(null);
  const cargoRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const pose = activeFlowPoseRef.current;
    if (followFlow && pose?.rgvTargetX !== undefined) {
      ref.current.position.x = THREE.MathUtils.lerp(ref.current.position.x, pose.rgvTargetX, 0.25);
      if (cargoRef.current) cargoRef.current.visible = false;
      return;
    }
    if (!isPlaying) return;
    const t = clock.getElapsedTime() * speed * 0.72 + phaseOffset;
    const s = (Math.sin(t) + 1) / 2;
    ref.current.position.x = THREE.MathUtils.lerp(xMin, xMax, s);
    if (cargoRef.current) {
      cargoRef.current.visible = Math.cos(t) > -0.2;
    }
  });

  return (
    <group ref={ref} position={[(xMin + xMax) / 2, 0.26, RGV_RAIL_Z]}>
      {/* 4 Flanged Rail Wheels */}
      {[-0.55, 0.55].map((wx) =>
        [-0.36, 0.36].map((wz) => (
          <mesh key={`${wx}-${wz}`} position={[wx, -0.1, wz]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.09, 0.12, 12]} />
            <meshStandardMaterial color="#20252B" roughness={0.85} />
          </mesh>
        ))
      )}
      <mesh material={materials.craneCarriageYellow} castShadow>
        <boxGeometry args={[1.55, 0.2, 1.2]} />
      </mesh>
      {/* End Safety Bumpers */}
      {[-0.8, 0.8].map((bx) => (
        <mesh key={bx} position={[bx, 0, 0]} material={materials.vinamilkNavy}>
          <boxGeometry args={[0.06, 0.16, 1.15]} />
        </mesh>
      ))}
      <mesh position={[0, 0.13, 0]} material={materials.galvanizedSteel}>
        <boxGeometry args={[1.35, 0.06, 1.05]} />
      </mesh>
      <mesh ref={cargoRef} position={[0, 0.58, 0]} castShadow>
        <boxGeometry args={[0.95, 0.8, 1.05]} />
        <meshStandardMaterial color="#1e78c8" roughness={0.65} />
      </mesh>
    </group>
  );
}

/** Dual electric Rail-Guided Vehicles (RGV) running along z = 11.5m (SPEC §3.2). */
export function Rgv({ materials, isPlaying, speed, activeFlowPoseRef }: RgvProps) {
  return (
    <group>
      <RgvCar
        xMin={0.5}
        xMax={8.0}
        phaseOffset={0}
        materials={materials}
        isPlaying={isPlaying}
        speed={speed}
        followFlow
        activeFlowPoseRef={activeFlowPoseRef}
      />
      <RgvCar
        xMin={9.2}
        xMax={16.5}
        phaseOffset={2.1}
        materials={materials}
        isPlaying={isPlaying}
        speed={speed}
        followFlow={false}
        activeFlowPoseRef={activeFlowPoseRef}
      />
    </group>
  );
}
