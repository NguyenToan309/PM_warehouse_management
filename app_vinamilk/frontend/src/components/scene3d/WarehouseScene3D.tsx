import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { WarehouseLocation } from "../../types/wms";
import {
  CAMERA_PRESETS,
  CARGO_SIZE,
  PALLET_SIZE,
  resolveCellLayout,
  type CameraPreset,
} from "../../scene3d/layout";
import { createWarehouseMaterials, type WarehouseMaterialLibrary } from "../../scene3d/materials";
import { createHdpePalletGeometry, createMilkCartonStackGeometry } from "../../scene3d/geometries";
import {
  createFlowJob,
  evaluateFlowPose,
  STAGE_LABELS_VI,
  stepFlowJob,
  type FlowJob,
  type FlowPose,
  type FlowStage,
} from "../../scene3d/flow/flowMachine";
import { Cranes } from "../../scene3d/components/Cranes";
import { Effects, type QualityPreset } from "../../scene3d/components/Effects";
import { Labels } from "../../scene3d/components/Labels";
import { Lgv } from "../../scene3d/components/Lgv";
import { Lighting } from "../../scene3d/components/Lighting";
import { Pallets } from "../../scene3d/components/Pallets";
import { isPerfHudEnabled, PerfHudOverlay, PerfSampler } from "../../scene3d/components/PerfHud";
import { Racks } from "../../scene3d/components/Racks";
import { Rgv } from "../../scene3d/components/Rgv";
import { Zones } from "../../scene3d/components/Zones";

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

