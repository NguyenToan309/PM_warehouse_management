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

/** Subtle offline milk-carton surface texture tinted by instanceColor. */
function createCartonPatchTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f4f6f8";
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(15, 23, 42, 0.22)";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, size - 6, size - 6);

    // Top packing tape seam
    ctx.fillStyle = "rgba(255, 255, 255, 0.48)";
    ctx.fillRect(14, 14, size - 28, 18);

    // Vinamilk lower graphic stripe
    ctx.fillStyle = "rgba(15, 76, 129, 0.2)";
    ctx.fillRect(14, size - 44, size - 28, 22);

    // White shipping/barcode sticker
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(26, 62, 108, 60);
    ctx.fillStyle = "#0f172a";
    for (let b = 0; b < 11; b += 1) {
      ctx.fillRect(34 + b * 8, 72, b % 2 === 0 ? 4 : 2, 36);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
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

  const cartonPatchTex = createCartonPatchTexture();

  // Base white + subtle carton texture so per-instance colors render crisply
  const cargoBoxBase = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: cartonPatchTex,
    roughness: 0.72,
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
      cartonPatchTex.dispose();
      for (const m of all) m.dispose();
    },
  };
}
