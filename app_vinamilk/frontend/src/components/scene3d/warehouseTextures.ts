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
    ctx.fillStyle = "#edf2f7";
    ctx.fillRect(0, 0, size, size);

    // Subtle micro-speckle for cleanroom epoxy finish
    for (let i = 0; i < 1600; i += 1) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.3)" : "rgba(148,163,184,0.1)";
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle expansion joints
    ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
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
  tex.repeat.set(10, 8);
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
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, size, size);

    const cols = 2;
    const rows = 3;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = c * cellW;
        const y = r * cellH;

        ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(255,255,255,0.92)" : "rgba(241,245,249,0.8)";
        ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);

        // Crisp carton seam border
        ctx.strokeStyle = "rgba(15, 23, 42, 0.24)";
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 3, y + 3, cellW - 6, cellH - 6);

        // Carton top tape & dairy graphic band
        ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
        ctx.fillRect(x + 12, y + 14, cellW - 24, 10);

        ctx.fillStyle = "rgba(15, 76, 129, 0.22)";
        ctx.fillRect(x + 14, y + cellH - 34, cellW - 28, 16);

        // Barcode lot patch
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + 20, y + 36, 86, 44);
        ctx.fillStyle = "#0f172a";
        for (let b = 0; b < 10; b += 1) {
          ctx.fillRect(x + 26 + b * 7, y + 42, b % 2 === 0 ? 4 : 2, 26);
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
  const width = 1400;
  const height = 220;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, "#0b3b66");
    grad.addColorStop(0.55, "#0F4C81");
    grad.addColorStop(1, "#0284c7");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(0, 0, width, 10);
    ctx.fillStyle = "#bae6fd";
    ctx.fillRect(0, height - 10, width, 10);

    // Vinamilk V Emblem
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(40, 40, 140, 140, 28);
    ctx.fill();
    ctx.fillStyle = "#0F4C81";
    ctx.font = '900 92px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("V", 110, 114);

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = '800 54px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("VINAMILK SMART WAREHOUSE • AS/RS 3D", 214, 88);

    ctx.fillStyle = "#bae6fd";
    ctx.font = '600 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("SIÊU NHÀ MÁY BÌNH DƯƠNG  |  SSI SCHAEFER EXYZ • RGV • LGV • COLD CHAIN", 214, 152);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createReeferLiveryTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 384;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, width, height);

    // Vinamilk wave / corporate ribbon
    ctx.fillStyle = "#0F4C81";
    ctx.fillRect(0, 130, width, 108);
    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(0, 238, width, 24);

    // Left badge
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(42, 146, 76, 76, 14);
    ctx.fill();
    ctx.fillStyle = "#0F4C81";
    ctx.font = '900 52px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("V", 80, 186);

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = '800 50px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("VINAMILK COLD CHAIN", 142, 186);

    ctx.fillStyle = "#0F4C81";
    ctx.font = '700 32px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("VẬN CHUYỂN LẠNH CHUẨN 2–6°C • ISO 22000", 142, 315);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createFloorStencilTexture(
  code: string,
  subtitle: string,
  accentColor: string
): THREE.CanvasTexture {
  const width = 640;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    // Painted floor badge border
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.beginPath();
    ctx.roundRect(12, 12, width - 24, height - 24, 24);
    ctx.fill();

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.stroke();

    // Accent bar on left
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(24, 24, 130, height - 48, 16);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = '900 58px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(code, 89, height / 2);

    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a";
    ctx.font = '800 40px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtitle, 178, height / 2);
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
