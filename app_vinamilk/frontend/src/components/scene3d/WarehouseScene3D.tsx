import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { WarehouseLocation } from "../../types/wms";
import {
  createCartonTexture,
  createEpoxyFloorTexture,
  createHazardStripeTexture,
  createLabelTexture,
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
  { id: "overview", label: "Toàn cảnh", position: [25, 20, 28], target: [0, 3.2, 0] },
  { id: "cold", label: "Khu Mát (CL)", position: [-20, 14, 18], target: [-8, 3.5, 0] },
  { id: "ambient", label: "Khu Thường (ST)", position: [22, 14, 18], target: [8, 3.5, 0] },
  { id: "asrs", label: "Lối đi AS/RS & RGV", position: [-2, 6.5, 20], target: [-2, 3.8, -1] },
  { id: "shipping", label: "Cửa Xuất & Cont Lạnh", position: [23, 10, 24], target: [13, 2.2, 14] },
  { id: "top", label: "Nhìn từ trên", position: [0, 42, 4], target: [0, 0, 0] },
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
          <mesh position={[-0.48, -0.02, 0]} castShadow>
            <boxGeometry args={[0.16, 0.09, 1.48]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.02, 0]} castShadow>
            <boxGeometry args={[0.16, 0.09, 1.48]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.5} />
          </mesh>
          <mesh position={[0.48, -0.02, 0]} castShadow>
            <boxGeometry args={[0.16, 0.09, 1.48]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.32, 0.05, 1.52]} />
            <meshStandardMaterial color="#1d4ed8" roughness={0.45} />
          </mesh>

          {/* Stacked Milk Cartons with procedural carton grid texture */}
          <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.22, 1.08, 1.42]} />
            <meshStandardMaterial
              map={cartonTexture}
              color={color}
              emissive={isSelected || isMatched ? "#facc15" : isNearExpiry ? "#f59e0b" : "#000000"}
              emissiveIntensity={isSelected || isMatched ? 0.28 : isNearExpiry ? 0.16 : 0}
              roughness={0.52}
            />
          </mesh>

          {/* Top Stretch-Wrap Hood + Vinamilk Shipping Label */}
          <mesh position={[0, 1.18, 0]}>
            <boxGeometry args={[1.24, 0.045, 1.44]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.25} metalness={0.05} />
          </mesh>
          <mesh position={[0, 0.68, 0.715]}>
            <planeGeometry args={[0.36, 0.22]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ) : (
        /* Clean Empty or Locked Rack Slot Pad */
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[1.26, 0.05, 1.46]} />
          <meshStandardMaterial
            color={loc.is_locked ? "#dc2626" : "#94a3b8"}
            transparent
            opacity={loc.is_locked ? 0.55 : 0.18}
          />
        </mesh>
      )}

      {(isSelected || isMatched) && (
        <mesh position={[0, hasCargo ? 0.62 : 0.24, 0]}>
          <boxGeometry args={[1.48, hasCargo ? 1.42 : 0.45, 1.68]} />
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
      {/* Navy Steel Uprights + Yellow/Black Floor Column Guards */}
      {uprightZNodes.map((z, zi) =>
        uprightOffsetsX.map((ox, xi) => (
          <group key={`up-${aisle}-${zi}-${xi}`}>
            <mesh position={[posX + ox, 4.75, z]} castShadow>
              <boxGeometry args={[0.11, 9.5, 0.11]} />
              <meshStandardMaterial color="#1e3a8a" metalness={0.55} roughness={0.35} />
            </mesh>
            {/* Floor impact guard */}
            <mesh position={[posX + ox, 0.22, z]}>
              <boxGeometry args={[0.17, 0.44, 0.17]} />
              <meshStandardMaterial map={hazardTexture} roughness={0.5} />
            </mesh>
          </group>
        ))
      )}

      {/* Side Cross-Bracing Struts on End Frames & Mid Frames */}
      {uprightZNodes.map((z, zi) =>
        levels.slice(0, 4).map((y, li) => (
          <mesh
            key={`brace-${aisle}-${zi}-${li}`}
            position={[posX, y + 0.9, z]}
            rotation={[0, 0, li % 2 === 0 ? 0.72 : -0.72]}
          >
            <boxGeometry args={[0.045, 2.05, 0.045]} />
            <meshStandardMaterial color="#3b82f6" metalness={0.4} roughness={0.45} />
          </mesh>
        ))
      )}

      {/* Safety-Orange Load Beams + Pallet Cross-Bars per Level */}
      {levels.map((y, li) => (
        <group key={`lvl-${aisle}-${li}`}>
          <mesh position={[posX - 0.78, y + 0.06, 0.35]} castShadow>
            <boxGeometry args={[0.09, 0.12, 17.8]} />
            <meshStandardMaterial color="#f97316" metalness={0.35} roughness={0.45} />
          </mesh>
          <mesh position={[posX + 0.78, y + 0.06, 0.35]} castShadow>
            <boxGeometry args={[0.09, 0.12, 17.8]} />
            <meshStandardMaterial color="#f97316" metalness={0.35} roughness={0.45} />
          </mesh>
          {zPositions.map((bz, bi) => (
            <group key={`tie-${aisle}-${li}-${bi}`}>
              <mesh position={[posX, y + 0.06, bz - 0.42]}>
                <boxGeometry args={[1.54, 0.06, 0.07]} />
                <meshStandardMaterial color="#fb923c" roughness={0.5} />
              </mesh>
              <mesh position={[posX, y + 0.06, bz + 0.42]}>
                <boxGeometry args={[1.54, 0.06, 0.07]} />
                <meshStandardMaterial color="#fb923c" roughness={0.5} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Top Portal Tie Beam */}
      <mesh position={[posX, 9.52, 9.2]}>
        <boxGeometry args={[1.68, 0.14, 0.14]} />
        <meshStandardMaterial color="#0F4C81" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[posX, 9.52, -8.5]}>
        <boxGeometry args={[1.68, 0.14, 0.14]} />
        <meshStandardMaterial color="#0F4C81" metalness={0.5} roughness={0.35} />
      </mesh>

      {/* Prominent Aisle Header Plaques (Front & Back) */}
      {showLabels && (
        <>
          <SignBoard
            text={`DÃY ${aisle} • ${zoneCode}`}
            position={[posX, 10.05, 9.3]}
            size={[2.8, 0.68]}
            bg={zoneCode === "CL" ? "#0284c7" : "#0F4C81"}
            fg="#ffffff"
            border="#bae6fd"
            fontSize={46}
          />
          <SignBoard
            text={`DÃY ${aisle} • ${zoneCode}`}
            position={[posX, 10.05, -8.6]}
            rotation={[0, Math.PI, 0]}
            size={[2.8, 0.68]}
            bg={zoneCode === "CL" ? "#0284c7" : "#0F4C81"}
            fg="#ffffff"
            border="#bae6fd"
            fontSize={46}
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
      {/* Floor Running Rail + Overhead Ceiling Guide Rail */}
      <mesh position={[railX, 0.04, 0.5]}>
        <boxGeometry args={[0.26, 0.08, 20.0]} />
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.28} />
      </mesh>
      <mesh position={[railX, 10.15, 0.5]}>
        <boxGeometry args={[0.24, 0.12, 20.0]} />
        <meshStandardMaterial color="#1e3a8a" metalness={0.65} roughness={0.35} />
      </mesh>

      {/* SSI SCHAEFER Exyz Twin-Column Stacker Crane */}
      <group ref={craneRef} position={[railX, 0, 0.5]}>
        {/* Heavy Drive Bogie */}
        <mesh position={[0, 0.22, 0]} castShadow>
          <boxGeometry args={[0.92, 0.32, 1.9]} />
          <meshStandardMaterial color="#eab308" metalness={0.45} roughness={0.35} />
        </mesh>
        {/* Top Guide Trolley */}
        <mesh position={[0, 9.96, 0]}>
          <boxGeometry args={[0.7, 0.22, 1.4]} />
          <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.4} />
        </mesh>
        {/* Twin Vertical Masts */}
        <mesh position={[0, 5.05, -0.35]} castShadow>
          <boxGeometry args={[0.2, 9.7, 0.22]} />
          <meshStandardMaterial color="#facc15" metalness={0.4} roughness={0.35} />
        </mesh>
        <mesh position={[0, 5.05, 0.35]} castShadow>
          <boxGeometry args={[0.2, 9.7, 0.22]} />
          <meshStandardMaterial color="#facc15" metalness={0.4} roughness={0.35} />
        </mesh>
        {/* Mast Cross Ties */}
        {[1.8, 3.8, 5.8, 7.8, 9.4].map((my) => (
          <mesh key={my} position={[0, my, 0]}>
            <boxGeometry args={[0.16, 0.1, 0.72]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        ))}
        {/* Beacon */}
        <mesh position={[0, 10.22, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.22, 12]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.9} />
        </mesh>

        {/* Lifting Carriage + Telescopic Forks + Pallet */}
        <group ref={carriageRef} position={[0, 2.0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.18, 0.22, 1.38]} />
            <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[1.4, 0.06, 0.9]} />
            <meshStandardMaterial color="#64748b" metalness={0.6} roughness={0.3} />
          </mesh>
          <group ref={cargoRef} position={[0, 0.65, 0]}>
            <mesh castShadow>
              <boxGeometry args={[1.05, 0.9, 1.15]} />
              <meshStandardMaterial map={cartonTexture} color="#0284c7" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.47, 0]}>
              <boxGeometry args={[1.07, 0.04, 1.17]} />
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
        <boxGeometry args={[1.65, 0.24, 1.35]} />
        <meshStandardMaterial color="#facc15" metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.16, 0]}>
        <boxGeometry args={[1.4, 0.08, 1.2]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <mesh ref={cargoRef} position={[0, 0.6, 0]} castShadow>
        <boxGeometry args={[1.05, 0.78, 1.08]} />
        <meshStandardMaterial map={cartonTexture} color="#0ea5e9" />
      </mesh>
      {showLabels && (
        <SignBoard
          text={label}
          position={[0, 1.35, 0]}
          size={[1.45, 0.36]}
          bg="#0f172a"
          fg="#fde047"
          fontSize={40}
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
      {/* Sleek LGV Body */}
      <mesh castShadow>
        <boxGeometry args={[1.15, 0.34, 1.65]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.25} roughness={0.35} />
      </mesh>
      {/* Vinamilk Accent Bumper */}
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[1.2, 0.14, 1.7]} />
        <meshStandardMaterial color={accentColor} roughness={0.4} />
      </mesh>
      {/* Rear Laser Mast + Rotating LiDAR */}
      <mesh position={[0, 0.48, -0.55]} castShadow>
        <boxGeometry args={[0.28, 0.65, 0.3]} />
        <meshStandardMaterial color="#0F4C81" />
      </mesh>
      <mesh ref={lidarRef} position={[0, 0.88, -0.55]}>
        <cylinderGeometry args={[0.14, 0.14, 0.16, 12]} />
        <meshStandardMaterial color="#06b6d4" emissive="#06b6d4" emissiveIntensity={0.85} />
      </mesh>
      {/* Forks */}
      <mesh position={[-0.25, -0.08, 1.15]}>
        <boxGeometry args={[0.12, 0.06, 0.95]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0.25, -0.08, 1.15]}>
        <boxGeometry args={[0.12, 0.06, 0.95]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {/* Carried Vinamilk Pallet */}
      <mesh ref={cargoRef} position={[0, 0.48, 0.28]} castShadow>
        <boxGeometry args={[0.98, 0.68, 1.08]} />
        <meshStandardMaterial map={cartonTexture} color="#38bdf8" />
      </mesh>
      {showLabels && (
        <SignBoard
          text={label}
          position={[0, 1.5, 0]}
          size={[1.65, 0.42]}
          bg="#0f172a"
          fg="#f8fafc"
          border="#38bdf8"
          fontSize={42}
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
        <boxGeometry args={[2.2, 0.65, 0.95]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh ref={fanRef} position={[0, 0, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.06, 8]} />
        <meshStandardMaterial color="#0284c7" />
      </mesh>
    </group>
  );
}

function RollerConveyor({
  position,
  length = 7.5,
  withBoxes = true,
  cartonTexture,
}: {
  position: [number, number, number];
  length?: number;
  withBoxes?: boolean;
  cartonTexture: THREE.CanvasTexture;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.12, 1.05]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.35} />
      </mesh>
      {[-length * 0.42, 0, length * 0.42].map((lx) => (
        <mesh key={lx} position={[lx, 0.2, 0]}>
          <boxGeometry args={[0.12, 0.4, 0.92]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      ))}
      {withBoxes &&
        [-length * 0.28, 0.2, length * 0.26].map((bx, i) => (
          <mesh key={bx} position={[bx, 0.72, 0]} castShadow>
            <boxGeometry args={[0.68, 0.5, 0.68]} />
            <meshStandardMaterial map={cartonTexture} color={i === 1 ? "#0284c7" : "#38bdf8"} />
          </mesh>
        ))}
    </group>
  );
}

function VinamilkReeferTruck({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Reefer Trailer Container */}
      <mesh position={[0, 1.65, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 2.35, 2.35]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.35} metalness={0.1} />
      </mesh>
      {/* Vinamilk Blue Corporate Stripe */}
      <mesh position={[0, 1.75, 1.18]}>
        <planeGeometry args={[5.8, 0.55]} />
        <meshBasicMaterial color="#0F4C81" />
      </mesh>
      <mesh position={[0, 1.75, -1.18]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[5.8, 0.55]} />
        <meshBasicMaterial color="#0F4C81" />
      </mesh>
      {/* Thermo King Cold Unit at front of trailer */}
      <mesh position={[3.3, 2.3, 0]} castShadow>
        <boxGeometry args={[0.35, 0.9, 1.4]} />
        <meshStandardMaterial color="#0284c7" metalness={0.4} roughness={0.4} />
      </mesh>
      {/* Tractor Cab */}
      <mesh position={[4.3, 1.35, 0]} castShadow>
        <boxGeometry args={[1.9, 1.9, 2.2]} />
        <meshStandardMaterial color="#0F4C81" roughness={0.35} metalness={0.25} />
      </mesh>
      <mesh position={[5.26, 1.75, 0]}>
        <boxGeometry args={[0.04, 0.75, 1.9]} />
        <meshStandardMaterial color="#bae6fd" metalness={0.8} roughness={0.15} />
      </mesh>
      {/* Wheels */}
      {[-2.2, -1.2, 2.4, 4.4].map((wx) =>
        [-1.05, 1.05].map((wz) => (
          <mesh key={`${wx}-${wz}`} position={[wx, 0.42, wz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.42, 0.42, 0.28, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.8} />
          </mesh>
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
  isPlaying,
  showLabels,
}: {
  epoxyTexture: THREE.CanvasTexture;
  hazardTexture: THREE.CanvasTexture;
  bannerTexture: THREE.CanvasTexture;
  cartonTexture: THREE.CanvasTexture;
  isPlaying: boolean;
  showLabels: boolean;
}) {
  return (
    <group>
      {/* Industrial Cleanroom Epoxy Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[54, 44]} />
        <meshStandardMaterial map={epoxyTexture} roughness={0.78} metalness={0.05} />
      </mesh>

      {/* Architectural Cutaway Back Wall (Z=-18.5) & Left Wall (X=-22.5) */}
      <mesh position={[0, 6.4, -18.5]} receiveShadow>
        <boxGeometry args={[50, 12.8, 0.35]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.2, -18.3]}>
        <boxGeometry args={[50, 2.4, 0.06]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.7} />
      </mesh>
      <mesh position={[0, 2.55, -18.28]}>
        <boxGeometry args={[50, 0.32, 0.06]} />
        <meshStandardMaterial color="#0F4C81" />
      </mesh>
      {/* Vinamilk Corporate AS/RS Fascia Banner */}
      <mesh position={[0, 10.6, -18.25]}>
        <planeGeometry args={[28, 3.8]} />
        <meshBasicMaterial map={bannerTexture} />
      </mesh>

      <mesh position={[-22.5, 6.4, 0]} receiveShadow>
        <boxGeometry args={[0.35, 12.8, 38]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.82} />
      </mesh>

      {/* Structural Steel Columns & Overhead Trusses + LED High-Bay Strips */}
      {[-20, -10, 0, 10, 20].map((cx) => (
        <group key={`col-${cx}`}>
          <mesh position={[cx, 6.4, -18.2]} castShadow>
            <boxGeometry args={[0.35, 12.8, 0.35]} />
            <meshStandardMaterial color="#1e3a8a" metalness={0.55} roughness={0.35} />
          </mesh>
        </group>
      ))}
      {[-12, -4, 4, 12].map((tz) => (
        <group key={`truss-${tz}`}>
          <mesh position={[0, 12.6, tz]}>
            <boxGeometry args={[44, 0.28, 0.25]} />
            <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
          </mesh>
          {[-12, 0, 12].map((lx) => (
            <mesh key={`${tz}-${lx}`} position={[lx, 12.42, tz]}>
              <boxGeometry args={[3.4, 0.08, 0.28]} />
              <meshStandardMaterial color="#ffffff" emissive="#e0f2fe" emissiveIntensity={1.2} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Zone Floor Pads: Cold Storage (CL: A01-A04) & Ambient (ST: A05-A08) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-8, 0.0, 0.5]} receiveShadow>
        <planeGeometry args={[17.2, 20.0]} />
        <meshStandardMaterial color="#bae6fd" roughness={0.65} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8, 0.0, 0.5]} receiveShadow>
        <planeGeometry args={[17.2, 20.0]} />
        <meshStandardMaterial color="#dbeafe" roughness={0.75} />
      </mesh>

      {/* Cold Room Glass Enclosure + Evaporator Chiller Units */}
      <mesh position={[-8, 5.2, 0.5]}>
        <boxGeometry args={[17.2, 10.4, 20.0]} />
        <meshStandardMaterial color="#38bdf8" transparent opacity={0.07} depthWrite={false} />
      </mesh>
      <lineSegments position={[-8, 5.2, 0.5]}>
        <edgesGeometry args={[new THREE.BoxGeometry(17.2, 10.4, 20.0)]} />
        <lineBasicMaterial color="#0284c7" />
      </lineSegments>
      {[-13, -8, -3].map((ex) => (
        <ChillerEvaporator key={`chiller-${ex}`} position={[ex, 9.75, -7.8]} isPlaying={isPlaying} />
      ))}

      {/* Operational Zone Floor Pads */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10, 0.01, -14]} receiveShadow>
        <planeGeometry args={[11, 5]} />
        <meshStandardMaterial color="#7dd3fc" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0.01, -14]} receiveShadow>
        <planeGeometry args={[9, 5]} />
        <meshStandardMaterial color="#ddd6fe" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[12, 0.01, -14]} receiveShadow>
        <planeGeometry args={[10, 5]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10, 0.01, 14.0]} receiveShadow>
        <planeGeometry args={[11, 5]} />
        <meshStandardMaterial color="#99f6e4" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 14.0]} receiveShadow>
        <planeGeometry args={[7, 5]} />
        <meshStandardMaterial color="#c7d2fe" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[7.5, 0.01, 14.0]} receiveShadow>
        <planeGeometry args={[6.5, 5]} />
        <meshStandardMaterial color="#fde68a" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15, 0.01, 14.0]} receiveShadow>
        <planeGeometry args={[7.5, 5]} />
        <meshStandardMaterial color="#86efac" roughness={0.75} />
      </mesh>

      {/* RGV 370m Electric Rail System along front of the 8 AS/RS aisles */}
      <mesh position={[0, 0.08, 10.2]}>
        <boxGeometry args={[34.5, 0.14, 0.9]} />
        <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.16, 9.9]}>
        <boxGeometry args={[34.5, 0.05, 0.08]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.16, 10.5]}>
        <boxGeometry args={[34.5, 0.05, 0.08]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
      </mesh>

      {/* 5S Safety Lanes + Green Pedestrian Walkway + Shipping Hazard Line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, -10.4]}>
        <planeGeometry args={[36, 0.26]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 11.2]}>
        <planeGeometry args={[36, 0.26]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-18.2, 0.015, 0]}>
        <planeGeometry args={[1.15, 32]} />
        <meshStandardMaterial color="#16a34a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15, 0.02, 16.4]}>
        <planeGeometry args={[7.2, 0.45]} />
        <meshStandardMaterial map={hazardTexture} />
      </mesh>

      {/* Inbound & Outbound Roller Conveyors */}
      <RollerConveyor position={[-6.5, 0, -14.2]} length={8.5} cartonTexture={cartonTexture} />
      <RollerConveyor position={[-4.5, 0, 14.0]} length={11.0} cartonTexture={cartonTexture} />

      {/* WMS Control Room (OF) + Fire Safety Station */}
      <group position={[12, 0, -14.2]}>
        <mesh position={[0, 1.4, 0]}>
          <boxGeometry args={[7.5, 2.8, 3.6]} />
          <meshStandardMaterial color="#bae6fd" transparent opacity={0.28} />
        </mesh>
        <lineSegments position={[0, 1.4, 0]}>
          <edgesGeometry args={[new THREE.BoxGeometry(7.5, 2.8, 3.6)]} />
          <lineBasicMaterial color="#0F4C81" />
        </lineSegments>
        <mesh position={[0, 0.75, 0]}>
          <boxGeometry args={[3.4, 0.1, 1.2]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        {[-0.8, 0.8].map((mx) => (
          <mesh key={mx} position={[mx, 1.15, -0.25]}>
            <boxGeometry args={[0.9, 0.55, 0.08]} />
            <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.45} />
          </mesh>
        ))}
        {/* PCCC Red Fire Cabinet */}
        <mesh position={[-4.1, 0.7, 1.2]} castShadow>
          <boxGeometry args={[0.45, 1.4, 0.45]} />
          <meshStandardMaterial color="#dc2626" roughness={0.4} />
        </mesh>
      </group>

      {/* Vinamilk Cold Chain Reefer Truck Parked at SH Dock */}
      <VinamilkReeferTruck position={[15.2, 0, 19.2]} />

      {/* Zone & Bay Signage */}
      {showLabels && (
        <>
          <SignBoard
            text="KHU MÁT (CL) 2–6°C • COLD CHAIN"
            position={[-8, 11.1, 0.5]}
            size={[7.4, 1.05]}
            bg="#0284c7"
            border="#ffffff"
            fontSize={42}
            billboard
          />
          <SignBoard
            text="KHU THƯỜNG (ST) 18–25°C"
            position={[8, 11.1, 0.5]}
            size={[7.0, 1.05]}
            bg="#0F4C81"
            border="#ffffff"
            fontSize={42}
            billboard
          />
          <SignBoard text="RC - CỬA NHẬP HÀNG" position={[-10, 2.3, -14]} size={[4.8, 0.88]} bg="#0369a1" fontSize={40} billboard />
          <SignBoard text="QC - KIỂM ĐỊNH" position={[1, 2.3, -14]} size={[4.0, 0.88]} bg="#6d28d9" fontSize={40} billboard />
          <SignBoard text="OF - PHÒNG WMS & PCCC" position={[12, 3.3, -14]} size={[5.0, 0.88]} bg="#334155" fontSize={38} billboard />
          <SignBoard text="PK - SOẠN HÀNG" position={[-10, 2.3, 14.0]} size={[4.2, 0.88]} bg="#0f766e" fontSize={40} billboard />
          <SignBoard text="PA - ĐÓNG GÓI" position={[0, 2.3, 14.0]} size={[3.8, 0.88]} bg="#4338ca" fontSize={40} billboard />
          <SignBoard text="SG - TẬP KẾT / JIT" position={[7.5, 2.3, 14.0]} size={[4.2, 0.88]} bg="#b45309" fontSize={40} billboard />
          <SignBoard text="SH - XUẤT CONT LẠNH" position={[15, 3.1, 14.0]} size={[4.8, 0.88]} bg="#15803d" fontSize={40} billboard />

          {BAY_MARKERS.map((b) => (
            <group key={`bay-lbl-${b.bay}`}>
              <SignBoard
                text={`CỘT ${b.bay}`}
                position={[-16.4, 0.35, b.z]}
                rotation={[-Math.PI / 2, 0, Math.PI / 2]}
                size={[2.2, 0.65]}
                bg="#0f172a"
                fg="#fde047"
                fontSize={46}
              />
              <SignBoard
                text={`CỘT ${b.bay}`}
                position={[16.4, 0.35, b.z]}
                rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
                size={[2.2, 0.65]}
                bg="#0f172a"
                fg="#fde047"
                fontSize={46}
              />
            </group>
          ))}

          {LEVEL_MARKERS.map((lv) => (
            <group key={`lvl-lbl-${lv.level}`}>
              <SignBoard
                text={`TẦNG ${lv.level}`}
                position={[-15.7, lv.y, 9.5]}
                size={[1.8, 0.48]}
                bg="#0f172a"
                fg="#38bdf8"
                border="#38bdf8"
                fontSize={44}
              />
              <SignBoard
                text={`TẦNG ${lv.level}`}
                position={[15.7, lv.y, 9.5]}
                size={[1.8, 0.48]}
                bg="#0f172a"
                fg="#fb923c"
                border="#fb923c"
                fontSize={44}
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
  activePreset: CameraPreset | null;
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
        focusLocation.pos_y + 5.2,
        focusLocation.pos_z + 10
      );
    }
  }, [focusLocation]);

  useEffect(() => {
    if (activePreset && presetNonce > 0) {
      desiredTarget.current = new THREE.Vector3(...activePreset.target);
      desiredPosition.current = new THREE.Vector3(...activePreset.position);
    }
  }, [activePreset, presetNonce]);

  useFrame(() => {
    if (!controlsRef.current) return;
    let moved = false;
    if (desiredTarget.current) {
      controlsRef.current.target.lerp(desiredTarget.current, 0.12);
      if (controlsRef.current.target.distanceTo(desiredTarget.current) < 0.08) {
        desiredTarget.current = null;
      }
      moved = true;
    }
    if (desiredPosition.current) {
      camera.position.lerp(desiredPosition.current, 0.1);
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
      enableDamping
      dampingFactor={0.08}
      minDistance={6}
      maxDistance={68}
      maxPolarAngle={Math.PI / 2 - 0.04}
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

  useEffect(() => {
    return () => {
      epoxyTexture.dispose();
      cartonTexture.dispose();
      hazardTexture.dispose();
      bannerTexture.dispose();
    };
  }, [epoxyTexture, cartonTexture, hazardTexture, bannerTexture]);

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
    <div className="relative h-[640px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-[#dbe7f3] shadow-sm">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        camera={{ position: CAMERA_PRESETS[0].position, fov: 44 }}
      >
        <color attach="background" args={["#dbe7f3"]} />
        <fog attach="fog" args={["#dbe7f3", 75, 145]} />

        {/* Architectural Studio Daylight Lighting */}
        <hemisphereLight args={["#f8fafc", "#cbd5e1", 0.92]} />
        <directionalLight
          position={[24, 38, 26]}
          intensity={1.25}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-28}
          shadow-camera-right={28}
          shadow-camera-top={26}
          shadow-camera-bottom={-26}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-20, 22, -18]} intensity={0.48} color="#bae6fd" />

        <WarehouseBuilding
          epoxyTexture={epoxyTexture}
          hazardTexture={hazardTexture}
          bannerTexture={bannerTexture}
          cartonTexture={cartonTexture}
          isPlaying={isPlaying}
          showLabels={showLabels}
        />

        {/* 8 SSI SCHAEFER High-Bay Racking Aisles */}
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

        {/* Interactive Pallets / Slots */}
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

        {/* 4 SSI SCHAEFER Exyz AS/RS Cranes */}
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

        {/* 2 RGV Electric Rail Shuttles (Vinamilk 370m Rail Loop) */}
        <RgvShuttle
          xMin={-14.5}
          xMax={-1.5}
          zPos={10.2}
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
          zPos={10.2}
          isPlaying={isPlaying}
          speed={speed}
          phaseOffset={1.8}
          label="RGV-02"
          showLabels={showLabels}
          cartonTexture={cartonTexture}
        />

        {/* 2 LGV Laser-Guided Vehicles */}
        <LgvRobot
          waypoints={[
            [-12, -13.2],
            [1, -13.2],
            [1, -10.5],
            [-12, -10.5],
            [-12, -13.2],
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
            [-10, 11.4],
            [-10, 13.8],
            [0, 13.8],
            [14, 13.8],
            [14, 11.4],
            [-10, 11.4],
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
      <div className="absolute left-3 top-3 flex max-w-[92%] flex-wrap gap-1.5 rounded-xl border border-white/60 bg-white/85 p-1.5 shadow-sm backdrop-blur-sm">
        {CAMERA_PRESETS.map((preset) => {
          const isCurrent = activePreset.id === preset.id && presetNonce > 0;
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
      <div className="pointer-events-none absolute bottom-3 right-3 hidden rounded-xl bg-white/85 px-3 py-1.5 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-xs sm:block">
        Kéo: Xoay • Chuột phải: Trượt • Cuộn: Zoom • Click Pallet: Chi tiết
      </div>
    </div>
  );
}
