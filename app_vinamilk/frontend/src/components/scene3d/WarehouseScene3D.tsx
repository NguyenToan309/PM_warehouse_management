import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { WarehouseLocation } from "../../types/wms";
import {
  createCartonTexture,
  createEpoxyFloorTexture,
  createFloorStencilTexture,
  createHazardStripeTexture,
  createLabelTexture,
  createReeferLiveryTexture,
  createVinamilkBannerTexture,
} from "./warehouseTextures";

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

interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  { id: "overview", label: "Toàn cảnh", position: [28, 24, 30], target: [0, 2.5, 0] },
  { id: "inbound", label: "1. Nhập & RFID (RC/QC)", position: [-16, 11, -4], target: [-4, 1.5, -14.5] },
  { id: "cold", label: "2. Kho Mát CL (2–6°C)", position: [-22, 15, 19], target: [-8, 3.6, 0] },
  { id: "ambient", label: "3. Kho Thường ST", position: [23, 15, 19], target: [8, 3.6, 0] },
  { id: "rgv", label: "4. Ray RGV & Soạn hàng", position: [0, 11.5, 24], target: [0, 2.0, 11.5] },
  { id: "shipping", label: "5. Xuất Cont Lạnh (SH)", position: [26, 9.5, 26], target: [15, 2.0, 18] },
  { id: "top", label: "Nhìn từ trên", position: [0, 48, 8], target: [0, 0, 0] },
];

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

const AISLE_METADATA = [
  { aisle: "A01", x: -14, zone: "CL" },
  { aisle: "A02", x: -10, zone: "CL" },
  { aisle: "A03", x: -6, zone: "CL" },
  { aisle: "A04", x: -2, zone: "CL" },
  { aisle: "A05", x: 2, zone: "ST" },
  { aisle: "A06", x: 6, zone: "ST" },
  { aisle: "A07", x: 10, zone: "ST" },
  { aisle: "A08", x: 14, zone: "ST" },
];

const BAY_MARKERS = [
  { bay: "B01", z: 8 },
  { bay: "B02", z: 5 },
  { bay: "B03", z: 2 },
  { bay: "B04", z: -1 },
  { bay: "B05", z: -4 },
  { bay: "B06", z: -7 },
];

const LEVEL_MARKERS = [
  { level: "L1", y: 0.7 },
  { level: "L2", y: 2.5 },
  { level: "L3", y: 4.3 },
  { level: "L4", y: 6.1 },
  { level: "L5", y: 7.9 },
];

