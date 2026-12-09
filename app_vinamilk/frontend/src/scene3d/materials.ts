import * as THREE from "three";

export interface WarehouseMaterialLibrary {
  epoxyST: THREE.MeshStandardMaterial;
  epoxyCL: THREE.MeshStandardMaterial;
  safetyYellow: THREE.MeshStandardMaterial;
  galvanizedSteel: THREE.MeshStandardMaterial;
  orangeBeam: THREE.MeshStandardMaterial;
  insulatedPanel: THREE.MeshStandardMaterial;
  observationGlass: THREE.MeshStandardMaterial;
  hdpePallet: THREE.MeshStandardMaterial;
  cargoBoxBase: THREE.MeshStandardMaterial;
  shrinkWrap: THREE.MeshStandardMaterial;
  craneFrame: THREE.MeshStandardMaterial;
  craneCarriageYellow: THREE.MeshStandardMaterial;
  reeferBody: THREE.MeshPhysicalMaterial;
  vinamilkNavy: THREE.MeshStandardMaterial;
  concreteWall: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/** Shared offline PBR material library per SPEC §2.4 (created once, shared across instances). */
export function createWarehouseMaterials(): WarehouseMaterialLibrary {
  const epoxyST = new THREE.MeshStandardMaterial({
    color: "#9aa3a6",
    roughness: 0.32,
    metalness: 0.0,
    envMapIntensity: 0.6,
  });

  const epoxyCL = new THREE.MeshStandardMaterial({
    color: "#8fa5b0",
    roughness: 0.3,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });

  const safetyYellow = new THREE.MeshStandardMaterial({
    color: "#f2c200",
    roughness: 0.55,
    metalness: 0.0,
  });

  const galvanizedSteel = new THREE.MeshStandardMaterial({
    color: "#b9c0c6",
    roughness: 0.38,
    metalness: 0.9,
    envMapIntensity: 1.0,
  });

  const orangeBeam = new THREE.MeshStandardMaterial({
    color: "#e8681c",
    roughness: 0.45,
    metalness: 0.15,
  });

  const insulatedPanel = new THREE.MeshStandardMaterial({
    color: "#eef2f5",
    roughness: 0.45,
    metalness: 0.05,
  });

  const observationGlass = new THREE.MeshStandardMaterial({
    color: "#bcd7e6",
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    envMapIntensity: 1.5,
  });

  const hdpePallet = new THREE.MeshStandardMaterial({
    color: "#1f5fa8",
    roughness: 0.65,
    metalness: 0.0,
  });

  // Base white so per-instance colors from InstancedMesh.setColorAt render accurately
  const cargoBoxBase = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.7,
    metalness: 0.0,
    envMapIntensity: 0.5,
  });

  const shrinkWrap = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.2,
    metalness: 0.0,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });

  const craneFrame = new THREE.MeshStandardMaterial({
    color: "#d6dadd",
    roughness: 0.4,
    metalness: 0.6,
    envMapIntensity: 1.0,
  });

  const craneCarriageYellow = new THREE.MeshStandardMaterial({
    color: "#f5b800",
    roughness: 0.4,
    metalness: 0.25,
  });

  const reeferBody = new THREE.MeshPhysicalMaterial({
    color: "#f2f4f6",
    roughness: 0.35,
    metalness: 0.2,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  });

  const vinamilkNavy = new THREE.MeshStandardMaterial({
    color: "#0F4C81",
    roughness: 0.38,
    metalness: 0.25,
  });

  const concreteWall = new THREE.MeshStandardMaterial({
    color: "#a7a39b",
    roughness: 0.9,
    metalness: 0.0,
  });

  const all = [
    epoxyST,
    epoxyCL,
    safetyYellow,
    galvanizedSteel,
    orangeBeam,
    insulatedPanel,
    observationGlass,
    hdpePallet,
    cargoBoxBase,
    shrinkWrap,
    craneFrame,
    craneCarriageYellow,
    reeferBody,
    vinamilkNavy,
    concreteWall,
  ];

  return {
    epoxyST,
    epoxyCL,
    safetyYellow,
    galvanizedSteel,
    orangeBeam,
    insulatedPanel,
    observationGlass,
    hdpePallet,
    cargoBoxBase,
    shrinkWrap,
    craneFrame,
    craneCarriageYellow,
    reeferBody,
    vinamilkNavy,
    concreteWall,
    dispose: () => {
      for (const m of all) m.dispose();
    },
  };
}
