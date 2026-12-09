import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Html } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { WarehouseLocation } from "../../types/wms";
import { getCellHexColor, type SceneColorMode } from "../colorModes";
import {
  CARGO_SIZE,
  CELL_LAYOUTS,
  PALLET_SIZE,
  resolveCellLayout,
  type CellLayout,
} from "../layout";
import { createHdpePalletGeometry, createMilkCartonStackGeometry } from "../geometries";
import type { WarehouseMaterialLibrary } from "../materials";

interface PalletsProps {
  locations: WarehouseLocation[];
  selectedLocation: WarehouseLocation | null;
  matchedLocationIds: Set<number>;
  colorMode: SceneColorMode;
  levelFilter: string;
  hiddenCellId?: string | null;
  materials: WarehouseMaterialLibrary;
  onSelectLocation: (loc: WarehouseLocation) => void;
}

/**
 * All 240 warehouse rack slots & dairy pallets rendered via InstancedMesh (SPEC §2.1 & §5.2).
 * Raycast `instanceId` maps deterministically via CELL_LAYOUTS to `WarehouseLocation`.
 */
export function Pallets({
  locations,
  selectedLocation,
  matchedLocationIds,
  colorMode,
  levelFilter,
  hiddenCellId = null,
  materials,
  onSelectLocation,
}: PalletsProps) {
  const palletRef = useRef<THREE.InstancedMesh>(null);
  const cargoRef = useRef<THREE.InstancedMesh>(null);
  const slotPadRef = useRef<THREE.InstancedMesh>(null);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const hdpeGeo = useMemo(() => createHdpePalletGeometry(), []);
  const cartonGeo = useMemo(() => createMilkCartonStackGeometry(), []);

  useEffect(() => {
    return () => {
      hdpeGeo.dispose();
      cartonGeo.dispose();
    };
  }, [hdpeGeo, cartonGeo]);

  const locByIndex = useMemo(() => {
    const arr: Array<WarehouseLocation | undefined> = new Array(CELL_LAYOUTS.length).fill(undefined);
    for (const loc of locations) {
      if (loc.zone_code !== "CL" && loc.zone_code !== "ST") continue;
      const cell = resolveCellLayout(loc);
      if (cell) {
        arr[cell.instanceIndex] = loc;
      }
    }
    return arr;
  }, [locations]);

  useEffect(() => {
    return () => {
      document.body.style.cursor = "auto";
    };
  }, []);

  useLayoutEffect(() => {
    if (!palletRef.current || !cargoRef.current || !slotPadRef.current) return;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < CELL_LAYOUTS.length; i += 1) {
      const cell = CELL_LAYOUTS[i];
      const loc = locByIndex[i];
      const levelVisible = levelFilter === "ALL" || cell.level === levelFilter;
      const isTransferredOut = hiddenCellId !== null && cell.cellId === hiddenCellId;
      const hasCargo = Boolean(loc?.lot) && levelVisible && !isTransferredOut;

      // 1. HDPE Pallet + 2. Dairy Cargo (scaled to 0 if empty or filtered)
      if (hasCargo) {
        dummy.position.set(cell.x, cell.y + PALLET_SIZE.y / 2, cell.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        palletRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(cell.x, cell.y + PALLET_SIZE.y + CARGO_SIZE.y / 2, cell.z);
        dummy.updateMatrix();
        cargoRef.current.setMatrixAt(i, dummy.matrix);

        color.set(getCellHexColor(loc, colorMode));
        cargoRef.current.setColorAt(i, color);
      } else {
        dummy.position.set(cell.x, cell.y, cell.z);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        palletRef.current.setMatrixAt(i, dummy.matrix);
        cargoRef.current.setMatrixAt(i, dummy.matrix);
        color.set("#cfd6dc");
        cargoRef.current.setColorAt(i, color);
      }

      // 3. Clickable Slot Base Pad (visible for empty/locked slots so any slot can be clicked)
      if (levelVisible) {
        dummy.position.set(cell.x, cell.y + 0.015, cell.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        slotPadRef.current.setMatrixAt(i, dummy.matrix);
        color.set(loc?.is_locked ? "#d64545" : loc?.lot ? "#1e78c8" : "#cbd5e1");
        slotPadRef.current.setColorAt(i, color);
      } else {
        dummy.position.set(cell.x, cell.y, cell.z);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        slotPadRef.current.setMatrixAt(i, dummy.matrix);
      }
    }

    palletRef.current.instanceMatrix.needsUpdate = true;
    cargoRef.current.instanceMatrix.needsUpdate = true;
    if (cargoRef.current.instanceColor) cargoRef.current.instanceColor.needsUpdate = true;
    slotPadRef.current.instanceMatrix.needsUpdate = true;
    if (slotPadRef.current.instanceColor) slotPadRef.current.instanceColor.needsUpdate = true;
  }, [locByIndex, colorMode, levelFilter, hiddenCellId]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const loc = locByIndex[e.instanceId];
    if (loc) onSelectLocation(loc);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId !== undefined && locByIndex[e.instanceId]) {
      setHoveredIdx(e.instanceId);
      document.body.style.cursor = "pointer";
    }
  };

  const handlePointerOut = () => {
    setHoveredIdx(null);
    document.body.style.cursor = "auto";
  };

  const selectedCell: CellLayout | undefined = selectedLocation
    ? resolveCellLayout(selectedLocation)
    : undefined;
  const hoveredLoc = hoveredIdx !== null ? locByIndex[hoveredIdx] : undefined;
  const hoveredCell = hoveredIdx !== null ? CELL_LAYOUTS[hoveredIdx] : undefined;

  const matchedCells = useMemo(() => {
    if (matchedLocationIds.size === 0) return [];
    const list: CellLayout[] = [];
    for (let i = 0; i < locByIndex.length; i += 1) {
      const loc = locByIndex[i];
      if (loc && matchedLocationIds.has(loc.id) && (levelFilter === "ALL" || loc.level === levelFilter)) {
        list.push(CELL_LAYOUTS[i]);
      }
    }
    return list;
  }, [locByIndex, matchedLocationIds, levelFilter]);

  return (
    <group>
      {/* 1. Hygienic Blue HDPE Pallet Bases (Detailed Runners & Fork Slots) */}
      <instancedMesh
        ref={palletRef}
        args={[hdpeGeo, materials.hdpePallet, CELL_LAYOUTS.length]}
        castShadow
        receiveShadow
        onClick={handleClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      />

      {/* 2. 2x2x2 Dairy Carton Cargo Stacks */}
      <instancedMesh
        ref={cargoRef}
        args={[cartonGeo, materials.cargoBoxBase, CELL_LAYOUTS.length]}
        castShadow
        receiveShadow
        onClick={handleClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      />

      {/* 3. Subtle Rack Slot Pads (allows clicking empty/locked positions) */}
      <instancedMesh
        ref={slotPadRef}
        args={[undefined, undefined, CELL_LAYOUTS.length]}
        onClick={handleClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      >
        <boxGeometry args={[PALLET_SIZE.x * 0.96, 0.03, PALLET_SIZE.z * 0.96]} />
        <meshStandardMaterial roughness={0.85} transparent opacity={0.35} />
      </instancedMesh>

      {/* Wireframe Highlight for Selected Cell */}
      {selectedCell && (levelFilter === "ALL" || selectedCell.level === levelFilter) && (
        <mesh position={[selectedCell.x, selectedCell.y + 0.72, selectedCell.z]}>
          <boxGeometry args={[1.08, 1.48, 1.32]} />
          <meshBasicMaterial color="#f59e0b" wireframe />
        </mesh>
      )}

      {/* Wireframe Highlights for Search Matches */}
      {matchedCells.map((cell) => (
        <mesh key={`match-${cell.cellId}`} position={[cell.x, cell.y + 0.72, cell.z]}>
          <boxGeometry args={[1.06, 1.46, 1.3]} />
          <meshBasicMaterial color="#0284c7" wireframe />
        </mesh>
      ))}

      {/* At most 2 crisp DOM tooltips (Selected & Hovered) */}
      {selectedLocation && selectedCell && (
        <Html position={[selectedCell.x, selectedCell.y + 1.55, selectedCell.z]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-lg border border-amber-400 bg-slate-900/90 px-2 py-1 text-[10px] font-bold text-white shadow">
            <span className="font-mono text-amber-300">{selectedLocation.location_code}</span>
            {selectedLocation.lot ? ` • ${selectedLocation.lot.sku} (${selectedLocation.lot.qty_units} đv)` : ` • ${selectedLocation.status}`}
          </div>
        </Html>
      )}

      {hoveredLoc && hoveredCell && hoveredLoc.id !== selectedLocation?.id && (
        <Html position={[hoveredCell.x, hoveredCell.y + 1.5, hoveredCell.z]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-900 shadow ring-1 ring-slate-300">
            <span className="font-mono font-bold text-[#0F4C81]">{hoveredLoc.location_code}</span>
            {hoveredLoc.lot ? ` — ${hoveredLoc.lot.sku}` : ` — ${hoveredLoc.status}`}
          </div>
        </Html>
      )}
    </group>
  );
}