function SignBoard({
  text,
  position,
  rotation = [0, 0, 0],
  size = [2.4, 0.6],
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

function FloorStencil({
  code,
  subtitle,
  accent,
  position,
  size = [5.2, 2.1],
}: {
  code: string;
  subtitle: string;
  accent: string;
  position: [number, number, number];
  size?: [number, number];
}) {
  const tex = useMemo(() => createFloorStencilTexture(code, subtitle, accent), [code, subtitle, accent]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={position}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={tex} transparent />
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
  cartonTexture,
  onSelect,
}: {
  loc: WarehouseLocation;
  colorMode: ColorMode;
  isSelected: boolean;
  isMatched: boolean;
  cartonTexture: THREE.CanvasTexture;
  onSelect: (loc: WarehouseLocation) => void;
}) {
  const pulseRef = useRef<THREE.Group>(null);
  const color = getPalletColor(loc, colorMode);
  const hasCargo = loc.lot !== null;
  const isNearExpiry = loc.status === "Cận hạn" || loc.status === "Hết hạn";

  useFrame(({ clock }) => {
    if (pulseRef.current) {
      if (isSelected || isMatched || isNearExpiry) {
        const s = 1 + Math.sin(clock.getElapsedTime() * 4.2) * 0.035;
        pulseRef.current.scale.set(s, 1, s);
      } else {
        pulseRef.current.scale.set(1, 1, 1);
      }
    }
  });

  const baseY = loc.pos_y + 0.14;
  const subClusters: Array<[number, number]> = [
    [-0.3, -0.34],
    [0.3, -0.34],
    [-0.3, 0.34],
    [0.3, 0.34],
  ];

  return (
    <group
      position={[loc.pos_x, baseY, loc.pos_z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(loc);
      }}
    >
      {hasCargo ? (
        <group ref={pulseRef}>
          {/* Hygienic Blue HDPE Plastic Pallet (Food/Dairy Grade) */}
          {[-0.46, 0, 0.46].map((rx) => (
            <mesh key={rx} position={[rx, -0.02, 0]} castShadow>
              <boxGeometry args={[0.15, 0.09, 1.46]} />
              <meshStandardMaterial color="#1e3a8a" roughness={0.5} />
            </mesh>
          ))}
          <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.3, 0.05, 1.5]} />
            <meshStandardMaterial color="#1d4ed8" roughness={0.45} />
          </mesh>

          {/* 2x2 Stacked Dairy Carton Clusters */}
          {subClusters.map(([sx, sz], idx) => (
            <mesh key={idx} position={[sx, 0.61, sz]} castShadow receiveShadow>
              <boxGeometry args={[0.56, 1.05, 0.65]} />
              <meshStandardMaterial
                map={cartonTexture}
                color={color}
                emissive={isSelected || isMatched ? "#facc15" : isNearExpiry ? "#f59e0b" : "#000000"}
                emissiveIntensity={isSelected || isMatched ? 0.28 : isNearExpiry ? 0.16 : 0}
                roughness={0.5}
              />
            </mesh>
          ))}

          {/* Top Protective Stretch-Wrap Cap */}
          <mesh position={[0, 1.16, 0]}>
            <boxGeometry args={[1.22, 0.04, 1.38]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.25} />
          </mesh>
        </group>
      ) : (
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[1.22, 0.04, 1.42]} />
          <meshStandardMaterial
            color={loc.is_locked ? "#dc2626" : "#94a3b8"}
            transparent
            opacity={loc.is_locked ? 0.55 : 0.14}
          />
        </mesh>
      )}

      {(isSelected || isMatched) && (
        <mesh position={[0, hasCargo ? 0.62 : 0.24, 0]}>
          <boxGeometry args={[1.46, hasCargo ? 1.42 : 0.45, 1.66]} />
          <meshBasicMaterial color={isSelected ? "#f59e0b" : "#0284c7"} wireframe />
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
  hazardTexture,
}: {
  aisle: string;
  posX: number;
  zoneCode: string;
  showLabels: boolean;
  hazardTexture: THREE.CanvasTexture;
}) {
  const zPositions = [8, 5, 2, -1, -4, -7];
  const levels = [0, 1.8, 3.6, 5.4, 7.2];
  const uprightOffsetsX = [-0.78, 0.78];
  const uprightZNodes = [9.2, 6.5, 3.5, 0.5, -2.5, -5.5, -8.5];

  return (
    <group>
      {/* Sleek Galvanized Steel Uprights + Yellow/Black Guards at End Frames */}
      {uprightZNodes.map((z, zi) =>
        uprightOffsetsX.map((ox, xi) => {
          const isEndPost = zi === 0 || zi === uprightZNodes.length - 1;
          return (
            <group key={`up-${aisle}-${zi}-${xi}`}>
              <mesh position={[posX + ox, 4.7, z]} castShadow>
                <boxGeometry args={[0.1, 9.4, 0.1]} />
                <meshStandardMaterial color="#64748b" metalness={0.62} roughness={0.35} />
              </mesh>
              {isEndPost && (
                <mesh position={[posX + ox, 0.24, z]}>
                  <boxGeometry args={[0.16, 0.48, 0.16]} />
                  <meshStandardMaterial map={hazardTexture} roughness={0.5} />
                </mesh>
              )}
            </group>
          );
        })
      )}

      {/* Clean End-Frame Diagonal Cross-Bracing Only */}
      {[9.2, -8.5].map((ez, ezi) =>
        levels.slice(0, 4).map((y, li) => (
          <mesh
            key={`brace-${aisle}-${ezi}-${li}`}
            position={[posX, y + 0.9, ez]}
            rotation={[0, 0, li % 2 === 0 ? 0.72 : -0.72]}
          >
            <boxGeometry args={[0.04, 2.0, 0.04]} />
            <meshStandardMaterial color="#475569" metalness={0.55} roughness={0.4} />
          </mesh>
        ))
      )}

      {/* Safety-Orange Horizontal Beams + Pallet Support Ties */}
      {levels.map((y, li) => (
        <group key={`lvl-${aisle}-${li}`}>
          <mesh position={[posX - 0.78, y + 0.06, 0.35]} castShadow>
            <boxGeometry args={[0.085, 0.12, 17.8]} />
            <meshStandardMaterial color="#f97316" metalness={0.3} roughness={0.45} />
          </mesh>
          <mesh position={[posX + 0.78, y + 0.06, 0.35]} castShadow>
            <boxGeometry args={[0.085, 0.12, 17.8]} />
            <meshStandardMaterial color="#f97316" metalness={0.3} roughness={0.45} />
          </mesh>
          {zPositions.map((bz, bi) => (
            <group key={`tie-${aisle}-${li}-${bi}`}>
              <mesh position={[posX, y + 0.06, bz - 0.42]}>
                <boxGeometry args={[1.52, 0.05, 0.065]} />
                <meshStandardMaterial color="#fb923c" roughness={0.5} />
              </mesh>
              <mesh position={[posX, y + 0.06, bz + 0.42]}>
                <boxGeometry args={[1.52, 0.05, 0.065]} />
                <meshStandardMaterial color="#fb923c" roughness={0.5} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Top Portal Ties */}
      <mesh position={[posX, 9.42, 9.2]}>
        <boxGeometry args={[1.66, 0.12, 0.12]} />
        <meshStandardMaterial color="#0F4C81" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[posX, 9.42, -8.5]}>
        <boxGeometry args={[1.66, 0.12, 0.12]} />
        <meshStandardMaterial color="#0F4C81" metalness={0.5} roughness={0.35} />
      </mesh>

      {/* Compact Non-Overlapping Aisle Header Badges */}
      {showLabels && (
        <>
          <SignBoard
            text={`${aisle} • ${zoneCode}`}
            position={[posX, 9.85, 9.25]}
            size={[1.95, 0.5]}
            bg={zoneCode === "CL" ? "#0284c7" : "#0F4C81"}
            fg="#ffffff"
            border="#bae6fd"
            fontSize={52}
          />
          <SignBoard
            text={`${aisle} • ${zoneCode}`}
            position={[posX, 9.85, -8.55]}
            rotation={[0, Math.PI, 0]}
            size={[1.95, 0.5]}
            bg={zoneCode === "CL" ? "#0284c7" : "#0F4C81"}
            fg="#ffffff"
            border="#bae6fd"
            fontSize={52}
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
  cartonTexture,
}: {
  railX: number;
  pairAisles: [string, string];
  isPlaying: boolean;
  speed: number;
  demoTask: DemoTask | null;
  phaseOffset: number;
  cartonTexture: THREE.CanvasTexture;
}) {
  const craneRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Group>(null);
  const cargoRef = useRef<THREE.Group>(null);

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
        const p = Math.min(1, Math.max(0, (cycle - 1.5) / 3.5));
        const z = THREE.MathUtils.lerp(9.5, target.pos_z, p);
        const y = THREE.MathUtils.lerp(0.35, target.pos_y + 0.25, Math.max(0, (cycle - 2.5) / 2.5));
        craneRef.current.position.z = z;
        carriageRef.current.position.y = Math.min(target.pos_y + 0.25, y);
        if (cargoRef.current) cargoRef.current.visible = cycle < 5.5;
      } else {
        const go = Math.min(1, cycle / 2.5);
        const ret = Math.min(1, Math.max(0, (cycle - 3.0) / 3.0));
        const z =
          cycle < 3
            ? THREE.MathUtils.lerp(9.5, target.pos_z, go)
            : THREE.MathUtils.lerp(target.pos_z, 9.5, ret);
        const y =
          cycle < 3
            ? THREE.MathUtils.lerp(0.35, target.pos_y + 0.25, go)
            : THREE.MathUtils.lerp(target.pos_y + 0.25, 0.35, ret);
        craneRef.current.position.z = z;
        carriageRef.current.position.y = y;
        if (cargoRef.current) cargoRef.current.visible = cycle >= 2.5;
      }
      return;
    }

    if (!isPlaying) return;
    const z = 0.5 + Math.sin(t * 0.55) * 7.5;
    const y = 3.8 + Math.sin(t * 0.9) * 3.1;
    craneRef.current.position.z = z;
    carriageRef.current.position.y = y;
    if (cargoRef.current) {
      cargoRef.current.visible = Math.sin(t * 0.55) > 0;
    }
  });

  return (
    <group>
      {/* Floor Guide Rail & Overhead Rail */}
      <mesh position={[railX, 0.04, 0.5]}>
        <boxGeometry args={[0.24, 0.08, 19.8]} />
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.28} />
      </mesh>
      <mesh position={[railX, 9.85, 0.5]}>
        <boxGeometry args={[0.2, 0.1, 19.8]} />
        <meshStandardMaterial color="#1e3a8a" metalness={0.65} roughness={0.35} />
      </mesh>

      {/* SSI SCHAEFER Exyz Twin-Column Stacker Crane */}
      <group ref={craneRef} position={[railX, 0, 0.5]}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <boxGeometry args={[0.9, 0.3, 1.85]} />
          <meshStandardMaterial color="#eab308" metalness={0.45} roughness={0.35} />
        </mesh>
        <mesh position={[0, 9.68, 0]}>
          <boxGeometry args={[0.66, 0.2, 1.3]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0, 4.9, -0.34]} castShadow>
          <boxGeometry args={[0.18, 9.4, 0.2]} />
          <meshStandardMaterial color="#facc15" metalness={0.4} roughness={0.35} />
        </mesh>
        <mesh position={[0, 4.9, 0.34]} castShadow>
          <boxGeometry args={[0.18, 9.4, 0.2]} />
          <meshStandardMaterial color="#facc15" metalness={0.4} roughness={0.35} />
        </mesh>
        {[1.8, 3.8, 5.8, 7.8].map((my) => (
          <mesh key={my} position={[0, my, 0]}>
            <boxGeometry args={[0.15, 0.09, 0.7]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        ))}

        {/* Lifting Carriage + Telescopic Shuttle Forks */}
        <group ref={carriageRef} position={[0, 2.0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.15, 0.2, 1.35]} />
            <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.13, 0]}>
            <boxGeometry args={[1.38, 0.05, 0.85]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.3} />
          </mesh>
          <group ref={cargoRef} position={[0, 0.62, 0]}>
            <mesh castShadow>
              <boxGeometry args={[1.02, 0.88, 1.12]} />
              <meshStandardMaterial map={cartonTexture} color="#0284c7" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.46, 0]}>
              <boxGeometry args={[1.04, 0.04, 1.14]} />
              <meshStandardMaterial color="#f8fafc" />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

