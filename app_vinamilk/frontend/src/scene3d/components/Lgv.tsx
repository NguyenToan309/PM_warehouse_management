import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { WarehouseMaterialLibrary } from "../materials";
import type { FlowPose } from "../flow/flowMachine";

interface LgvProps {
  materials: WarehouseMaterialLibrary;
  isPlaying: boolean;
  speed: number;
  activeFlowPoseRef: React.MutableRefObject<FlowPose | null>;
}

function SingleLgv({
  waypoints,
  accentColor,
  phaseOffset,
  materials,
  isPlaying,
  speed,
  followFlow,
  activeFlowPoseRef,
}: {
  waypoints: Array<[number, number, number]>;
  accentColor: string;
  phaseOffset: number;
  materials: WarehouseMaterialLibrary;
  isPlaying: boolean;
  speed: number;
  followFlow: boolean;
  activeFlowPoseRef: React.MutableRefObject<FlowPose | null>;
}) {
  const ref = useRef<THREE.Group>(null);
  const lidarRef = useRef<THREE.Mesh>(null);
  const cargoRef = useRef<THREE.Mesh>(null);

  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        waypoints.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
        true,
        "catmullrom",
        0.15
      ),
    [waypoints]
  );
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpTan = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    if (lidarRef.current && isPlaying) {
      lidarRef.current.rotation.y = clock.getElapsedTime() * 6;
    }
    if (!ref.current) return;

    const pose = activeFlowPoseRef.current;
    if (followFlow && pose?.lgvTarget) {
      const [tx, ty, tz] = pose.lgvTarget;
      const dx = tx - ref.current.position.x;
      const dz = tz - ref.current.position.z;
      ref.current.position.x = THREE.MathUtils.lerp(ref.current.position.x, tx, 0.25);
      ref.current.position.y = ty + 0.2;
      ref.current.position.z = THREE.MathUtils.lerp(ref.current.position.z, tz, 0.25);
      if (Math.hypot(dx, dz) > 0.02) {
        ref.current.rotation.y = Math.atan2(dx, dz);
      }
      if (cargoRef.current) cargoRef.current.visible = false;
      return;
    }

    if (!isPlaying) return;
    const u = ((clock.getElapsedTime() * speed * 0.055 + phaseOffset) % 1 + 1) % 1;
    curve.getPointAt(u, tmpPos);
    curve.getTangentAt(u, tmpTan);
    ref.current.position.set(tmpPos.x, 0.2, tmpPos.z);
    ref.current.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
    if (cargoRef.current) cargoRef.current.visible = u < 0.72;
  });

  return (
    <group ref={ref} position={[waypoints[0][0], 0.2, waypoints[0][2]]}>
      {/* 4 Industrial Rubber Wheels */}
      {[-0.48, 0.48].map((wx) =>
        [-0.56, 0.52].map((wz) => (
          <mesh key={`${wx}-${wz}`} position={[wx, -0.1, wz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 0.12, 12]} />
            <meshStandardMaterial color="#20252B" roughness={0.86} />
          </mesh>
        ))
      )}
      <mesh material={materials.reeferBody} castShadow>
        <boxGeometry args={[1.05, 0.28, 1.55]} />
      </mesh>
      <mesh position={[0, -0.05, 0]}>
        <boxGeometry args={[1.1, 0.11, 1.62]} />
        <meshStandardMaterial color={accentColor} roughness={0.45} />
      </mesh>
      {/* Front Safety Bumper */}
      <mesh position={[0, -0.06, 0.82]} material={materials.safetyYellow}>
        <boxGeometry args={[1.06, 0.08, 0.08]} />
      </mesh>
      {/* Laser Mast + Fork Backrest + Rotating LiDAR + Beacon */}
      <mesh position={[0, 0.45, -0.52]} material={materials.vinamilkNavy} castShadow>
        <boxGeometry args={[0.24, 0.62, 0.26]} />
      </mesh>
      <mesh position={[0, 0.35, 0.72]} material={materials.galvanizedSteel}>
        <boxGeometry args={[0.78, 0.56, 0.06]} />
      </mesh>
      <mesh ref={lidarRef} position={[0, 0.84, -0.52]}>
        <cylinderGeometry args={[0.12, 0.12, 0.15, 12]} />
        <meshStandardMaterial color="#06b6d4" emissive="#06b6d4" emissiveIntensity={1.6} />
      </mesh>
      <mesh position={[0, 0.98, -0.52]}>
        <cylinderGeometry args={[0.05, 0.05, 0.09, 10]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.5} />
      </mesh>
      <mesh position={[-0.22, -0.07, 1.12]} material={materials.galvanizedSteel}>
        <boxGeometry args={[0.1, 0.05, 0.92]} />
      </mesh>
      <mesh position={[0.22, -0.07, 1.12]} material={materials.galvanizedSteel}>
        <boxGeometry args={[0.1, 0.05, 0.92]} />
      </mesh>
      <mesh ref={cargoRef} position={[0, 0.48, 0.26]} castShadow>
        <boxGeometry args={[0.9, 0.65, 1.0]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.65} />
      </mesh>
    </group>
  );
}

/** Laser-Guided Vehicles (LGV) following CatmullRomCurve3 floor routes (SPEC §3.4). */
export function Lgv({ materials, isPlaying, speed, activeFlowPoseRef }: LgvProps) {
  return (
    <group>
      {/* Inbound LGV: QC turntable -> P&D IN stations */}
      <SingleLgv
        waypoints={[
          [-4.5, 0, -8.8],
          [-4.5, 0, -4.6],
          [6.0, 0, -4.6],
          [14.9, 0, -4.6],
          [14.9, 0, -1.6],
          [1.9, 0, -1.6],
          [-4.5, 0, -4.6],
        ]}
        accentColor="#0284c7"
        phaseOffset={0}
        materials={materials}
        isPlaying={isPlaying}
        speed={speed}
        followFlow
        activeFlowPoseRef={activeFlowPoseRef}
      />

      {/* Outbound LGV: SG staging -> SH Cold Chain Loading Dock */}
      <SingleLgv
        waypoints={[
          [3.0, 0, 15.0],
          [15.0, 0, 15.0],
          [15.0, 0, 18.8],
          [3.0, 0, 18.8],
        ]}
        accentColor="#16a34a"
        phaseOffset={0.35}
        materials={materials}
        isPlaying={isPlaying}
        speed={speed}
        followFlow={false}
        activeFlowPoseRef={activeFlowPoseRef}
      />
    </group>
  );
}
