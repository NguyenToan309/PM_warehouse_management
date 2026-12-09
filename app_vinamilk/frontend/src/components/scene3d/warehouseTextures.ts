import * as THREE from "three";

/**
 * Offline procedural texture factory for Vinamilk Smart Warehouse 3D Digital Twin.
 * No external URLs or CDN HDRIs are used so the app runs 100% offline.
 */

export function createEpoxyFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Cleanroom light-grey epoxy base
    ctx.fillStyle = "#e6edf4";
    ctx.fillRect(0, 0, size, size);

    // Subtle epoxy sheen flecks
    for (let i = 0; i < 1800; i += 1) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.28)" : "rgba(148,163,184,0.12)";
      ctx.fillRect(x, y, 2, 2);
    }

    // Concrete slab expansion joints (4x4 grid per tile)
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 2;
    const step = size / 4;
    for (let k = 0; k <= size; k += step) {
      ctx.beginPath();
      ctx.moveTo(k, 0);
      ctx.lineTo(k, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, k);
      ctx.lineTo(size, k);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createCartonTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Neutral off-white base so material.color tints each SKU cleanly
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, size, size);

    const cols = 3;
    const rows = 3;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = c * cellW;
        const y = r * cellH;

        // Slight tonal variation per carton box
        ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(255,255,255,0.9)" : "rgba(226,232,240,0.65)";
        ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);

        // Carton seam border
        ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 3, y + 3, cellW - 6, cellH - 6);

        // Horizontal carton flap / tape strip
        ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
        ctx.fillRect(x + 12, y + cellH * 0.46, cellW - 24, 10);

        // Mini Vinamilk / lot barcode sticker patch on selected cartons
        if ((r + c) % 2 === 0) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x + 18, y + 18, cellW * 0.44, 30);
          ctx.fillStyle = "#0f172a";
          for (let b = 0; b < 8; b += 1) {
            ctx.fillRect(x + 22 + b * 6, y + 22, b % 2 === 0 ? 3 : 2, 18);
          }
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createHazardStripeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#facc15";
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = "#0f172a";
    const stripeW = 32;
    for (let x = -size; x < size * 2; x += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW, 0);
      ctx.lineTo(x + stripeW - size, size);
      ctx.lineTo(x - size, size);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createVinamilkBannerTexture(): THREE.CanvasTexture {
  const width = 1280;
  const height = 200;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, "#0b3b66");
    grad.addColorStop(0.5, "#0F4C81");
    grad.addColorStop(1, "#0284c7");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle top/bottom corporate gold & sky accent bars
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(0, 0, width, 10);
    ctx.fillStyle = "#bae6fd";
    ctx.fillRect(0, height - 10, width, 10);

    // Left badge emblem
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(36, 36, 128, 128, 24);
    ctx.fill();
    ctx.fillStyle = "#0F4C81";
    ctx.font = '900 84px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("V", 100, 104);

    // Main title + subtitle
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = '800 50px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("VINAMILK SMART WAREHOUSE • AS/RS 3D", 196, 82);

    ctx.fillStyle = "#bae6fd";
    ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("KHO THÔNG MINH BÌNH DƯƠNG • SSI SCHAEFER EXYZ • RGV & LGV AUTOMATION", 196, 138);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createLabelTexture(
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
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