function RgvShuttle({
  xMin,
  xMax,
  zPos,
  isPlaying,
  speed,
  phaseOffset,
  label,
  showLabels,
  cartonTexture,
}: {
  xMin: number;
  xMax: number;
  zPos: number;
  isPlaying: boolean;
  speed: number;
  phaseOffset: number;
  label: string;
  showLabels: boolean;
  cartonTexture: THREE.CanvasTexture;
}) {
  const ref = useRef<THREE.Group>(null);
  const cargoRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!ref.current || !isPlaying) return;
    const t = clock.getElapsedTime() * speed * 0.7 + phaseOffset;
    const s = (Math.sin(t) + 1) / 2;
    ref.current.position.x = THREE.MathUtils.lerp(xMin, xMax, s);
    if (cargoRef.current) {
      cargoRef.current.visible = Math.cos(t) > -0.25;
    }
  });

  return (
    <group ref={ref} position={[(xMin + xMax) / 2, 0.28, zPos]}>
      <mesh castShadow>
        <boxGeometry args={[1.6, 0.22, 1.3]} />
        <meshStandardMaterial color="#facc15" metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[1.38, 0.07, 1.18]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <mesh ref={cargoRef} position={[0, 0.58, 0]} castShadow>
        <boxGeometry args={[1.02, 0.76, 1.06]} />
        <meshStandardMaterial map={cartonTexture} color="#0ea5e9" />
      </mesh>
      {showLabels && (
        <SignBoard
          text={label}
          position={[0, 1.3, 0]}
          size={[1.25, 0.34]}
          bg="#0f172a"
          fg="#fde047"
          fontSize={44}
          billboard
        />
      )}
    </group>
  );
}

