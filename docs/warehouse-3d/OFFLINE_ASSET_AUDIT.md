# Offline Asset Audit — Vinamilk Smart Warehouse 3D Digital Twin

| Asset / Resource | Path / Source | Origin / License | Size / Budget | Loading Mechanism | Offline Status |
|---|---|---|---|---|---|
| **Segoe UI Vietnamese Font** | `app_vinamilk/frontend/public/fonts/segoeui.ttf` | Local Windows system font copy (`C:\Windows\Fonts\segoeui.ttf`) for academic offline demo | `960,076` bytes (`0.92 MB`) | `@react-three/drei` `<Text font="/fonts/segoeui.ttf">` (troika SDF atlas) | 100% Local HTTP (`http://127.0.0.1:8001/fonts/segoeui.ttf`) |
| **Environment Reflection Map** | Procedural `<Environment resolution={256} frames={1}>` (`Lighting.tsx`) | Built in-code via `<Lightformer>` (6 LED strips + cool/warm panels) | `0 KB` external | R3F GPU render once on mount | 100% Procedural Offline (no HDRI URL) |
| **Carton & 5S Lane Textures** | `materials.ts` & `Zones.tsx` (`CanvasTexture`) | Procedural HTML5 Canvas2D (`SRGBColorSpace`) | `< 256 KB` GPU RAM | Created once via `useMemo` & disposed on unmount | 100% Procedural Offline |
| **HDPE Pallet & Carton Geometries** | `geometries.ts` (`BufferGeometryUtils.mergeGeometries`) | Procedural metric multi-part geometry | Single merged buffer per type | Shared across `InstancedMesh` (240 cells) | 100% Procedural Offline |
| **Post-processing Stack** | `@react-three/postprocessing@2.19.1` (`N8AO`, `Bloom`, `SMAA`, `ToneMapping`) | Installed locally in `node_modules` & bundled by Vite | Bundled in `dist/assets/` | ES module local bundle | 100% Local Offline |

## External Network Verification
- Static source scan (`index.html`, `src/`): `0` matches for `fonts.googleapis`, `gstatic`, `unpkg`, `jsdelivr`, `githack`.
- All 3D scene rendering, Vietnamese signage (`KHU MÁT CL`, `ĐÓNG GÓI`, `XUẤT CONT LẠNH`), lighting reflections, and 6-stage flows operate without Internet connectivity.
