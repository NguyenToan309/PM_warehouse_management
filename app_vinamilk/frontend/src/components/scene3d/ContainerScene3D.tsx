import { useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { ContainerPlacement, ContainerPlan } from "../../types/wms";

interface ContainerScene3DProps {
  plan: ContainerPlan;
  visibleStep: number;
}

function AnimatedPalletBox({
  placement,
  isNewest,
  contLengthM,
  contWidthM,
}: {
  placement: ContainerPlacement;
  isNewest: boolean;
  contLengthM: number;
  contWidthM: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const progressRef = useRef(isNewest ? 0 : 1);

  const dx = placement.dx_cm / 100;
  const dy = placement.dz_cm / 100; // height in container packing = z_cm / dz_cm
  const dz = placement.dy_cm / 100; // width in container packing = y_cm / dy_cm

  const targetX = placement.x_cm / 100 + dx / 2 - contLengthM / 2;
  const targetY = placement.z_cm / 100 + dy / 2;
  const targetZ = placement.y_cm / 100 + dz / 2 - contWidthM / 2;

  useEffect(() => {
    progressRef.current = isNewest ? 0 : 1;
  }, [isNewest, placement.step]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (progressRef.current < 1) {
      progressRef.current = Math.min(1, progressRef.current + delta * 2.2);
    }
    const startX = contLengthM / 2 + 1.6;
    const x = THREE.MathUtils.lerp(startX, targetX, progressRef.current);
    groupRef.current.position.set(x, targetY, targetZ);
  });

  return (
    <group ref={groupRef} position={[targetX, targetY, targetZ]}>
      {/* Wooden pallet base */}
      <mesh position={[0, -dy / 2 + 0.06, 0]} castShadow>
        <boxGeometry args={[dx * 0.96, 0.12, dz * 0.96]} />
        <meshStandardMaterial color="#92400e" />
      </mesh>
      {/* Cargo block */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx * 0.94, Math.max(0.15, dy - 0.14), dz * 0.94]} />
        <meshStandardMaterial
          color={placement.color || "#0284c7"}
          emissive={isNewest ? "#fde047" : "#000000"}
          emissiveIntensity={isNewest ? 0.28 : 0}
          roughness={0.45}
        />
      </mesh>
      {/* Wireframe edge */}
      <mesh>
        <boxGeometry args={[dx * 0.96, dy * 0.98, dz * 0.96]} />
        <meshBasicMaterial color={isNewest ? "#fde047" : "#e2e8f0"} wireframe transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

export function ContainerScene3D({ plan, visibleStep }: ContainerScene3DProps) {
  const L = plan.inner_l_cm / 100;
  const W = plan.inner_w_cm / 100;
  const H = plan.inner_h_cm / 100;
  const isReefer = plan.container_type.includes("REEFER");

  const visiblePlacements = plan.placements.filter((p) => p.step <= visibleStep);

  const cogX = plan.cog_x_cm / 100 - L / 2;
  const cogY = plan.cog_z_cm / 100;
  const cogZ = plan.cog_y_cm / 100 - W / 2;

  return (
    <div className="relative h-[500px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
      <Canvas shadows camera={{ position: [L * 0.85, H * 2.1, W * 2.5], fov: 45 }}>
        <color attach="background" args={["#0f172a"]} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[10, 15, 10]} intensity={1.1} castShadow />
        <directionalLight position={[-10, 8, -8]} intensity={0.4} color="#bae6fd" />

        {/* Ground */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
          <planeGeometry args={[28, 18]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>

        {/* Container Steel Floor */}
        <mesh position={[0, 0, 0]} receiveShadow>
          <boxGeometry args={[L, 0.06, W]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.5} />
        </mesh>

        {/* Container Outer Frame (Wireframe) */}
        <mesh position={[0, H / 2, 0]}>
          <boxGeometry args={[L, H, W]} />
          <meshBasicMaterial color={isReefer ? "#38bdf8" : "#94a3b8"} wireframe />
        </mesh>

        {/* Translucent Side & Top Walls */}
        <mesh position={[0, H / 2, -W / 2]}>
          <planeGeometry args={[L, H]} />
          <meshStandardMaterial color={isReefer ? "#bae6fd" : "#cbd5e1"} transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[0, H / 2, W / 2]}>
          <planeGeometry args={[L, H]} />
          <meshStandardMaterial color={isReefer ? "#bae6fd" : "#cbd5e1"} transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, H, 0]}>
          <planeGeometry args={[L, W]} />
          <meshStandardMaterial color={isReefer ? "#e0f2fe" : "#e2e8f0"} transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>

        {/* Nose Wall / Reefer Cooling Unit at X = -L/2 */}
        <mesh position={[-L / 2 - 0.15, H / 2, 0]}>
          <boxGeometry args={[0.3, H, W]} />
          <meshStandardMaterial color={isReefer ? "#0284c7" : "#334155"} />
        </mesh>

        {/* Open Rear Doors at X = +L/2 */}
        <mesh position={[L / 2 + 0.55, H / 2, -W / 2 - 0.05]} rotation={[0, -0.45, 0]}>
          <boxGeometry args={[1.1, H, 0.06]} />
          <meshStandardMaterial color={isReefer ? "#0369a1" : "#475569"} />
        </mesh>
        <mesh position={[L / 2 + 0.55, H / 2, W / 2 + 0.05]} rotation={[0, 0.45, 0]}>
          <boxGeometry args={[1.1, H, 0.06]} />
          <meshStandardMaterial color={isReefer ? "#0369a1" : "#475569"} />
        </mesh>

        {/* Geometric Center Crosshair on Floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
          <ringGeometry args={[0.18, 0.24, 24]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>

        {/* Placed Pallets */}
        {visiblePlacements.map((p) => (
          <AnimatedPalletBox
            key={p.step}
            placement={p}
            isNewest={p.step === visibleStep}
            contLengthM={L}
            contWidthM={W}
          />
        ))}

        {/* Center of Gravity (CoG) Marker */}
        {visiblePlacements.length > 0 && (
          <group position={[cogX, 0, cogZ]}>
            <mesh position={[0, cogY, 0]}>
              <sphereGeometry args={[0.16, 20, 20]} />
              <meshStandardMaterial
                color={plan.is_balanced ? "#22c55e" : "#ef4444"}
                emissive={plan.is_balanced ? "#22c55e" : "#ef4444"}
                emissiveIntensity={0.8}
              />
            </mesh>
            <mesh position={[0, cogY / 2, 0]}>
              <cylinderGeometry args={[0.025, 0.025, Math.max(0.2, cogY), 8]} />
              <meshBasicMaterial color={plan.is_balanced ? "#4ade80" : "#f87171"} />
            </mesh>
          </group>
        )}

        <OrbitControls makeDefault minDistance={3} maxDistance={28} />
      </Canvas>

      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-3 rounded-xl bg-slate-900/85 px-3 py-2 text-[11px] text-white">
        <span>Đầu máy lạnh (Nose): Trái</span>
        <span>•</span>
        <span>Cửa xếp hàng (Door): Phải</span>
        <span>•</span>
        <span className={plan.is_balanced ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
          ● Trọng tâm CoG: {plan.is_balanced ? "Cân bằng chuẩn" : "Cảnh báo lệch trục"}
        </span>
      </div>
    </div>
  );
}