function LgvRobot({
  waypoints,
  accentColor,
  isPlaying,
  speed,
  phaseOffset,
  label,
  showLabels,
  cartonTexture,
}: {
  waypoints: Array<[number, number]>;
  accentColor: string;
  isPlaying: boolean;
  speed: number;
  phaseOffset: number;
  label: string;
  showLabels: boolean;
  cartonTexture: THREE.CanvasTexture;
}) {
  const lgvRef = useRef<THREE.Group>(null);
  const cargoRef = useRef<THREE.Mesh>(null);
  const lidarRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (lidarRef.current && isPlaying) {
      lidarRef.current.rotation.y = clock.getElapsedTime() * 6;
    }
    if (!lgvRef.current || !isPlaying || waypoints.length < 2) return;
    const t =
      (((clock.getElapsedTime() * speed * 0.42 + phaseOffset) % waypoints.length) + waypoints.length) %
      waypoints.length;
    const idx = Math.floor(t);
    const nextIdx = (idx + 1) % waypoints.length;
    const frac = t - idx;

    const [x1, z1] = waypoints[idx];
    const [x2, z2] = waypoints[nextIdx];
    const x = THREE.MathUtils.lerp(x1, x2, frac);
    const z = THREE.MathUtils.lerp(z1, z2, frac);

    lgvRef.current.position.set(x, 0.22, z);
    const dx = x2 - x1;
    const dz = z2 - z1;
    if (Math.hypot(dx, dz) > 0.01) {
      lgvRef.current.rotation.y = Math.atan2(dx, dz);
    }
    if (cargoRef.current) {
      cargoRef.current.visible = idx < waypoints.length - 1;
    }
  });

  return (
    <group ref={lgvRef} position={[waypoints[0][0], 0.22, waypoints[0][1]]}>
      <mesh castShadow>
        <boxGeometry args={[1.12, 0.32, 1.62]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.25} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[1.18, 0.14, 1.68]} />
        <meshStandardMaterial color={accentColor} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.48, -0.54]} castShadow>
        <boxGeometry args={[0.26, 0.65, 0.28]} />
        <meshStandardMaterial color="#0F4C81" />
      </mesh>
      <mesh ref={lidarRef} position={[0, 0.88, -0.54]}>
        <cylinderGeometry args={[0.13, 0.13, 0.16, 12]} />
        <meshStandardMaterial color="#06b6d4" emissive="#06b6d4" emissiveIntensity={0.85} />
      </mesh>
      <mesh position={[-0.24, -0.08, 1.12]}>
        <boxGeometry args={[0.11, 0.06, 0.92]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0.24, -0.08, 1.12]}>
        <boxGeometry args={[0.11, 0.06, 0.92]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh ref={cargoRef} position={[0, 0.46, 0.26]} castShadow>
        <boxGeometry args={[0.96, 0.66, 1.05]} />
        <meshStandardMaterial map={cartonTexture} color="#38bdf8" />
      </mesh>
      {showLabels && (
        <SignBoard
          text={label}
          position={[0, 1.45, 0]}
          size={[1.4, 0.36]}
          bg="#0f172a"
          fg="#f8fafc"
          border="#38bdf8"
          fontSize={44}
          billboard
        />
      )}
    </group>
  );
}

function ChillerEvaporator({ position, isPlaying }: { position: [number, number, number]; isPlaying: boolean }) {
  const fanRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (fanRef.current && isPlaying) {
      fanRef.current.rotation.z = clock.getElapsedTime() * 8;
    }
  });
  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={[2.1, 0.62, 0.9]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh ref={fanRef} position={[0, 0, 0.48]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.23, 0.23, 0.06, 8]} />
        <meshStandardMaterial color="#0284c7" />
      </mesh>
    </group>
  );
}

function RollerConveyor({
  position,
  length = 7.5,
  withRfidArch = false,
  cartonTexture,
}: {
  position: [number, number, number];
  length?: number;
  withRfidArch?: boolean;
  cartonTexture: THREE.CanvasTexture;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.12, 1.02]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.35} />
      </mesh>
      {[-length * 0.42, 0, length * 0.42].map((lx) => (
        <mesh key={lx} position={[lx, 0.2, 0]}>
          <boxGeometry args={[0.12, 0.4, 0.9]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      ))}
      {[-length * 0.3, 0.2, length * 0.28].map((bx, i) => (
        <mesh key={bx} position={[bx, 0.72, 0]} castShadow>
          <boxGeometry args={[0.66, 0.48, 0.66]} />
          <meshStandardMaterial map={cartonTexture} color={i === 1 ? "#0284c7" : "#38bdf8"} />
        </mesh>
      ))}
      {withRfidArch && (
        <group position={[0, 0, 0]}>
          <mesh position={[0, 1.25, -0.62]}>
            <boxGeometry args={[0.18, 2.5, 0.18]} />
            <meshStandardMaterial color="#0F4C81" />
          </mesh>
          <mesh position={[0, 1.25, 0.62]}>
            <boxGeometry args={[0.18, 2.5, 0.18]} />
            <meshStandardMaterial color="#0F4C81" />
          </mesh>
          <mesh position={[0, 2.42, 0]}>
            <boxGeometry args={[0.26, 0.22, 1.44]} />
            <meshStandardMaterial color="#06b6d4" emissive="#06b6d4" emissiveIntensity={0.45} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function VinamilkReeferTruck({
  position,
  liveryTexture,
}: {
  position: [number, number, number];
  liveryTexture: THREE.CanvasTexture;
}) {
  return (
    <group position={position} rotation={[0, Math.PI / 2, 0]}>
      {/* Refrigerated Container Body */}
      <mesh position={[0, 1.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.8, 2.45, 2.42]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.35} metalness={0.1} />
      </mesh>
      {/* Side Corporate Livery */}
      <mesh position={[0, 1.72, 1.22]}>
        <planeGeometry args={[6.6, 2.25]} />
        <meshBasicMaterial map={liveryTexture} />
      </mesh>
      <mesh position={[0, 1.72, -1.22]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[6.6, 2.25]} />
        <meshBasicMaterial map={liveryTexture} />
      </mesh>
      {/* Thermo King Cooling Unit on Front Nose */}
      <mesh position={[3.55, 2.38, 0]} castShadow>
        <boxGeometry args={[0.42, 0.95, 1.48]} />
        <meshStandardMaterial color="#0284c7" metalness={0.35} roughness={0.35} />
      </mesh>
      {/* Tractor Cab with Sloped Windshield, Grille, Headlights */}
      <mesh position={[4.55, 1.32, 0]} castShadow>
        <boxGeometry args={[1.95, 1.9, 2.28]} />
        <meshStandardMaterial color="#0F4C81" roughness={0.35} metalness={0.25} />
      </mesh>
      <mesh position={[5.54, 1.65, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.95, 0.78]} />
        <meshStandardMaterial color="#bae6fd" metalness={0.85} roughness={0.12} />
      </mesh>
      <mesh position={[5.54, 0.85, 0]}>
        <boxGeometry args={[0.04, 0.55, 1.4]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} />
      </mesh>
      {[-0.82, 0.82].map((hz) => (
        <mesh key={hz} position={[5.54, 0.65, hz]}>
          <boxGeometry args={[0.06, 0.18, 0.28]} />
          <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.8} />
        </mesh>
      ))}
      {/* Chrome Wheels + Tires */}
      {[-2.4, -1.2, 2.2, 4.55].map((wx) =>
        [-1.08, 1.08].map((wz) => (
          <group key={`${wx}-${wz}`} position={[wx, 0.44, wz]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.44, 0.44, 0.28, 18]} />
              <meshStandardMaterial color="#0f172a" roughness={0.8} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.24, 0.24, 0.3, 12]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.25} />
            </mesh>
          </group>
        ))
      )}
    </group>
  );
}

