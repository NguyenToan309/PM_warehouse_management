import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  COLD_WALL_THICKNESS,
  COLD_WALL_X,
  CRANE_AISLES,
  RACK_LENGTH_Z,
  RGV_RAIL_Z,
  ZONE_RECTS,
} from "../layout";
import type { WarehouseMaterialLibrary } from "../materials";

interface ZonesProps {
  materials: WarehouseMaterialLibrary;
  isPlaying: boolean;
  rfidFlashActive: boolean;
}

const LOCAL_FONT = "/fonts/segoeui.ttf";

function InstancedRollerBed({
  x0,
  x1,
  z,
  y = 0.72,
  materials,
}: {
  x0: number;
  x1: number;
  z: number;
  y?: number;
  materials: WarehouseMaterialLibrary;
}) {
  const length = Math.abs(x1 - x0);
  const cx = (x0 + x1) / 2;
  const rollerCount = Math.max(4, Math.floor(length / 0.35));
  const rollerRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!rollerRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rollerCount; i += 1) {
      const rx = Math.min(x0, x1) + ((i + 0.5) / rollerCount) * length;
      dummy.position.set(rx, y, z);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rollerRef.current.setMatrixAt(i, dummy.matrix);
    }
    rollerRef.current.instanceMatrix.needsUpdate = true;
  }, [x0, x1, z, y, length, rollerCount]);

  return (
    <group>
      {/* Side steel rails */}
      <mesh position={[cx, y, z - 0.52]} material={materials.vinamilkNavy} castShadow>
        <boxGeometry args={[length, 0.14, 0.06]} />
      </mesh>
      <mesh position={[cx, y, z + 0.52]} material={materials.vinamilkNavy} castShadow>
        <boxGeometry args={[length, 0.14, 0.06]} />
      </mesh>
      {/* Support legs */}
      {[-length * 0.42, 0, length * 0.42].map((lx) => (
        <mesh key={lx} position={[cx + lx, y / 2, z]} material={materials.galvanizedSteel}>
          <boxGeometry args={[0.08, y, 0.96]} />
        </mesh>
      ))}
      {/* Instanced rollers */}
      <instancedMesh
        ref={rollerRef}
        args={[undefined, undefined, rollerCount]}
        material={materials.galvanizedSteel}
      >
        <cylinderGeometry args={[0.05, 0.05, 0.96, 10]} />
      </instancedMesh>
    </group>
  );
}

function ChillerUnit({
  position,
  isPlaying,
  materials,
}: {
  position: [number, number, number];
  isPlaying: boolean;
  materials: WarehouseMaterialLibrary;
}) {
  const fanRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (fanRef.current && isPlaying) {
      fanRef.current.rotation.z = clock.getElapsedTime() * 8;
    }
  });
  return (
    <group position={position}>
      <mesh material={materials.insulatedPanel} castShadow>
        <boxGeometry args={[1.6, 0.55, 0.75]} />
      </mesh>
      <mesh ref={fanRef} position={[0, 0, 0.4]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.05, 8]} />
        <meshStandardMaterial color="#0284c7" />
      </mesh>
    </group>
  );
}

