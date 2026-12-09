import { useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { SCENE_LABELS, type SceneLabelItem } from "../labels";

const LOCAL_FONT_URL = "/fonts/segoeui.ttf";
const WAREHOUSE_CENTER = new THREE.Vector3(8.4, 3.0, 4.2);

interface LabelsProps {
  showLabels: boolean;
  levelFilter: string;
}

function LabelText({ item }: { item: SceneLabelItem }) {
  return (
    <Text
      font={LOCAL_FONT_URL}
      position={item.position}
      rotation={item.rotation}
      fontSize={item.fontSize}
      maxWidth={item.maxWidth}
      color={item.color}
      anchorX="center"
      anchorY="middle"
      outlineWidth={item.fontSize * 0.06}
      outlineColor="#ffffff"
    >
      {item.text}
    </Text>
  );
}

/**
 * Offline SDF Vietnamese labels with 10-frame-throttled distance LOD (SPEC §3.3).
 * Never runs setState inside useFrame; toggles .visible directly on detail group.
 */
export function Labels({ showLabels, levelFilter }: LabelsProps) {
  const { camera } = useThree();
  const detailGroupRef = useRef<THREE.Group>(null);
  const frameCounterRef = useRef(0);

  const { zoneLabels, aisleLabels, detailLabels } = useMemo(() => {
    const zones: SceneLabelItem[] = [];
    const aisles: SceneLabelItem[] = [];
    const details: SceneLabelItem[] = [];
    for (const item of SCENE_LABELS) {
      if (item.kind === "ZONE") zones.push(item);
      else if (item.kind === "AISLE") aisles.push(item);
      else details.push(item);
    }
    return { zoneLabels: zones, aisleLabels: aisles, detailLabels: details };
  }, []);

  useFrame(() => {
    if (!detailGroupRef.current) return;
    frameCounterRef.current += 1;
    if (frameCounterRef.current % 10 !== 0) return;

    const dist = camera.position.distanceTo(WAREHOUSE_CENTER);
    detailGroupRef.current.visible = showLabels && dist <= 38;
  });

  return (
    <group>
      {/* Floor/Mezzanine operational zone labels (always visible) */}
      {zoneLabels.map((item) => (
        <LabelText key={item.id} item={item} />
      ))}

      {/* Aisle header labels (when showLabels enabled) */}
      {showLabels && aisleLabels.map((item) => <LabelText key={item.id} item={item} />)}

      {/* Bay & Level detail labels (LOD-gated when distance <= 38m + filtered by levelFilter) */}
      <group ref={detailGroupRef} visible={showLabels}>
        {detailLabels
          .filter((item) => item.kind !== "LEVEL" || levelFilter === "ALL" || item.levelCode === levelFilter)
          .map((item) => (
            <LabelText key={item.id} item={item} />
          ))}
      </group>
    </group>
  );
}
