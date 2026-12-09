import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";

export function isPerfHudEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("perf") === "1";
}

/**
 * Zero-rerender performance sampler inside R3F Canvas.
 * Writes directly to the HUD DOM element once every 1000ms.
 */
export function PerfSampler({ hudRef }: { hudRef: React.RefObject<HTMLDivElement> }) {
  const { gl } = useThree();
  const framesRef = useRef(0);
  const lastSampleRef = useRef(typeof performance !== "undefined" ? performance.now() : 0);

  useFrame(() => {
    framesRef.current += 1;
    const now = performance.now();
    const elapsed = now - lastSampleRef.current;
    if (elapsed >= 1000) {
      const fps = Math.round((framesRef.current * 1000) / elapsed);
      const { calls, triangles } = gl.info.render;
      if (hudRef.current) {
        hudRef.current.textContent = `FPS: ${fps} | Calls: ${calls} | Tris: ${Math.round(
          triangles / 1000
        )}k`;
      }
      framesRef.current = 0;
      lastSampleRef.current = now;
    }
  });

  return null;
}

export function PerfHudOverlay({ hudRef }: { hudRef: React.RefObject<HTMLDivElement> }) {
  return (
    <div
      ref={hudRef}
      className="pointer-events-none absolute right-3 top-3 z-20 rounded-lg bg-slate-950/85 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300 shadow"
    >
      FPS: -- | Calls: -- | Tris: --
    </div>
  );
}