function DetailedReeferTruck({
  position,
  materials,
}: {
  position: [number, number, number];
  materials: WarehouseMaterialLibrary;
}) {
  return (
    <group position={position}>
      {/* Undercarriage Steel Chassis Frame */}
      <mesh position={[0, 0.48, 3.8]} material={materials.galvanizedSteel}>
        <boxGeometry args={[1.25, 0.18, 8.6]} />
      </mesh>
      {/* Open Rear Container Doors against Loading Dock */}
      <mesh position={[-1.24, 1.85, -0.35]} rotation={[0, -0.35, 0]} material={materials.vinamilkNavy}>
        <boxGeometry args={[0.06, 2.5, 0.95]} />
      </mesh>
      <mesh position={[1.24, 1.85, -0.35]} rotation={[0, 0.35, 0]} material={materials.vinamilkNavy}>
        <boxGeometry args={[0.06, 2.5, 0.95]} />
      </mesh>
      {/* Reefer Insulated Trailer Container (Physical Clearcoat) */}
      <mesh position={[0, 1.85, 3.2]} material={materials.reeferBody} castShadow receiveShadow>
        <boxGeometry args={[2.45, 2.55, 6.4]} />
      </mesh>
      {/* Corporate Navy Accent Stripes */}
      <mesh position={[1.235, 1.9, 3.2]} material={materials.vinamilkNavy}>
        <boxGeometry args={[0.02, 0.48, 6.1]} />
      </mesh>
      <mesh position={[-1.235, 1.9, 3.2]} material={materials.vinamilkNavy}>
        <boxGeometry args={[0.02, 0.48, 6.1]} />
      </mesh>
      {/* Side Livery Text (Offline local font) */}
      <Text
        font={LOCAL_FONT}
        position={[1.255, 1.9, 3.2]}
        rotation={[0, Math.PI / 2, 0]}
        fontSize={0.32}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        VINAMILK COLD CHAIN • 2–6°C
      </Text>
      <Text
        font={LOCAL_FONT}
        position={[-1.255, 1.9, 3.2]}
        rotation={[0, -Math.PI / 2, 0]}
        fontSize={0.32}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        VINAMILK COLD CHAIN • 2–6°C
      </Text>
      {/* Thermo King Cooling Unit on trailer nose (+Z side away from dock) */}
      <mesh position={[0, 2.55, 6.52]} material={materials.galvanizedSteel} castShadow>
        <boxGeometry args={[1.4, 0.85, 0.35]} />
      </mesh>
      {/* Tractor Cab with Roof Deflector, Grille, Front Bumper, Side Mirrors, Headlights */}
      <mesh position={[0, 1.45, 7.55]} material={materials.vinamilkNavy} castShadow>
        <boxGeometry args={[2.28, 1.95, 1.95]} />
      </mesh>
      <mesh position={[0, 2.65, 7.2]} rotation={[0.35, 0, 0]} material={materials.vinamilkNavy}>
        <boxGeometry args={[2.1, 0.45, 1.1]} />
      </mesh>
      <mesh position={[0, 1.78, 8.54]} material={materials.observationGlass}>
        <boxGeometry args={[1.95, 0.75, 0.04]} />
      </mesh>
      <mesh position={[0, 1.0, 8.55]} material={materials.galvanizedSteel}>
        <boxGeometry args={[1.3, 0.6, 0.05]} />
      </mesh>
      <mesh position={[0, 0.46, 8.58]}>
        <boxGeometry args={[2.32, 0.24, 0.16]} />
        <meshStandardMaterial color="#20252B" roughness={0.85} />
      </mesh>
      {[-1.24, 1.24].map((mx) => (
        <mesh key={mx} position={[mx, 1.8, 8.15]} material={materials.galvanizedSteel}>
          <boxGeometry args={[0.14, 0.42, 0.08]} />
        </mesh>
      ))}
      {[-0.82, 0.82].map((hx) => (
        <mesh key={hx} position={[hx, 0.72, 8.55]}>
          <boxGeometry args={[0.28, 0.16, 0.05]} />
          <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={1.6} />
        </mesh>
      ))}
      {/* Chrome Wheels */}
      {[0.9, 2.1, 5.2, 7.6].map((wz) =>
        [-1.12, 1.12].map((wx) => (
          <group key={`${wz}-${wx}`} position={[wx, 0.44, wz]} rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.44, 0.44, 0.28, 16]} />
              <meshStandardMaterial color="#111827" roughness={0.85} />
            </mesh>
            <mesh material={materials.galvanizedSteel}>
              <cylinderGeometry args={[0.24, 0.24, 0.3, 12]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        ))
      )}
    </group>
  );
}

function createLaneStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f2c200";
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = "#334155";
    for (let x = 24; x < 512; x += 64) {
      ctx.fillRect(x, 12, 24, 40);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Full 6-stage I-flow Vinamilk Smart Warehouse architecture per SPEC §3.2.
 */
export function Zones({ materials, isPlaying, rfidFlashActive }: ZonesProps) {
  const laneTex = useMemo(() => createLaneStripeTexture(), []);
  useEffect(() => () => laneTex.dispose(), [laneTex]);

  return (
    <group>
      {/* Horizon Asphalt Ground + Concrete Warehouse Plinth (zero void below floor) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.22, 6]} receiveShadow>
        <planeGeometry args={[280, 280]} />
        <meshStandardMaterial color="#c4ccd4" roughness={0.94} />
      </mesh>
      <mesh position={[-3, -0.11, 7]} material={materials.concreteWall} receiveShadow>
        <boxGeometry args={[48, 0.2, 48]} />
      </mesh>

      {/* Main Epoxy Floor Slabs */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-3, -0.005, 7]} material={materials.epoxyST} receiveShadow>
        <planeGeometry args={[46, 46]} />
      </mesh>
      {/* Cold Zone CL Floor Pad (A01-A04) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[ZONE_RECTS.ASRS_CL.cx, 0.002, ZONE_RECTS.ASRS_CL.cz]}
        material={materials.epoxyCL}
        receiveShadow
      >
        <planeGeometry args={[ZONE_RECTS.ASRS_CL.w, ZONE_RECTS.ASRS_CL.d]} />
      </mesh>

      {/* Operational Zone Floor Pads (RC, QC, PK, PA, SG, SH) */}
      {[ZONE_RECTS.RC, ZONE_RECTS.QC, ZONE_RECTS.PK, ZONE_RECTS.PA, ZONE_RECTS.SG, ZONE_RECTS.SH].map((zr) => (
        <mesh key={zr.code} rotation={[-Math.PI / 2, 0, 0]} position={[zr.cx, 0.003, zr.cz]} receiveShadow>
          <planeGeometry args={[zr.w - 0.15, zr.d - 0.15]} />
          <meshStandardMaterial color={zr.floorColor} roughness={0.38} envMapIntensity={0.5} />
        </mesh>
      ))}

      {/* 5S Safety Lanes */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -3.7]}>
        <planeGeometry args={[42, 0.22]} />
        <meshStandardMaterial map={laneTex} roughness={0.55} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8.5, 0.006, 12.6]}>
        <planeGeometry args={[21, 0.22]} />
        <meshStandardMaterial map={laneTex} roughness={0.55} />
      </mesh>

      {/* Architectural Cutaway Side Wall + Structural H-Columns */}
      <mesh position={[19.5, 5.5, 4.5]} material={materials.insulatedPanel} receiveShadow>
        <boxGeometry args={[0.3, 11.0, 36]} />
      </mesh>
      {[-10, -2, 6, 14, 20].map((wz) => (
        <mesh key={wz} position={[19.25, 5.5, wz]} material={materials.galvanizedSteel} castShadow>
          <boxGeometry args={[0.28, 11.0, 0.28]} />
        </mesh>
      ))}
      <mesh position={[19.34, 10.2, 4.5]} material={materials.vinamilkNavy}>
        <boxGeometry args={[0.06, 0.45, 36]} />
      </mesh>
      <Text
        font={LOCAL_FONT}
        position={[19.3, 9.2, 4.5]}
        rotation={[0, -Math.PI / 2, 0]}
        fontSize={0.95}
        color="#0F4C81"
        anchorX="center"
        anchorY="middle"
      >
        VINAMILK SMART WAREHOUSE • AS/RS 3D BÌNH DƯƠNG
      </Text>

      {/* High-Bay LED Luminaires (aluminum housing + emissive diffuser) */}
      {[1.9, 6.0, 10.8, 14.9].map((lx) => (
        <group key={`led-${lx}`} position={[lx, 10.6, RACK_LENGTH_Z / 2]}>
          <mesh position={[0, 0.05, 0]} material={materials.galvanizedSteel}>
            <boxGeometry args={[0.32, 0.06, 9.7]} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.22, 0.05, 9.5]} />
            <meshStandardMaterial color="#ffffff" emissive="#e0f2fe" emissiveIntensity={2.2} />
          </mesh>
        </group>
      ))}

      {/* Cold Storage Partition Wall at X = 8.40 + Digital 4.0C Sign + Ceiling Evaporators */}
      <mesh position={[COLD_WALL_X, 4.9, 4.2]} material={materials.insulatedPanel}>
        <boxGeometry args={[COLD_WALL_THICKNESS, 9.8, 12.4]} />
      </mesh>
      <mesh position={[COLD_WALL_X, 4.5, 4.2]} material={materials.observationGlass}>
        <boxGeometry args={[0.2, 5.6, 8.6]} />
      </mesh>
      <mesh position={[COLD_WALL_X - 0.1, 2.2, -1.8]} material={materials.orangeBeam}>
        <boxGeometry args={[0.06, 3.6, 1.8]} />
      </mesh>
      <Text
        font={LOCAL_FONT}
        position={[COLD_WALL_X - 0.14, 4.5, -1.8]}
        rotation={[0, -Math.PI / 2, 0]}
        fontSize={0.34}
        color="#0284c7"
        anchorX="center"
        anchorY="middle"
      >
        4.0°C COLD ROOM
      </Text>
      {[1.9, 6.0].map((cx) => (
        <ChillerUnit key={`chiller-${cx}`} position={[cx, 9.5, 9.2]} isPlaying={isPlaying} materials={materials} />
      ))}

      {/* STAGE 1: RC (Receiving Dock + 10m Roller Conveyor + U-shaped RFID Arch) */}
      {[-16.5, -21.0].map((dx) => (
        <mesh key={`dock-rc-${dx}`} position={[dx, 2.0, -14.1]} material={materials.galvanizedSteel}>
          <boxGeometry args={[3.4, 4.0, 0.2]} />
        </mesh>
      ))}
      <InstancedRollerBed x0={-22.5} x1={-12.5} z={-8.8} materials={materials} />
      {/* U-shaped RFID Scan Arch + Active Laser Scan Curtain */}
      <group position={[-15.0, 0, -8.8]}>
        <mesh position={[0, 1.35, -0.7]} material={materials.vinamilkNavy} castShadow>
          <boxGeometry args={[0.2, 2.7, 0.18]} />
        </mesh>
        <mesh position={[0, 1.35, 0.7]} material={materials.vinamilkNavy} castShadow>
          <boxGeometry args={[0.2, 2.7, 0.18]} />
        </mesh>
        <mesh position={[0, 2.65, 0]}>
          <boxGeometry args={[0.3, 0.25, 1.6]} />
          <meshStandardMaterial
            color={rfidFlashActive ? "#22c55e" : "#0ea5e9"}
            emissive={rfidFlashActive ? "#22c55e" : "#0ea5e9"}
            emissiveIntensity={rfidFlashActive ? 3.2 : 1.4}
          />
        </mesh>
        {rfidFlashActive && (
          <mesh position={[0, 1.45, 0]}>
            <planeGeometry args={[0.04, 2.1]} />
            <meshBasicMaterial color="#22d3ee" transparent opacity={0.42} side={THREE.DoubleSide} />
          </mesh>
        )}
      </group>

      {/* STAGE 2: QC Inspection Conveyor + Stretch-Wrapper Turntable */}
      <InstancedRollerBed x0={-12.5} x1={-5.8} z={-8.8} materials={materials} />
      <group position={[-4.5, 0, -8.8]}>
        <mesh position={[0, 0.08, 0]} material={materials.galvanizedSteel} castShadow>
          <cylinderGeometry args={[0.95, 0.95, 0.16, 24]} />
        </mesh>
        <mesh position={[0, 1.3, 1.05]} material={materials.orangeBeam} castShadow>
          <boxGeometry args={[0.18, 2.6, 0.22]} />
        </mesh>
      </group>

      {/* STAGE 3: OF Mezzanine WMS Control Room (y = 3.0) + Red PCCC Cabinet */}
      <group position={[ZONE_RECTS.OF.cx, 0, ZONE_RECTS.OF.cz]}>
        {/* Mezzanine columns & slab */}
        {[-3.6, 3.6].map((mx) =>
          [-2.6, 2.6].map((mz) => (
            <mesh key={`${mx}-${mz}`} position={[mx, 1.5, mz]} material={materials.galvanizedSteel} castShadow>
              <boxGeometry args={[0.22, 3.0, 0.22]} />
            </mesh>
          ))
        )}
        <mesh position={[0, 2.95, 0]} material={materials.concreteWall} receiveShadow>
          <boxGeometry args={[ZONE_RECTS.OF.w, 0.16, ZONE_RECTS.OF.d]} />
        </mesh>
        {/* Glass walls */}
        <mesh position={[0, 4.35, 0]} material={materials.observationGlass}>
          <boxGeometry args={[ZONE_RECTS.OF.w - 0.2, 2.6, ZONE_RECTS.OF.d - 0.2]} />
        </mesh>
        {/* Glowing WMS monitors */}
        {[-1.2, 0, 1.2].map((sx) => (
          <mesh key={sx} position={[sx, 4.15, -0.8]}>
            <boxGeometry args={[0.85, 0.52, 0.06]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.6} />
          </mesh>
        ))}
        {/* Fire Safety PCCC Cabinet at floor level */}
        <mesh position={[3.8, 0.75, -2.5]} castShadow>
          <boxGeometry args={[0.5, 1.5, 0.5]} />
          <meshStandardMaterial color="#dc2626" roughness={0.4} />
        </mesh>
      </group>

      {/* P&D IN and P&D OUT Stations at every Crane Aisle */}
      {CRANE_AISLES.map((a) => (
        <group key={`pd-${a.aisleIndex}`}>
          <mesh position={[a.craneX, 0.2, -1.5]} material={materials.vinamilkNavy} castShadow>
            <boxGeometry args={[1.3, 0.4, 1.5]} />
          </mesh>
          <mesh position={[a.craneX, 0.2, 10.2]} material={materials.vinamilkNavy} castShadow>
            <boxGeometry args={[1.3, 0.4, 1.5]} />
          </mesh>
        </group>
      ))}

      {/* STAGE 5: RGV Dual Electric Rail Track at z = 11.5 */}
      <mesh position={[8.5, 0.06, RGV_RAIL_Z]} material={materials.galvanizedSteel}>
        <boxGeometry args={[19, 0.12, 0.9]} />
      </mesh>
      <mesh position={[8.5, 0.14, RGV_RAIL_Z - 0.35]} material={materials.craneFrame}>
        <boxGeometry args={[19, 0.04, 0.07]} />
      </mesh>
      <mesh position={[8.5, 0.14, RGV_RAIL_Z + 0.35]} material={materials.craneFrame}>
        <boxGeometry args={[19, 0.04, 0.07]} />
      </mesh>

      {/* PK / PA / SG Packing Conveyors & Staging Pads */}
      <InstancedRollerBed x0={0.8} x1={11.5} z={14.5} materials={materials} />
      {[12.8, 14.3, 15.8, 17.3].map((sx) => (
        <mesh key={sx} rotation={[-Math.PI / 2, 0, 0]} position={[sx, 0.008, 15.2]}>
          <planeGeometry args={[1.05, 3.8]} />
          <meshStandardMaterial color="#f59e0b" transparent opacity={0.25} />
        </mesh>
      ))}

      {/* STAGE 6: 3 Dock Bays + 2 Detailed Vinamilk Cold Chain Reefer Trucks */}
      {[3.0, 9.0, 15.0].map((dx) => (
        <group key={`dock-sh-${dx}`} position={[dx, 0, 19.2]}>
          <mesh position={[0, 1.65, 0]} material={materials.vinamilkNavy}>
            <boxGeometry args={[3.1, 3.3, 0.25]} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -0.3]} material={materials.safetyYellow}>
            <planeGeometry args={[3.2, 0.35]} />
          </mesh>
        </group>
      ))}
      <DetailedReeferTruck position={[3.0, 0, 19.6]} materials={materials} />
      <DetailedReeferTruck position={[15.0, 0, 19.6]} materials={materials} />
    </group>
  );
}