function WarehouseBuilding({
  epoxyTexture,
  hazardTexture,
  bannerTexture,
  cartonTexture,
  liveryTexture,
  isPlaying,
  showLabels,
}: {
  epoxyTexture: THREE.CanvasTexture;
  hazardTexture: THREE.CanvasTexture;
  bannerTexture: THREE.CanvasTexture;
  cartonTexture: THREE.CanvasTexture;
  liveryTexture: THREE.CanvasTexture;
  isPlaying: boolean;
  showLabels: boolean;
}) {
  return (
    <group>
      {/* Infinite Industrial Campus Horizon Ground + Concrete Foundation Plinth */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.24, 0]} receiveShadow>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.13, 1.0]} receiveShadow>
        <boxGeometry args={[52, 0.22, 46]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.85} />
      </mesh>

      {/* Warehouse Cleanroom Epoxy Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0.5]} receiveShadow>
        <planeGeometry args={[48, 41]} />
        <meshStandardMaterial map={epoxyTexture} roughness={0.78} metalness={0.05} />
      </mesh>

      {/* Architectural Cutaway Back Wall (Z=-20) & Left Wall (X=-23.5) — No overhead bars blocking view */}
      <mesh position={[0, 6.4, -20]} receiveShadow>
        <boxGeometry args={[49, 12.8, 0.35]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.82} />
      </mesh>
      <mesh position={[0, 1.3, -19.8]}>
        <boxGeometry args={[49, 2.6, 0.06]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
      </mesh>
      <mesh position={[0, 2.7, -19.78]}>
        <boxGeometry args={[49, 0.3, 0.06]} />
        <meshStandardMaterial color="#0F4C81" />
      </mesh>
      {/* Vinamilk Main Fascia Banner on Upper Back Wall */}
      <mesh position={[0, 10.6, -19.76]}>
        <planeGeometry args={[28, 3.6]} />
        <meshBasicMaterial map={bannerTexture} />
      </mesh>

      <mesh position={[-23.5, 6.4, 0.5]} receiveShadow>
        <boxGeometry args={[0.35, 12.8, 41.4]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.82} />
      </mesh>
      {[-20, -10, 0, 10, 20].map((cx) => (
        <mesh key={`col-${cx}`} position={[cx, 6.4, -19.7]} castShadow>
          <boxGeometry args={[0.32, 12.8, 0.32]} />
          <meshStandardMaterial color="#1e3a8a" metalness={0.5} roughness={0.35} />
        </mesh>
      ))}

      {/* Zone Floor Pads: Cold Storage (CL: A01-A04) & Ambient (ST: A05-A08) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-8, 0.0, 0.5]} receiveShadow>
        <planeGeometry args={[17.2, 20.0]} />
        <meshStandardMaterial color="#bae6fd" roughness={0.68} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8, 0.0, 0.5]} receiveShadow>
        <planeGeometry args={[17.2, 20.0]} />
        <meshStandardMaterial color="#dbeafe" roughness={0.76} />
      </mesh>

      {/* Clean Glass Divider Between Cold Zone (CL 2-6C) & Ambient Zone (ST) */}
      <mesh position={[0, 5.1, 0.5]}>
        <boxGeometry args={[0.08, 10.2, 19.6]} />
        <meshStandardMaterial color="#38bdf8" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <mesh position={[-16.6, 5.1, 0.5]}>
        <boxGeometry args={[0.08, 10.2, 19.6]} />
        <meshStandardMaterial color="#38bdf8" transparent opacity={0.14} depthWrite={false} />
      </mesh>

      {/* 3 Ceiling Chiller Evaporators in Cold Zone */}
      {[-13, -8, -3].map((ex) => (
        <ChillerEvaporator key={`chiller-${ex}`} position={[ex, 9.7, -8.2]} isPlaying={isPlaying} />
      ))}

      {/* Back Operational Zone Floor Pads (RC, QC, OF at Z=-14.8) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10.5, 0.01, -14.8]} receiveShadow>
        <planeGeometry args={[11, 5.2]} />
        <meshStandardMaterial color="#bae6fd" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0.01, -14.8]} receiveShadow>
        <planeGeometry args={[9, 5.2]} />
        <meshStandardMaterial color="#ede9fe" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[12.5, 0.01, -14.8]} receiveShadow>
        <planeGeometry args={[10, 5.2]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
      </mesh>

      {/* Front Operational Zone Floor Pads (PK, PA, SG, SH at Z=+14.8) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10.5, 0.01, 14.8]} receiveShadow>
        <planeGeometry args={[11, 5.2]} />
        <meshStandardMaterial color="#ccfbf1" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.5, 0.01, 14.8]} receiveShadow>
        <planeGeometry args={[7, 5.2]} />
        <meshStandardMaterial color="#e0e7ff" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[7.5, 0.01, 14.8]} receiveShadow>
        <planeGeometry args={[6.5, 5.2]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15.2, 0.01, 14.8]} receiveShadow>
        <planeGeometry args={[7.5, 5.2]} />
        <meshStandardMaterial color="#dcfce7" roughness={0.75} />
      </mesh>

      {/* Painted 5S Floor Stencils (Zero Floating Clutter!) */}
      {showLabels && (
        <>
          <FloorStencil code="RC" subtitle="CỬA NHẬP & RFID" accent="#0284c7" position={[-10.5, 0.02, -16.2]} />
          <FloorStencil code="QC" subtitle="KIỂM ĐỊNH & CO MÀNG" accent="#7c3aed" position={[1.0, 0.02, -16.2]} />
          <FloorStencil code="OF" subtitle="PHÒNG WMS & PCCC" accent="#334155" position={[12.5, 0.02, -16.2]} />

          <FloorStencil code="PK" subtitle="SOẠN HÀNG" accent="#0f766e" position={[-10.5, 0.02, 16.1]} />
          <FloorStencil code="PA" subtitle="ĐÓNG GÓI" accent="#4338ca" position={[-0.5, 0.02, 16.1]} size={[4.8, 2.0]} />
          <FloorStencil code="SG" subtitle="TẬP KẾT / JIT" accent="#d97706" position={[7.5, 0.02, 16.1]} size={[4.8, 2.0]} />
          <FloorStencil code="SH" subtitle="XUẤT CONT LẠNH" accent="#15803d" position={[15.2, 0.02, 16.1]} />
        </>
      )}

      {/* RGV Electric Rail Track along front of 8 AS/RS aisles */}
      <mesh position={[0, 0.08, 10.3]}>
        <boxGeometry args={[34.5, 0.14, 0.9]} />
        <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.16, 10.0]}>
        <boxGeometry args={[34.5, 0.05, 0.08]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.16, 10.6]}>
        <boxGeometry args={[34.5, 0.05, 0.08]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
      </mesh>

      {/* 5S Safety Lanes + Green Pedestrian Walkway + Shipping Hazard Line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, -10.5]}>
        <planeGeometry args={[36, 0.25]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 11.4]}>
        <planeGeometry args={[36, 0.25]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-18.6, 0.015, 0]}>
        <planeGeometry args={[1.15, 34]} />
        <meshStandardMaterial color="#16a34a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15.2, 0.02, 17.5]}>
        <planeGeometry args={[7.2, 0.45]} />
        <meshStandardMaterial map={hazardTexture} />
      </mesh>

      {/* Stage 1 & 2: Inbound Sectional Door + Roller Conveyor + RFID Scan Arch + Stretch Wrapper */}
      <mesh position={[-12, 2.1, -19.72]}>
        <boxGeometry args={[4.4, 4.2, 0.14]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
      </mesh>
      <RollerConveyor position={[-8.8, 0, -13.8]} length={8.2} withRfidArch cartonTexture={cartonTexture} />

      {/* Stretch-Wrapper Station in QC */}
      <group position={[2.8, 0, -13.6]}>
        <mesh position={[0, 0.08, 0]} castShadow>
          <cylinderGeometry args={[0.95, 0.95, 0.14, 24]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[1.05, 1.35, 0]} castShadow>
          <boxGeometry args={[0.18, 2.7, 0.24]} />
          <meshStandardMaterial color="#f97316" />
        </mesh>
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[1.05, 1.05, 1.05]} />
          <meshStandardMaterial map={cartonTexture} color="#7c3aed" />
        </mesh>
      </group>

      {/* Stage 3: Glass-Walled WMS Control Room (OF) + Fire Safety Station */}
      <group position={[12.5, 0, -13.8]}>
        <mesh position={[0, 1.4, 0]}>
          <boxGeometry args={[7.2, 2.8, 3.2]} />
          <meshStandardMaterial color="#bae6fd" transparent opacity={0.28} />
        </mesh>
        <lineSegments position={[0, 1.4, 0]}>
          <edgesGeometry args={[new THREE.BoxGeometry(7.2, 2.8, 3.2)]} />
          <lineBasicMaterial color="#0F4C81" />
        </lineSegments>
        <mesh position={[0, 0.75, 0]}>
          <boxGeometry args={[3.2, 0.1, 1.1]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        {[-0.8, 0.8].map((mx) => (
          <mesh key={mx} position={[mx, 1.15, -0.22]}>
            <boxGeometry args={[0.88, 0.54, 0.07]} />
            <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.5} />
          </mesh>
        ))}
        <mesh position={[-3.95, 0.7, 1.1]} castShadow>
          <boxGeometry args={[0.45, 1.4, 0.45]} />
          <meshStandardMaterial color="#dc2626" roughness={0.4} />
        </mesh>
      </group>

      {/* Stage 5: Outbound Roller Conveyor (PK -> PA) */}
      <RollerConveyor position={[-5.2, 0, 13.8]} length={10.5} cartonTexture={cartonTexture} />

      {/* Stage 6: Detailed Vinamilk Reefer Truck at SH Dock */}
      <VinamilkReeferTruck position={[15.2, 0, 21.8]} liveryTexture={liveryTexture} />

      {/* Clean Zone Header Badges Mounted Above Back Wall & Racks */}
      {showLabels && (
        <>
          <SignBoard
            text="KHU MÁT (CL) • 2–6°C COLD CHAIN"
            position={[-8.0, 12.1, -19.65]}
            size={[9.0, 1.1]}
            bg="#0284c7"
            border="#ffffff"
            fontSize={44}
          />
          <SignBoard
            text="KHU THƯỜNG (ST) • 18–25°C"
            position={[8.0, 12.1, -19.65]}
            size={[9.0, 1.1]}
            bg="#0F4C81"
            border="#ffffff"
            fontSize={44}
          />

          {BAY_MARKERS.map((b) => (
            <group key={`bay-lbl-${b.bay}`}>
              <SignBoard
                text={b.bay}
                position={[-16.2, 0.04, b.z]}
                rotation={[-Math.PI / 2, 0, Math.PI / 2]}
                size={[1.45, 0.46]}
                bg="#0f172a"
                fg="#fde047"
                fontSize={52}
              />
              <SignBoard
                text={b.bay}
                position={[16.2, 0.04, b.z]}
                rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
                size={[1.45, 0.46]}
                bg="#0f172a"
                fg="#fde047"
                fontSize={52}
              />
            </group>
          ))}

          {LEVEL_MARKERS.map((lv) => (
            <group key={`lvl-lbl-${lv.level}`}>
              <SignBoard
                text={lv.level}
                position={[-15.6, lv.y, 9.25]}
                size={[1.15, 0.36]}
                bg="#0f172a"
                fg="#38bdf8"
                border="#38bdf8"
                fontSize={52}
              />
              <SignBoard
                text={lv.level}
                position={[15.6, lv.y, 9.25]}
                size={[1.15, 0.36]}
                bg="#0f172a"
                fg="#fb923c"
                border="#fb923c"
                fontSize={52}
              />
            </group>
          ))}
        </>
      )}
    </group>
  );
}