function FlowPalletActor({
  demoTask,
  isPlaying,
  speed,
  materials,
  activeFlowPoseRef,
  onStageChange,
}: {
  demoTask: DemoTask | null;
  isPlaying: boolean;
  speed: number;
  materials: WarehouseMaterialLibrary;
  activeFlowPoseRef: React.MutableRefObject<FlowPose | null>;
  onStageChange: (stage: FlowStage | null, rfidFlash: boolean) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const wrapRef = useRef<THREE.Mesh>(null);
  const jobRef = useRef<FlowJob | null>(null);
  const lastStageRef = useRef<FlowStage | null>(null);
  const lastRfidRef = useRef(false);

  const hdpeGeo = useMemo(() => createHdpePalletGeometry(), []);
  const cartonGeo = useMemo(() => createMilkCartonStackGeometry(), []);
  useEffect(() => {
    return () => {
      hdpeGeo.dispose();
      cartonGeo.dispose();
    };
  }, [hdpeGeo, cartonGeo]);

  useEffect(() => {
    if (!demoTask) {
      jobRef.current = null;
      activeFlowPoseRef.current = null;
      lastStageRef.current = null;
      lastRfidRef.current = false;
      onStageChange(null, false);
      return;
    }
    const targetCellId = demoTask.targetLocation
      ? resolveCellLayout(demoTask.targetLocation)?.cellId || "A01-B01-L1"
      : "A01-B01-L1";
    const created = createFlowJob(String(demoTask.startedAt), demoTask.type, targetCellId);
    jobRef.current = created;
    lastStageRef.current = created.stage;
    onStageChange(created.stage, false);
  }, [demoTask, activeFlowPoseRef, onStageChange]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    if (!jobRef.current || !grp) {
      if (grp) grp.visible = false;
      return;
    }

    if (isPlaying) {
      jobRef.current = stepFlowJob(jobRef.current, Math.min(delta, 0.1), speed);
    }

    const pose = evaluateFlowPose(jobRef.current);
    activeFlowPoseRef.current = pose;

    grp.visible = pose.visible;
    grp.position.set(pose.position[0], pose.position[1], pose.position[2]);

    if (wrapRef.current) {
      wrapRef.current.visible = pose.wrapScaleY > 0.02;
      wrapRef.current.scale.set(1, Math.max(0.02, pose.wrapScaleY), 1);
    }

    if (lastStageRef.current !== jobRef.current.stage || lastRfidRef.current !== pose.rfidFlash) {
      lastStageRef.current = jobRef.current.stage;
      lastRfidRef.current = pose.rfidFlash;
      onStageChange(jobRef.current.stage, pose.rfidFlash);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh
        position={[0, PALLET_SIZE.y / 2, 0]}
        geometry={hdpeGeo}
        material={materials.hdpePallet}
        castShadow
      />
      <mesh position={[0, PALLET_SIZE.y + CARGO_SIZE.y / 2, 0]} geometry={cartonGeo} castShadow>
        <meshStandardMaterial color="#1e78c8" roughness={0.68} />
      </mesh>
      <mesh
        ref={wrapRef}
        position={[0, PALLET_SIZE.y + CARGO_SIZE.y / 2, 0]}
        material={materials.shrinkWrap}
      >
        <boxGeometry args={[CARGO_SIZE.x + 0.04, CARGO_SIZE.y + 0.04, CARGO_SIZE.z + 0.04]} />
      </mesh>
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
  const { camera, invalidate } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const desiredTarget = useRef<THREE.Vector3 | null>(null);
  const desiredPosition = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    if (!focusLocation) return;
    const cell = resolveCellLayout(focusLocation);
    const tx = cell ? cell.x : focusLocation.pos_x;
    const ty = cell ? cell.y + 0.7 : focusLocation.pos_y + 0.7;
    const tz = cell ? cell.z : focusLocation.pos_z;
    const camX = cell ? (cell.sideFromCrane < 0 ? cell.craneX + 0.3 : cell.craneX - 0.3) : tx;
    desiredTarget.current = new THREE.Vector3(tx, ty, tz);
    desiredPosition.current = new THREE.Vector3(camX, ty + 2.5, tz - 6.0);
    invalidate();
  }, [focusLocation, invalidate]);

  useEffect(() => {
    if (presetNonce > 0) {
      desiredTarget.current = new THREE.Vector3(...activePreset.target);
      desiredPosition.current = new THREE.Vector3(...activePreset.position);
      invalidate();
    }
  }, [activePreset, presetNonce, invalidate]);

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
      invalidate();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={CAMERA_PRESETS[0].target}
      enableDamping
      dampingFactor={0.08}
      minDistance={5}
      maxDistance={85}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onChange={() => invalidate()}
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
  const [qualityMode, setQualityMode] = useState<"AUTO" | QualityPreset>("AUTO");
  const [autoQuality, setAutoQuality] = useState<QualityPreset>("HIGH");
  const [activeStage, setActiveStage] = useState<FlowStage | null>(null);
  const [rfidFlash, setRfidFlash] = useState(false);

  const hudRef = useRef<HTMLDivElement>(null);
  const showPerf = useMemo(() => isPerfHudEnabled(), []);
  const activeFlowPoseRef = useRef<FlowPose | null>(null);

  const materials = useMemo(() => createWarehouseMaterials(), []);
  useEffect(() => () => materials.dispose(), [materials]);

  const effectiveQuality: QualityPreset = qualityMode === "AUTO" ? autoQuality : qualityMode;
  const dpr: [number, number] =
    effectiveQuality === "HIGH" ? [1, 1.5] : effectiveQuality === "MEDIUM" ? [1, 1.25] : [1, 1];
  const shadowMapSize: 1024 | 2048 = effectiveQuality === "HIGH" ? 2048 : 1024;

  const activeFlowCellId = useMemo(() => {
    if (!demoTask?.targetLocation) return demoTask ? "A01-B01-L1" : null;
    return resolveCellLayout(demoTask.targetLocation)?.cellId ?? null;
  }, [demoTask]);

  const activeFlowAisleIdx = useMemo(() => {
    if (!demoTask?.targetLocation) return demoTask ? 0 : null;
    return resolveCellLayout(demoTask.targetLocation)?.craneAisleIndex ?? 0;
  }, [demoTask]);

  const hiddenCellId =
    demoTask && activeStage && activeStage !== "STORED" && activeStage !== "SHIPPED"
      ? activeFlowCellId
      : null;

  return (
    <div className="relative h-[650px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-[#d8e4f0] shadow-sm">
      <Canvas
        dpr={dpr}
        shadows
        frameloop={isPlaying || demoTask ? "always" : "demand"}
        gl={{
          antialias: false,
          powerPreference: "high-performance",
          stencil: false,
          toneMapping: THREE.NoToneMapping,
        }}
        camera={{ fov: 40, near: 0.5, far: 400, position: CAMERA_PRESETS[0].position }}
      >
        <color attach="background" args={["#d8e4f0"]} />
        <fog attach="fog" args={["#d8e4f0", 85, 190]} />

        <PerformanceMonitor
          onDecline={() => {
            if (qualityMode === "AUTO") {
              setAutoQuality((q) => (q === "HIGH" ? "MEDIUM" : "LOW"));
            }
          }}
          onIncline={() => {
            if (qualityMode === "AUTO") {
              setAutoQuality((q) => (q === "LOW" ? "MEDIUM" : "HIGH"));
            }
          }}
        />

        <Suspense fallback={null}>
          <Lighting shadowMapSize={shadowMapSize} bakeStaticShadows />

          <Zones materials={materials} isPlaying={isPlaying} rfidFlashActive={rfidFlash} />
          <Racks materials={materials} />
          <Pallets
            locations={locations}
            selectedLocation={selectedLocation}
            matchedLocationIds={matchedLocationIds}
            colorMode={colorMode}
            levelFilter={levelFilter}
            hiddenCellId={hiddenCellId}
            materials={materials}
            onSelectLocation={onSelectLocation}
          />
          <Labels showLabels={showLabels} levelFilter={levelFilter} />

          <Cranes
            materials={materials}
            isPlaying={isPlaying}
            speed={speed}
            demoTask={demoTask}
            activeFlowPoseRef={activeFlowPoseRef}
            activeFlowCellAisleIndex={activeFlowAisleIdx}
          />
          <Rgv
            materials={materials}
            isPlaying={isPlaying}
            speed={speed}
            activeFlowPoseRef={activeFlowPoseRef}
          />
          <Lgv
            materials={materials}
            isPlaying={isPlaying}
            speed={speed}
            activeFlowPoseRef={activeFlowPoseRef}
          />

          <FlowPalletActor
            demoTask={demoTask}
            isPlaying={isPlaying}
            speed={speed}
            materials={materials}
            activeFlowPoseRef={activeFlowPoseRef}
            onStageChange={(st, flash) => {
              setActiveStage(st);
              setRfidFlash(flash);
            }}
          />

          <Effects quality={effectiveQuality} />
        </Suspense>

        {showPerf && <PerfSampler hudRef={hudRef} />}

        <CameraController
          focusLocation={focusLocation}
          activePreset={activePreset}
          presetNonce={presetNonce}
        />
      </Canvas>

      {/* Top-Left Camera Presets + Quality Switcher */}
      <div className="absolute left-3 top-3 flex max-w-[94%] flex-wrap items-center gap-1.5 rounded-xl border border-white/70 bg-white/90 p-1.5 shadow-sm backdrop-blur-sm">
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

        <select
          aria-label="Chất lượng đồ họa 3D"
          value={qualityMode}
          onChange={(e) => setQualityMode(e.target.value as "AUTO" | QualityPreset)}
          className="ml-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700"
        >
          <option value="AUTO">Đồ họa: AUTO ({effectiveQuality})</option>
          <option value="HIGH">Đồ họa: CAO (N8AO + Bloom)</option>
          <option value="MEDIUM">Đồ họa: TRUNG BÌNH</option>
          <option value="LOW">Đồ họa: THẤP (iGPU)</option>
        </select>
      </div>

      {/* Live 6-Stage Flow Telemetry Pill during Demo Nhập / Demo Xuất */}
      {activeStage && (
        <div className="pointer-events-none absolute left-3 top-16 rounded-xl border border-sky-300 bg-[#0F4C81]/95 px-3 py-1.5 text-xs font-bold text-white shadow-md backdrop-blur-xs">
          Luồng vận hành 6 khâu: {STAGE_LABELS_VI[activeStage]}
        </div>
      )}

      {showPerf && <PerfHudOverlay hudRef={hudRef} />}

      {/* Bottom-Left Dynamic Legend Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2.5 rounded-xl bg-slate-900/85 px-3 py-2 text-[11px] text-white backdrop-blur-xs">
        {colorMode === "ABC" ? (
          <>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#d64545]" /> Nhóm A (80% GT)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#f0a020]" /> Nhóm B (15% GT)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#2e9e5b]" /> Nhóm C (5% GT)</span>
          </>
        ) : colorMode === "TEMP" ? (
          <>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#0ea5e9]" /> Kho Mát CL (2–6°C)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#4f46e5]" /> Kho Thường ST (18–25°C)</span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#1e78c8]" /> Đang dùng</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#193b8c]" /> Đầy</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#f0a020]" /> Cận hạn</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#d64545]" /> Hết hạn</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#64748b]" /> Khóa</span>
          </>
        )}
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#f5b800]" /> Exyz Crane / RGV / LGV</span>
      </div>

      {/* Bottom-Right Interaction Hint */}
      <div className="pointer-events-none absolute bottom-3 right-3 hidden rounded-xl bg-white/90 px-3 py-1.5 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-xs sm:block">
        Kéo: Xoay • Chuột phải: Trượt • Cuộn: Zoom • Click Pallet: Chi tiết
      </div>
    </div>
  );
}
