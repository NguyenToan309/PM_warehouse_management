import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { WarehouseLocation } from "../../types/wms";

export type ColorMode = "STATUS" | "ABC" | "TEMP";

export interface DemoTask {
  type: "INBOUND" | "OUTBOUND";
  targetLocation: WarehouseLocation | null;
  startedAt: number;
}

interface WarehouseScene3DProps {
  locations: WarehouseLocation[];
  selectedLocation: WarehouseLocation | null;
  matchedLocationIds: Set<number>;
  focusLocation: WarehouseLocation | null;
  colorMode: ColorMode;
  levelFilter: string;
  showLabels: boolean;
  isPlaying: boolean;
  speed: number;
  demoTask: DemoTask | null;
  onSelectLocation: (loc: WarehouseLocation) => void;
}

const STATUS_COLORS: Record<string, string> = {
  "Đang dùng": "#0284c7",
  Đầy: "#1e3a8a",
  "Cận hạn": "#f59e0b",
  "Hết hạn": "#dc2626",
  Khóa: "#64748b",
  Trống: "#cbd5e1",
};

const ABC_COLORS: Record<string, string> = {
  A: "#dc2626",
  B: "#f59e0b",
  C: "#16a34a",
};

function createLabelTexture(
  text: string,
  bgColor: string,
  textColor: string,
  width = 512,
  height = 128,
  fontSize = 44,
  borderColor?: string
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(4, 4, width - 8, height - 8, 16);
    ctx.fill();

    if (borderColor) {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    ctx.fillStyle = textColor;
    ctx.font = `bold ${fontSize}px "Segoe UI", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, width / 2, height / 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  tex.anisotropy = 4;
  return tex;
}

function SignBoard({
  text,
  position,
  rotation = [0, 0, 0],
  size = [3.2, 0.8],
  bg = "#0F4C81",
  fg = "#ffffff",
  border,
  fontSize = 44,
  billboard = false,
}: {
  text: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  size?: [number, number];
  bg?: string;
  fg?: string;
  border?: string;
  fontSize?: number;
  billboard?: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const texture = useMemo(
    () => createLabelTexture(text, bg, fg, 512, 128, fontSize, border),
    [text, bg, fg, fontSize, border]
  );

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  useFrame(({ camera }) => {
    if (billboard && meshRef.current) {
      meshRef.current.quaternion.copy(camera.quaternion);
    }
  });

  return (
    <mesh ref={meshRef} position={position} rotation={billboard ? [0, 0, 0] : rotation}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={texture} transparent side={THREE.DoubleSide} />
    </mesh>
  );
}

function getPalletColor(loc: WarehouseLocation, mode: ColorMode): string {
  if (loc.is_locked) return STATUS_COLORS["Khóa"];
  if (!loc.lot) return STATUS_COLORS["Trống"];
  if (mode === "ABC") return ABC_COLORS[loc.lot.abc_class] || "#0284c7";
  if (mode === "TEMP") return loc.zone_code === "CL" ? "#0ea5e9" : "#4f46e5";
  return STATUS_COLORS[loc.status] || "#0284c7";
}

function PalletMesh({
  loc,
  colorMode,
  isSelected,
  isMatched,
  onSelect,
}: {
  loc: WarehouseLocation;
  colorMode: ColorMode;
  isSelected: boolean;
  isMatched: boolean;
  onSelect: (loc: WarehouseLocation) => void;
}) {
  const pulseRef = useRef<THREE.Mesh>(null);
  const color = getPalletColor(loc, colorMode);
  const hasCargo = loc.lot !== null;
  const isNearExpiry = loc.status === "Cận hạn" || loc.status === "Hết hạn";

  useFrame(({ clock }) => {
    if (pulseRef.current && (isSelected || isMatched || isNearExpiry)) {
      const t = clock.getElapsedTime();
      const s = 1 + Math.sin(t * 4) * 0.04;
      pulseRef.current.scale.set(s, 1, s);
    }
  });

  const baseY = loc.pos_y + 0.14;

  return (
    <group
      position={[loc.pos_x, baseY, loc.pos_z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(loc);
      }}
    >
      {hasCargo ? (
        <>
          {/* Wooden pallet */}
          <mesh position={[0, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.35, 0.14, 1.55]} />
            <meshStandardMaterial color="#92400e" roughness={0.8} />
          </mesh>
          {/* Cargo cartons on pallet */}
          <mesh ref={pulseRef} position={[0, 0.62, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.22, 1.1, 1.42]} />
            <meshStandardMaterial
              color={color}
              emissive={isSelected || isMatched ? "#facc15" : isNearExpiry ? "#f59e0b" : "#000000"}
              emissiveIntensity={isSelected || isMatched ? 0.35 : isNearExpiry ? 0.18 : 0}
              roughness={0.45}
            />
          </mesh>
          {/* Stretch wrap / top band */}
          <mesh position={[0, 1.18, 0]}>
            <boxGeometry args={[1.24, 0.04, 1.44]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.3} />
          </mesh>
        </>
      ) : (
        /* Empty or Locked slot indicator */
        <mesh position={[0, 0.05, 0]}>
          <boxGeometry args={[1.3, 0.08, 1.5]} />
          <meshStandardMaterial
            color={loc.is_locked ? "#64748b" : "#94a3b8"}
            transparent
            opacity={loc.is_locked ? 0.75 : 0.25}
          />
        </mesh>
      )}

      {(isSelected || isMatched) && (
        <mesh position={[0, hasCargo ? 0.6 : 0.25, 0]}>
          <boxGeometry args={[1.5, hasCargo ? 1.4 : 0.5, 1.7]} />
          <meshBasicMaterial color={isSelected ? "#fde047" : "#38bdf8"} wireframe />
        </mesh>
      )}
    </group>
  );
}

function RackStructure({
  aisle,
  posX,
  zoneCode,
  showLabels,
}: {
  aisle: string;
  posX: number;
  zoneCode: string;
  showLabels: boolean;
}) {
  const zPositions = [8, 5, 2, -1, -4, -7];
  const levels = [0, 1.8, 3.6, 5.4, 7.2];
  const uprightOffsetsX = [-0.78, 0.78];
  const uprightZNodes = [9.2, 6.5, 3.5, 0.5, -2.5, -5.5, -8.5];

  return (
    <group>
      {/* Blue Uprights */}
      {uprightZNodes.map((z, zi) =>
        uprightOffsetsX.map((ox, xi) => (
          <mesh key={`up-${aisle}-${zi}-${xi}`} position={[posX + ox, 4.6, z]} castShadow>
            <boxGeometry args={[0.1, 9.2, 0.1]} />
            <meshStandardMaterial color="#1d4ed8" metalness={0.4} roughness={0.4} />
          </mesh>
        ))
      )}

      {/* Orange Beams per Level */}
      {levels.map((y, li) => (
        <group key={`lvl-${aisle}-${li}`}>
          <mesh position={[posX - 0.78, y + 0.05, 0.35]}>
            <boxGeometry args={[0.08, 0.1, 17.8]} />
            <meshStandardMaterial color="#f97316" metalness={0.3} roughness={0.5} />
          </mesh>
          <mesh position={[posX + 0.78, y + 0.05, 0.35]}>
            <boxGeometry args={[0.08, 0.1, 17.8]} />
            <meshStandardMaterial color="#f97316" metalness={0.3} roughness={0.5} />
          </mesh>
          {/* Cross ties per bay */}
          {zPositions.map((bz, bi) => (
            <mesh key={`tie-${aisle}-${li}-${bi}`} position={[posX, y + 0.05, bz]}>
              <boxGeometry args={[1.56, 0.06, 0.08]} />
              <meshStandardMaterial color="#fb923c" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Prominent Aisle Header Sign (both ends of aisle) */}
      {showLabels && (
        <>
          <SignBoard
            text={`DÃY ${aisle} (${zoneCode})`}
            position={[posX, 9.85, 9.4]}
            size={[2.8, 0.7]}
            bg={zoneCode === "CL" ? "#0284c7" : "#0F4C81"}
            fg="#ffffff"
            border="#bae6fd"
            fontSize={48}
          />
          <SignBoard
            text={`DÃY ${aisle} (${zoneCode})`}
            position={[posX, 9.85, -8.7]}
            rotation={[0, Math.PI, 0]}
            size={[2.8, 0.7]}
            bg={zoneCode === "CL" ? "#0284c7" : "#0F4C81"}
            fg="#ffffff"
            border="#bae6fd"
            fontSize={48}
          />
        </>
      )}
    </group>
  );
}

function AsrsCrane({
  railX,
  pairAisles,
  isPlaying,
  speed,
  demoTask,
  phaseOffset,
}: {
  railX: number;
  pairAisles: [string, string];
  isPlaying: boolean;
  speed: number;
  demoTask: DemoTask | null;
  phaseOffset: number;
}) {
  const craneRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Group>(null);
  const cargoRef = useRef<THREE.Mesh>(null);

  const isTargetRail =
    demoTask?.targetLocation !== null &&
    demoTask?.targetLocation !== undefined &&
    pairAisles.includes(demoTask.targetLocation.aisle);

  useFrame(({ clock }) => {
    if (!craneRef.current || !carriageRef.current) return;
    const t = clock.getElapsedTime() * speed + phaseOffset;

    if (isTargetRail && demoTask?.targetLocation) {
      const target = demoTask.targetLocation;
      const elapsed = (Date.now() - demoTask.startedAt) / 1000;
      const cycle = (elapsed * speed) % 8;

      if (demoTask.type === "INBOUND") {
        // 0..2s: pick at aisle entrance (z=9.5, y=0.3) -> 2..5s: move to target Z & lift to target Y -> 5..8s: hold
        const p = Math.min(1, Math.max(0, (cycle - 1.5) / 3.5));
        const z = THREE.MathUtils.lerp(9.5, target.pos_z, p);
        const y = THREE.MathUtils.lerp(0.3, target.pos_y + 0.2, Math.max(0, (cycle - 2.5) / 2.5));
        craneRef.current.position.z = z;
        carriageRef.current.position.y = Math.min(target.pos_y + 0.2, y);
        if (cargoRef.current) cargoRef.current.visible = cycle < 5.5;
      } else {
        // OUTBOUND: move to target Z/Y (0..3s) -> pick & return to z=9.5, y=0.3 (3..7s)
        const go = Math.min(1, cycle / 2.5);
        const ret = Math.min(1, Math.max(0, (cycle - 3.0) / 3.0));
        const z = cycle < 3 ? THREE.MathUtils.lerp(9.5, target.pos_z, go) : THREE.MathUtils.lerp(target.pos_z, 9.5, ret);
        const y = cycle < 3 ? THREE.MathUtils.lerp(0.3, target.pos_y + 0.2, go) : THREE.MathUtils.lerp(target.pos_y + 0.2, 0.3, ret);
        craneRef.current.position.z = z;
        carriageRef.current.position.y = y;
        if (cargoRef.current) cargoRef.current.visible = cycle >= 2.5;
      }
      return;
    }

    if (!isPlaying) return;
    const z = 0.5 + Math.sin(t * 0.55) * 7.5;
    const y = 3.6 + Math.sin(t * 0.9) * 3.1;
    craneRef.current.position.z = z;
    carriageRef.current.position.y = y;
    if (cargoRef.current) {
      cargoRef.current.visible = Math.sin(t * 0.55) > 0;
    }
  });

  return (
    <group>
      {/* Floor Crane Rail */}
      <mesh position={[railX, 0.03, 0.5]}>
        <boxGeometry args={[0.25, 0.06, 19.5]} />
        <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Moving Crane Mast + Carriage */}
      <group ref={craneRef} position={[railX, 0, 0.5]}>
        {/* Base Bogie */}
        <mesh position={[0, 0.2, 0]} castShadow>
          <boxGeometry args={[0.9, 0.3, 1.8]} />
          <meshStandardMaterial color="#eab308" metalness={0.4} roughness={0.4} />
        </mesh>
        {/* Vertical Mast */}
        <mesh position={[0, 4.7, 0]} castShadow>
          <boxGeometry args={[0.3, 9.2, 0.35]} />
          <meshStandardMaterial color="#facc15" metalness={0.4} roughness={0.4} />
        </mesh>
        {/* Lifting Carriage */}
        <group ref={carriageRef} position={[0, 2.0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.1, 0.25, 1.3]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh ref={cargoRef} position={[0, 0.6, 0]} castShadow>
            <boxGeometry args={[1.05, 0.95, 1.2]} />
            <meshStandardMaterial color="#0ea5e9" />
          </mesh>
        </group>
      </group>
    </group>
  );
}

function AgvForklift({
  waypoints,
  color,
  isPlaying,
  speed,
  phaseOffset,
  label,
  showLabels,
}: {
  waypoints: Array<[number, number]>;
  color: string;
  isPlaying: boolean;
  speed: number;
  phaseOffset: number;
  label: string;
  showLabels: boolean;
}) {
  const agvRef = useRef<THREE.Group>(null);
  const cargoRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!agvRef.current || !isPlaying || waypoints.length < 2) return;
    const t = ((clock.getElapsedTime() * speed * 0.45 + phaseOffset) % waypoints.length + waypoints.length) % waypoints.length;
    const idx = Math.floor(t);
    const nextIdx = (idx + 1) % waypoints.length;
    const frac = t - idx;

    const [x1, z1] = waypoints[idx];
    const [x2, z2] = waypoints[nextIdx];
    const x = THREE.MathUtils.lerp(x1, x2, frac);
    const z = THREE.MathUtils.lerp(z1, z2, frac);

    agvRef.current.position.set(x, 0.22, z);
    const dx = x2 - x1;
    const dz = z2 - z1;
    if (Math.hypot(dx, dz) > 0.01) {
      agvRef.current.rotation.y = Math.atan2(dx, dz);
    }
    if (cargoRef.current) {
      cargoRef.current.visible = idx < waypoints.length - 1;
    }
  });

  return (
    <group ref={agvRef} position={[waypoints[0][0], 0.22, waypoints[0][1]]}>
      {/* Chassis */}
      <mesh castShadow>
        <boxGeometry args={[1.1, 0.35, 1.6]} />
        <meshStandardMaterial color={color} metalness={0.3} roughness={0.4} />
      </mesh>
      {/* Safety Beacon */}
      <mesh position={[0, 0.3, -0.5]}>
        <cylinderGeometry args={[0.1, 0.1, 0.25, 12]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.8} />
      </mesh>
      {/* Forks */}
      <mesh position={[-0.25, -0.08, 1.1]}>
        <boxGeometry args={[0.12, 0.06, 0.9]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0.25, -0.08, 1.1]}>
        <boxGeometry args={[0.12, 0.06, 0.9]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {/* Carried Pallet */}
      <mesh ref={cargoRef} position={[0, 0.45, 0.3]} castShadow>
        <boxGeometry args={[0.95, 0.65, 1.05]} />
        <meshStandardMaterial color="#38bdf8" />
      </mesh>
      {showLabels && (
        <SignBoard
          text={label}
          position={[0, 1.35, 0]}
          size={[1.6, 0.42]}
          bg="#0f172a"
          fg="#f8fafc"
          fontSize={44}
          billboard
        />
      )}
    </group>
  );
}

function CameraController({ focusLocation }: { focusLocation: WarehouseLocation | null }) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const desiredTarget = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    if (focusLocation) {
      desiredTarget.current = new THREE.Vector3(
        focusLocation.pos_x,
        focusLocation.pos_y + 0.8,
        focusLocation.pos_z
      );
    }
  }, [focusLocation]);

  useFrame(() => {
    if (desiredTarget.current && controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget.current, 0.12);
      controlsRef.current.update();
      if (controlsRef.current.target.distanceTo(desiredTarget.current) < 0.05) {
        desiredTarget.current = null;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      minDistance={6}
      maxDistance={65}
      maxPolarAngle={Math.PI / 2 - 0.04}
    />
  );
}

export function WarehouseScene3D({
  locations,
  selectedLocation,
  matchedLocationIds,
  focusLocation,
  colorMode,
  levelFilter,
  showLabels,
  isPlaying,
  speed,
  demoTask,
  onSelectLocation,
}: WarehouseScene3DProps) {
  const storageLocations = useMemo(
    () =>
      locations.filter(
        (l) =>
          (l.zone_code === "CL" || l.zone_code === "ST") &&
          (levelFilter === "ALL" || l.level === levelFilter)
      ),
    [locations, levelFilter]
  );

  const aisleMetadata = [
    { aisle: "A01", x: -14, zone: "CL" },
    { aisle: "A02", x: -10, zone: "CL" },
    { aisle: "A03", x: -6, zone: "CL" },
    { aisle: "A04", x: -2, zone: "CL" },
    { aisle: "A05", x: 2, zone: "ST" },
    { aisle: "A06", x: 6, zone: "ST" },
    { aisle: "A07", x: 10, zone: "ST" },
    { aisle: "A08", x: 14, zone: "ST" },
  ];

  const bayMarkers = [
    { bay: "B01", z: 8 },
    { bay: "B02", z: 5 },
    { bay: "B03", z: 2 },
    { bay: "B04", z: -1 },
    { bay: "B05", z: -4 },
    { bay: "B06", z: -7 },
  ];

  const levelMarkers = [
    { level: "L1", y: 0.7 },
    { level: "L2", y: 2.5 },
    { level: "L3", y: 4.3 },
    { level: "L4", y: 6.1 },
    { level: "L5", y: 7.9 },
  ];

  return (
    <div className="relative h-[600px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-inner">
      <Canvas
        shadows
        camera={{ position: [24, 21, 28], fov: 45 }}
        onPointerMissed={() => {}}
      >
        <color attach="background" args={["#0f172a"]} />
        <fog attach="fog" args={["#0f172a", 55, 110]} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[18, 32, 22]} intensity={1.15} castShadow />
        <directionalLight position={[-18, 20, -16]} intensity={0.45} color="#bae6fd" />

        {/* Warehouse Floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
          <planeGeometry args={[46, 38]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.9} />
        </mesh>

        {/* Cold Zone Floor & Translucent Enclosure (CL: A01-A04) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-8, 0.0, 0.5]} receiveShadow>
          <planeGeometry args={[16.8, 19.6]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.7} />
        </mesh>
        <mesh position={[-8, 5.0, 0.5]}>
          <boxGeometry args={[16.8, 10.0, 19.6]} />
          <meshStandardMaterial color="#38bdf8" transparent opacity={0.07} depthWrite={false} />
        </mesh>

        {/* Ambient Zone Floor (ST: A05-A08) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8, 0.0, 0.5]} receiveShadow>
          <planeGeometry args={[16.8, 19.6]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.8} />
        </mesh>

        {/* Operational Zone Floor Pads (RC, QC, OF at Z=-14 | PK, PA, SG, SH at Z=+13.5) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10, 0.01, -14]}>
          <planeGeometry args={[11, 5]} />
          <meshStandardMaterial color="#7dd3fc" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0.01, -14]}>
          <planeGeometry args={[9, 5]} />
          <meshStandardMaterial color="#ddd6fe" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[12, 0.01, -14]}>
          <planeGeometry args={[10, 5]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10, 0.01, 13.8]}>
          <planeGeometry args={[11, 5]} />
          <meshStandardMaterial color="#99f6e4" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 13.8]}>
          <planeGeometry args={[7, 5]} />
          <meshStandardMaterial color="#c7d2fe" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[7.5, 0.01, 13.8]}>
          <planeGeometry args={[6.5, 5]} />
          <meshStandardMaterial color="#fde68a" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15, 0.01, 13.8]}>
          <planeGeometry args={[7.5, 5]} />
          <meshStandardMaterial color="#86efac" />
        </mesh>

        {/* 5S Forklift / AGV Safety Lanes (Yellow) & Pedestrian Walkway (Green) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, -10.3]}>
          <planeGeometry args={[36, 0.25]} />
          <meshStandardMaterial color="#facc15" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 10.6]}>
          <planeGeometry args={[36, 0.25]} />
          <meshStandardMaterial color="#facc15" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-17.5, 0.015, 0]}>
          <planeGeometry args={[1.1, 30]} />
          <meshStandardMaterial color="#22c55e" />
        </mesh>

        {/* Zone Signs */}
        {showLabels && (
          <>
            <SignBoard text="KHU MÁT (CL) 2–6°C" position={[-8, 10.9, 0.5]} size={[6.5, 1.1]} bg="#0284c7" border="#ffffff" fontSize={44} billboard />
            <SignBoard text="KHU THƯỜNG (ST) 18–25°C" position={[8, 10.9, 0.5]} size={[7.0, 1.1]} bg="#1e3a8a" border="#ffffff" fontSize={44} billboard />
            <SignBoard text="RC - CỬA NHẬP HÀNG" position={[-10, 2.2, -14]} size={[4.8, 0.9]} bg="#0369a1" fontSize={42} billboard />
            <SignBoard text="QC - KIỂM ĐỊNH" position={[1, 2.2, -14]} size={[4.0, 0.9]} bg="#6d28d9" fontSize={42} billboard />
            <SignBoard text="OF - VĂN PHÒNG & PCCC" position={[12, 2.2, -14]} size={[5.0, 0.9]} bg="#334155" fontSize={40} billboard />
            <SignBoard text="PK - SOẠN HÀNG" position={[-10, 2.2, 13.8]} size={[4.2, 0.9]} bg="#0f766e" fontSize={42} billboard />
            <SignBoard text="PA - ĐÓNG GÓI" position={[0, 2.2, 13.8]} size={[3.8, 0.9]} bg="#4338ca" fontSize={42} billboard />
            <SignBoard text="SG - TẬP KẾT / JIT" position={[7.5, 2.2, 13.8]} size={[4.2, 0.9]} bg="#b45309" fontSize={42} billboard />
            <SignBoard text="SH - XUẤT CONT LẠNH" position={[15, 2.2, 13.8]} size={[4.8, 0.9]} bg="#15803d" fontSize={42} billboard />
          </>
        )}

        {/* Column (Bay B01..B06) Markers along left/right edges & center */}
        {showLabels &&
          bayMarkers.map((b) => (
            <group key={`bay-lbl-${b.bay}`}>
              <SignBoard
                text={`CỘT ${b.bay}`}
                position={[-16.2, 0.35, b.z]}
                rotation={[-Math.PI / 2, 0, Math.PI / 2]}
                size={[2.2, 0.65]}
                bg="#1e293b"
                fg="#fde047"
                fontSize={48}
              />
              <SignBoard
                text={`CỘT ${b.bay}`}
                position={[16.2, 0.35, b.z]}
                rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
                size={[2.2, 0.65]}
                bg="#1e293b"
                fg="#fde047"
                fontSize={48}
              />
            </group>
          ))}

        {/* Level (L1..L5) Markers on front uprights */}
        {showLabels &&
          levelMarkers.map((lv) => (
            <group key={`lvl-lbl-${lv.level}`}>
              <SignBoard
                text={`TẦNG ${lv.level}`}
                position={[-15.6, lv.y, 9.5]}
                size={[1.8, 0.48]}
                bg="#0f172a"
                fg="#38bdf8"
                border="#38bdf8"
                fontSize={46}
              />
              <SignBoard
                text={`TẦNG ${lv.level}`}
                position={[15.6, lv.y, 9.5]}
                size={[1.8, 0.48]}
                bg="#0f172a"
                fg="#fb923c"
                border="#fb923c"
                fontSize={46}
              />
            </group>
          ))}

        {/* 8 Rack Structures */}
        {aisleMetadata.map((a) => (
          <RackStructure
            key={a.aisle}
            aisle={a.aisle}
            posX={a.x}
            zoneCode={a.zone}
            showLabels={showLabels}
          />
        ))}

        {/* Pallets / Slots */}
        {storageLocations.map((loc) => (
          <PalletMesh
            key={loc.id}
            loc={loc}
            colorMode={colorMode}
            isSelected={selectedLocation?.id === loc.id}
            isMatched={matchedLocationIds.has(loc.id)}
            onSelect={onSelectLocation}
          />
        ))}

        {/* 4 AS/RS Stacker Cranes (Exyz) */}
        <AsrsCrane railX={-12} pairAisles={["A01", "A02"]} isPlaying={isPlaying} speed={speed} demoTask={demoTask} phaseOffset={0} />
        <AsrsCrane railX={-4} pairAisles={["A03", "A04"]} isPlaying={isPlaying} speed={speed} demoTask={demoTask} phaseOffset={1.6} />
        <AsrsCrane railX={4} pairAisles={["A05", "A06"]} isPlaying={isPlaying} speed={speed} demoTask={demoTask} phaseOffset={3.1} />
        <AsrsCrane railX={12} pairAisles={["A07", "A08"]} isPlaying={isPlaying} speed={speed} demoTask={demoTask} phaseOffset={4.7} />

        {/* 2 AGV Forklifts */}
        <AgvForklift
          waypoints={[
            [-12, -13],
            [1, -13],
            [1, -10.3],
            [-12, -10.3],
            [-12, -13],
          ]}
          color="#0284c7"
          isPlaying={isPlaying}
          speed={speed}
          phaseOffset={0}
          label="AGV-NHẬP"
          showLabels={showLabels}
        />
        <AgvForklift
          waypoints={[
            [-10, 10.6],
            [-10, 13.5],
            [0, 13.5],
            [14, 13.5],
            [14, 10.6],
            [-10, 10.6],
          ]}
          color="#16a34a"
          isPlaying={isPlaying}
          speed={speed}
          phaseOffset={2.2}
          label="AGV-XUẤT"
          showLabels={showLabels}
        />

        <CameraController focusLocation={focusLocation} />
      </Canvas>

      {/* Bottom Legend Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2 rounded-xl bg-slate-900/85 px-3 py-2 text-[11px] text-white backdrop-blur-xs">
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#0284c7]" /> Đang dùng</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#1e3a8a]" /> Đầy</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#f59e0b]" /> Cận hạn</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#dc2626]" /> Hết hạn</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#64748b]" /> Khóa</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#eab308]" /> Crane Exyz / AGV</span>
      </div>
    </div>
  );
}