function CameraController({
  focusLocation,
  activePreset,
  presetNonce,
}: {
  focusLocation: WarehouseLocation | null;
  activePreset: CameraPreset;
  presetNonce: number;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const desiredTarget = useRef<THREE.Vector3 | null>(null);
  const desiredPosition = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    if (focusLocation) {
      desiredTarget.current = new THREE.Vector3(
        focusLocation.pos_x,
        focusLocation.pos_y + 0.8,
        focusLocation.pos_z
      );
      desiredPosition.current = new THREE.Vector3(
        focusLocation.pos_x + (focusLocation.pos_x < 0 ? -6 : 6),
        focusLocation.pos_y + 5.5,
        focusLocation.pos_z + 10.5
      );
    }
  }, [focusLocation]);

  useEffect(() => {
    if (presetNonce > 0) {
      desiredTarget.current = new THREE.Vector3(...activePreset.target);
      desiredPosition.current = new THREE.Vector3(...activePreset.position);
    }
  }, [activePreset, presetNonce]);

  useFrame(() => {
    if (!controlsRef.current) return;
    let moved = false;
    if (desiredTarget.current) {
      controlsRef.current.target.lerp(desiredTarget.current, 0.14);
      if (controlsRef.current.target.distanceTo(desiredTarget.current) < 0.08) {
        desiredTarget.current = null;
      }
      moved = true;
    }
    if (desiredPosition.current) {
      camera.position.lerp(desiredPosition.current, 0.12);
      if (camera.position.distanceTo(desiredPosition.current) < 0.15) {
        desiredPosition.current = null;
      }
      moved = true;
    }
    if (moved) {
      controlsRef.current.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={CAMERA_PRESETS[0].target}
      enableDamping
      dampingFactor={0.08}
      minDistance={6}
      maxDistance={72}
      maxPolarAngle={Math.PI / 2 - 0.05}
      onStart={() => {
        desiredTarget.current = null;
        desiredPosition.current = null;
      }}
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
  const [activePreset, setActivePreset] = useState<CameraPreset>(CAMERA_PRESETS[0]);
  const [presetNonce, setPresetNonce] = useState(0);

  const epoxyTexture = useMemo(() => createEpoxyFloorTexture(), []);
  const cartonTexture = useMemo(() => createCartonTexture(), []);
  const hazardTexture = useMemo(() => createHazardStripeTexture(), []);
  const bannerTexture = useMemo(() => createVinamilkBannerTexture(), []);
  const liveryTexture = useMemo(() => createReeferLiveryTexture(), []);

  useEffect(() => {
    return () => {
      epoxyTexture.dispose();
      cartonTexture.dispose();
      hazardTexture.dispose();
      bannerTexture.dispose();
      liveryTexture.dispose();
    };
  }, [epoxyTexture, cartonTexture, hazardTexture, bannerTexture, liveryTexture]);

  const storageLocations = useMemo(
    () =>
      locations.filter(
        (l) =>
          (l.zone_code === "CL" || l.zone_code === "ST") &&
          (levelFilter === "ALL" || l.level === levelFilter)
      ),
    [locations, levelFilter]
  );

  return (
    <div className="relative h-[650px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-[#dce8f5] shadow-sm">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
        camera={{ position: CAMERA_PRESETS[0].position, fov: 44 }}
      >
        <color attach="background" args={["#dce8f5"]} />
        <fog attach="fog" args={["#dce8f5", 95, 195]} />

        {/* Architectural Studio Daylight Lighting */}
        <hemisphereLight args={["#f8fafc", "#cbd5e1", 0.95]} />
        <directionalLight
          position={[26, 40, 28]}
          intensity={1.28}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-30}
          shadow-camera-right={30}
          shadow-camera-top={28}
          shadow-camera-bottom={-28}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-22, 22, -18]} intensity={0.45} color="#bae6fd" />

        <WarehouseBuilding
          epoxyTexture={epoxyTexture}
          hazardTexture={hazardTexture}
          bannerTexture={bannerTexture}
          cartonTexture={cartonTexture}
          liveryTexture={liveryTexture}
          isPlaying={isPlaying}
          showLabels={showLabels}
        />

        {AISLE_METADATA.map((a) => (
          <RackStructure
            key={a.aisle}
            aisle={a.aisle}
            posX={a.x}
            zoneCode={a.zone}
            showLabels={showLabels}
            hazardTexture={hazardTexture}
          />
        ))}

        {storageLocations.map((loc) => (
          <PalletMesh
            key={loc.id}
            loc={loc}
            colorMode={colorMode}
            isSelected={selectedLocation?.id === loc.id}
            isMatched={matchedLocationIds.has(loc.id)}
            cartonTexture={cartonTexture}
            onSelect={onSelectLocation}
          />
        ))}

        <AsrsCrane
          railX={-12}
          pairAisles={["A01", "A02"]}
          isPlaying={isPlaying}
          speed={speed}
          demoTask={demoTask}
          phaseOffset={0}
          cartonTexture={cartonTexture}
        />
        <AsrsCrane
          railX={-4}
          pairAisles={["A03", "A04"]}
          isPlaying={isPlaying}
          speed={speed}
          demoTask={demoTask}
          phaseOffset={1.6}
          cartonTexture={cartonTexture}
        />
        <AsrsCrane
          railX={4}
          pairAisles={["A05", "A06"]}
          isPlaying={isPlaying}
          speed={speed}
          demoTask={demoTask}
          phaseOffset={3.1}
          cartonTexture={cartonTexture}
        />
        <AsrsCrane
          railX={12}
          pairAisles={["A07", "A08"]}
          isPlaying={isPlaying}
          speed={speed}
          demoTask={demoTask}
          phaseOffset={4.7}
          cartonTexture={cartonTexture}
        />

        <RgvShuttle
          xMin={-14.5}
          xMax={-1.5}
          zPos={10.3}
          isPlaying={isPlaying}
          speed={speed}
          phaseOffset={0}
          label="RGV-01"
          showLabels={showLabels}
          cartonTexture={cartonTexture}
        />
        <RgvShuttle
          xMin={1.5}
          xMax={14.5}
          zPos={10.3}
          isPlaying={isPlaying}
          speed={speed}
          phaseOffset={1.8}
          label="RGV-02"
          showLabels={showLabels}
          cartonTexture={cartonTexture}
        />

        <LgvRobot
          waypoints={[
            [-12, -13.0],
            [1, -13.0],
            [1, -10.6],
            [-12, -10.6],
            [-12, -13.0],
          ]}
          accentColor="#0284c7"
          isPlaying={isPlaying}
          speed={speed}
          phaseOffset={0}
          label="LGV-NHẬP"
          showLabels={showLabels}
          cartonTexture={cartonTexture}
        />
        <LgvRobot
          waypoints={[
            [-10, 11.6],
            [-10, 13.8],
            [0, 13.8],
            [14, 13.8],
            [14, 11.6],
            [-10, 11.6],
          ]}
          accentColor="#16a34a"
          isPlaying={isPlaying}
          speed={speed}
          phaseOffset={2.2}
          label="LGV-XUẤT"
          showLabels={showLabels}
          cartonTexture={cartonTexture}
        />

        <CameraController
          focusLocation={focusLocation}
          activePreset={activePreset}
          presetNonce={presetNonce}
        />
      </Canvas>

      {/* Top-Left Camera Presets Bar */}
      <div className="absolute left-3 top-3 flex max-w-[94%] flex-wrap gap-1.5 rounded-xl border border-white/70 bg-white/90 p-1.5 shadow-sm backdrop-blur-sm">
        {CAMERA_PRESETS.map((preset) => {
          const isCurrent = activePreset.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setActivePreset(preset);
                setPresetNonce((n) => n + 1);
              }}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                isCurrent
                  ? "bg-[#0F4C81] text-white shadow-xs"
                  : "text-slate-700 hover:bg-sky-50 hover:text-[#0F4C81]"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Bottom-Left Dynamic Legend Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2.5 rounded-xl bg-slate-900/85 px-3 py-2 text-[11px] text-white backdrop-blur-xs">
        {colorMode === "ABC" ? (
          <>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#dc2626]" /> Nhóm A (80% GT)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#f59e0b]" /> Nhóm B (15% GT)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#16a34a]" /> Nhóm C (5% GT)</span>
          </>
        ) : colorMode === "TEMP" ? (
          <>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#0ea5e9]" /> Kho Mát CL (2–6°C)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#4f46e5]" /> Kho Thường ST (18–25°C)</span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#0284c7]" /> Đang dùng</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#1e3a8a]" /> Đầy</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#f59e0b]" /> Cận hạn</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#dc2626]" /> Hết hạn</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#64748b]" /> Khóa</span>
          </>
        )}
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#eab308]" /> Exyz Crane / RGV / LGV</span>
      </div>

      {/* Bottom-Right Interaction Hint */}
      <div className="pointer-events-none absolute bottom-3 right-3 hidden rounded-xl bg-white/90 px-3 py-1.5 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-xs sm:block">
        Kéo: Xoay • Chuột phải: Trượt • Cuộn: Zoom • Click Pallet: Chi tiết
      </div>
    </div>
  );
}
