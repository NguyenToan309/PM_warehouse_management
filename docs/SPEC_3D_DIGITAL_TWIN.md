# SPEC — Nâng cấp đồ họa 3D `WarehouseScene3D` (Vinamilk Digital Twin)

| Mục | Giá trị |
|---|---|
| Version | **v1.0 (approved)** — Gate 0 approved by Toàn (2026-12-09) |
| Phase HG-SDAVC | EXECUTION (Batch 1: M0–M2) |
| Phạm vi | Chỉ `app_vinamilk/frontend` (3D scene + assets). **Không** đổi backend, DB, API, props contract của `WarehouseScene3D` |
| Runtime | React 18 · TypeScript 5.6 strict · Vite 6 · three `^0.169.0` · R3F `^8.17.10` · drei `^9.114.3` |
| Ràng buộc cứng | 100% offline · ≥ 60 FPS trên iGPU văn phòng · giữ nguyên toàn bộ tương tác hiện có |

Quy ước nhãn: **[ĐÃ XÁC MINH]** = đã kiểm bằng `npm view`/tài liệu chính thức ngày 2026-12-09 · **[CHƯA XÁC MINH]** = agent phải kiểm và dán output thật trước khi dùng.

---

## 0. Quyết định cần Toàn duyệt (trước khi code)

| ID | Loại | Nội dung | Đề xuất |
|---|---|---|---|
| D1-1 | D1 – kiến trúc/bố cục | Luồng mặt bằng | **ĐÃ DUYỆT**: **I-flow** (nhập ở đầu trước, xuất ở đầu sau kho kệ). Xem §3.2 |
| D1-2 | D1 – scope | Cấp độ tính năng nộp đồ án | **ĐÃ DUYỆT**: Triển khai toàn bộ theo SPEC (M0–M5, M7–M8; M6 sử dụng asset tối ưu hoặc procedural chất lượng cao) |
| D2-1 | D2 – dependency | Thêm `@react-three/postprocessing@2.19.1` + `postprocessing@~6.39.6` | **ĐÃ DUYỆT** |
| D2-2 | D2 – dependency (dev) | Thêm `vitest`, `@gltf-transform/cli`, (tùy chọn) `r3f-perf@7.2.3`, `leva@0.9.36` | **ĐÃ DUYỆT** |
| D2-3 | D2 – cấu trúc module | Tách `scene3d/` thành các module thuần (layout, materials, labels, flow) + component | **ĐÃ DUYỆT** |

---

## 1. Stack công nghệ

### 1.1 Giữ R3F + drei (không đổi engine)

| Phương án | Ưu | Nhược với đồ án | Kết luận |
|---|---|---|---|
| **R3F 8 + drei 9 (hiện tại)** | Giữ nguyên state React, tương tác, Tailwind UI; drei đã có sẵn `Environment`, `Lightformer`, `CameraControls`, `Text`, `BakeShadows`, `PerformanceMonitor`, `Bvh` | Phải tự kỷ luật hiệu năng (instancing, ít re-render) | **Chọn** |
| Babylon.js | PBR, Inspector, glow/SSAO tích hợp sẵn, chất lượng mặc định cao | Viết lại 100% scene + tương tác; mất tích hợp React | Không đáng với deadline |
| PlayCanvas | Editor mạnh, hiệu năng tốt | Quy trình xoay quanh editor online → mâu thuẫn ràng buộc offline khi phát triển; viết lại | Loại |
| Three.js thuần | Kiểm soát tối đa | Mất declarative React, phải tự đồng bộ state ↔ scene | Loại |

Nguyên nhân "trông như đồ chơi" **không phải do engine** mà do: thiếu environment map (kim loại không có gì để phản chiếu), thiếu AO, tone mapping/color space sai cho `CanvasTexture`, tỷ lệ kiến trúc sai, vật liệu đồng nhất, không có chi tiết hình học (bevel, giằng chéo, tấm ốp).

### 1.2 Thư viện thêm — phiên bản đã kiểm tương thích

| Gói | Phiên bản ghim | Vai trò | Trạng thái |
|---|---|---|---|
| `@react-three/postprocessing` | **2.19.1** (KHÔNG dùng 3.x) | N8AO, Bloom, SMAA, Vignette, ToneMapping | [ĐÃ XÁC MINH] 2.19.1 peer `react ^18`, `@react-three/fiber ^8`; bản 3.x bỏ React 18, chỉ hỗ trợ React 19/R3F 9 |
| `postprocessing` | **~6.39.6** | Core effect (peer) | [ĐÃ XÁC MINH] peer `three >=0.168.0 <0.188.0` → hợp với 0.169 |
| `vitest` (dev) | bản mới nhất tương thích Vite 6 | Unit test module thuần TS | [CHƯA XÁC MINH] chạy `npm view vitest peerDependencies` trước khi cài |
| `@gltf-transform/cli` (dev) | 4.5.1 | Tối ưu GLB | [ĐÃ XÁC MINH] có các cờ `--compress`, `--texture-compress`, `--texture-size`, `--simplify`, `--instance`, `--join`, `--palette` |
| `r3f-perf` (dev, tùy chọn) | 7.2.3 | HUD FPS/draw calls/GPU | [ĐÃ XÁC MINH] peer `@react-three/fiber >=8` |
| `leva` (dev, tùy chọn) | 0.9.36 | Tinh chỉnh ánh sáng/vật liệu lúc dev; **tắt trong build demo** | [ĐÃ XÁC MINH] peer `react >=16.8` |

**Không cần cài thêm** (đã có trong drei 9.114.3 — [ĐÃ XÁC MINH] qua `dependencies`): `camera-controls`, `maath`, `three-mesh-bvh`, `troika-three-text` (^0.49), `three-stdlib`, `stats-gl`.

**Không dùng**: `three-bvh-csg` (CSG không cần cho hình học kho, tốn CPU), `MeshTransmissionMaterial`/`transmission` (quá nặng cho iGPU), drei `Environment preset=…` (tải HDRI từ mạng — xem §1.3).

### 1.3 Bẫy offline bắt buộc xử lý

| Thành phần | Hành vi mặc định | Cách xử lý |
|---|---|---|
| drei `<Text>` (troika) | Không truyền `font` → tải Roboto từ Google Fonts CDN | Luôn truyền `font="/fonts/<font>.ttf"` đặt trong `public/fonts/`; font phải có glyph tiếng Việt. Dùng `.ttf`/`.woff` (định dạng `woff2` [CHƯA XÁC MINH] với troika 0.49) |
| `useGLTF` + Draco | Decoder tải từ `https://www.gstatic.com/draco/v1/decoders/` | Ưu tiên nén **meshopt** (không cần file decoder rời). Nếu dùng Draco: copy `node_modules/three/examples/jsm/libs/draco/gltf/*` → `public/draco/`, gọi `useGLTF.setDecoderPath('/draco/')` một lần ở module scope |
| drei `<Environment preset|files=URL>` | `preset` tải HDRI từ CDN [CHƯA XÁC MINH URL cụ thể, nhưng không cần dùng] | Chỉ dùng `<Environment>` với children `<Lightformer>` (render procedural, không file) |
| KTX2 texture | Cần basis transcoder | Không dùng KTX2; dùng `--texture-compress webp` |
| Font CSS/Google Fonts trong `index.html` | Có thể đang link online | Agent `rg -n "fonts.googleapis|gstatic|unpkg|jsdelivr|githack" app_vinamilk/frontend/{index.html,src}` và loại bỏ |

Bằng chứng offline cuối cùng = **test Network khi ngắt mạng** (§5.3), không phải grep (bundle có thể chứa URL mặc định của thư viện dù không gọi tới).

---

## 2. Chiến lược dựng hình

### 2.1 Phân loại: procedural instanced vs GLB

| Đối tượng | Cách dựng | Lý do |
|---|---|---|
| Khung kệ (cột đứng, dầm, giằng chéo, tấm đế) | `InstancedMesh` procedural, 1 geometry + 1 material mỗi loại | Lặp hàng trăm lần, cần kích thước chính xác theo layout; ~5 draw call cho toàn bộ khung |
| 240 pallet + thùng hàng | **1 `InstancedMesh` pallet + 1 `InstancedMesh` khối thùng**, màu qua `setColorAt` | Click trả về `instanceId` → map `cellId`; đổi STATUS/ABC/TEMP chỉ cập nhật `instanceColor`, không re-render React |
| Sàn epoxy, vạch kẻ, tường, tấm panel kho lạnh, mái | Procedural (`planeGeometry`/`boxGeometry`), texture vạch kẻ tự vẽ bằng `CanvasTexture` 1 lần (đặt `colorSpace = SRGBColorSpace`) | Đơn giản, nhẹ |
| Stacker Crane Exyz (×4) | **Procedural** (cột mast + bàn nâng + càng telescopic) | Cần điều khiển 3 trục độc lập (Z chạy, Y nâng, X duỗi càng) chính xác theo cell; GLB không giúp gì |
| Ray RGV, xe RGV | Procedural (ray = instanced; xe = 1 group) | Hình học đơn giản |
| Băng chuyền con lăn | Procedural, con lăn = `InstancedMesh` cylinder; chuyển động = trượt UV/offset hoặc di chuyển pallet, không xoay từng con lăn | Rẻ |
| Cổng RFID, máy quấn màng | Procedural (khung + panel emissive nhẹ) | |
| **Container lạnh + đầu kéo** | **GLB** | Hình dáng hữu cơ (cabin, bánh, cụm máy lạnh) khó dựng tay |
| **LGV / xe nâng tự hành** | **GLB** (hoặc procedural nếu không tìm được model hợp lệ) | |
| Người vận hành (tùy chọn) | GLB low-poly, ≤ 3 instance | Tạo tỷ lệ con người — rất quan trọng để cảnh "thật" |

### 2.2 Nguồn GLB hợp pháp

- Ưu tiên giấy phép **CC0**: Kenney (kenney.nl), Quaternius, Poly Pizza (lọc từng model — site có lẫn CC-BY), Sketchfab bộ lọc "Downloadable + CC0".
- Tên model cụ thể: **[CHƯA XÁC MINH]** — agent không được bịa; phải ghi URL trang model + giấy phép đọc được.
- Mọi asset ghi vào `app_vinamilk/frontend/public/models/ASSETS_LICENSE.md`: tên file, URL gốc, tác giả, giấy phép, ngày tải, sửa đổi đã làm. CC-BY thì phải ghi công trong slide/README.
- Logo/nhận diện: livery container dùng chữ "VINAMILK" dựng bằng `<Text>` hoặc màu sắc, không nhúng file logo lấy từ web.

### 2.3 Pipeline tối ưu GLB

```bash
# chạy trong app_vinamilk/frontend, file gốc để ở assets_src/ (không commit nếu > vài MB)
npx gltf-transform inspect assets_src/truck.glb              # ghi lại tris/textures trước tối ưu
npx gltf-transform optimize assets_src/truck.glb public/models/truck.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 \
  --simplify true --simplify-ratio 0.5 --join true --instance true
npx gltf-transform inspect public/models/truck.glb           # dán output vào báo cáo
npx gltfjsx public/models/truck.glb --types --output src/scene3d/models/Truck.tsx   # tùy chọn
```

Ngân sách mỗi GLB: ≤ 1.5 MB, ≤ 30k tam giác, ≤ 3 material, texture ≤ 1024². Tổng GLB ≤ 6 MB. `useGLTF.preload('/models/truck.glb')` ở module scope; bọc trong `<Suspense fallback={null}>`.

### 2.4 Pipeline Lighting · Material · Environment (offline)

**Canvas**

```tsx
<Canvas
  dpr={[1, 1.5]}                       // giới hạn DPR cho iGPU
  shadows                              // PCFSoft mặc định của R3F
  frameloop={animRunning ? 'always' : 'demand'}
  gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
  camera={{ fov: 40, near: 0.5, far: 400, position: [-28, 22, -26] }}
>
```

- `antialias: false` vì AA do SMAA trong composer đảm nhận (MSAA + composer trên iGPU tốn gấp đôi).
- Tone mapping: dùng `ACESFilmicToneMapping` (hoặc `AgXToneMapping`, có từ r160+), exposure ~1.0. Cách R3F 8 + postprocessing 6.39 xử lý tone mapping khi có `EffectComposer` (renderer hay effect `ToneMapping` áp dụng) **[CHƯA XÁC MINH]** → M2 agent phải đặt 2 ảnh chụp A/B và chọn cấu hình không bị tone map 2 lần (ảnh bị bạc màu/tối bất thường).
- Mọi `CanvasTexture` hiển thị màu: `texture.colorSpace = THREE.SRGBColorSpace`. Texture dữ liệu (roughness/normal): để mặc định (NoColorSpace).

**Environment procedural (tạo phản chiếu cho thép/kính/sơn xe, không file `.hdr`)**

```tsx
<Environment resolution={256} frames={1} background={false}>
  {/* dải đèn LED high-bay trên trần: 6 hàng chạy dọc kho */}
  {[-12, -6, 0, 6, 12, 18].map((x) => (
    <Lightformer key={x} form="rect" intensity={3} color="#f4f7ff"
      position={[x, 14, 4]} rotation-x={Math.PI / 2} scale={[1.2, 40, 1]} />
  ))}
  {/* panel lạnh phía khu CL, panel ấm phía cửa nhập/xuất */}
  <Lightformer form="rect" intensity={1.2} color="#cfe6ff" position={[-30, 6, 4]} rotation-y={Math.PI / 2} scale={[30, 8, 1]} />
  <Lightformer form="rect" intensity={1.0} color="#ffe2c0" position={[30, 6, 4]}  rotation-y={-Math.PI / 2} scale={[30, 8, 1]} />
  <Lightformer form="ring" intensity={0.6} color="#ffffff" position={[0, 30, 0]} scale={12} />
</Environment>
```

`frames={1}` → cube map chỉ render 1 lần lúc khởi tạo, chi phí runtime ≈ 0.

**Đèn trực tiếp**

- 1 `hemisphereLight` (sky `#dfe8f2`, ground `#5a5f63`, intensity 0.35).
- 1 `directionalLight` duy nhất đổ bóng: `shadow-mapSize={[2048, 2048]}`, shadow camera ôm vừa khu kho (left/right/top/bottom theo bbox layout + 2 m), `shadow-bias={-0.0004}`, `shadow-normalBias={0.02}`.
- Bóng tĩnh (kệ, tường, máy móc cố định): `<BakeShadows />` → shadow map chỉ cập nhật 1 lần.
- Bóng vật thể di động (crane, LGV, RGV, pallet đang chạy, xe tải): **blob shadow** = `planeGeometry` + `CanvasTexture` radial gradient, `transparent`, `depthWrite={false}`, bám theo vật thể. Không dùng `ContactShadows` chạy mỗi frame.
- Đèn LED trần: mesh emissive (`emissiveIntensity` 2–3) để Bloom bắt sáng, **không** thêm PointLight thật.

**Thư viện vật liệu (`materials.ts`, tạo 1 lần, dùng chung)**

| Vật liệu | Loại | color | roughness | metalness | Ghi chú |
|---|---|---|---|---|---|
| Sàn epoxy khu ST | Standard | `#9aa3a6` | 0.32 | 0.0 | `envMapIntensity` 0.6 → phản chiếu mờ đặc trưng epoxy |
| Sàn epoxy khu CL | Standard | `#8fa5b0` | 0.30 | 0.0 | Ngả xanh lạnh để phân biệt vùng |
| Vạch lối đi | Standard | `#f2c200` | 0.55 | 0.0 | Texture vạch vẽ 1 lần |
| Thép mạ kẽm (cột kệ, ray) | Standard | `#b9c0c6` | 0.38 | 0.9 | |
| Dầm kệ sơn tĩnh điện cam | Standard | `#e8681c` | 0.45 | 0.15 | Sơn → metalness thấp |
| Panel cách nhiệt kho lạnh | Standard | `#eef2f5` | 0.45 | 0.05 | |
| Kính quan sát kho lạnh / phòng OF | Standard | `#bcd7e6` | 0.05 | 0.0 | `transparent`, `opacity` 0.25, `depthWrite={false}`, `envMapIntensity` 1.5 — giả kính, không `transmission` |
| Pallet nhựa HDPE | Standard | `#1f5fa8` | 0.65 | 0.0 | Màu thật; màu trạng thái đặt trên khối thùng |
| Thùng sữa (khối hàng) | Standard + `instanceColor` | trắng `#f3f5f7` nhân màu chế độ | 0.7 | 0.0 | Xem quy tắc màu bên dưới |
| Màng co PE | Standard | `#ffffff` | 0.2 | 0.0 | `opacity` 0.35, phủ ngoài khối thùng ở khâu QC/PA |
| Khung Stacker Crane | Standard | `#d6dadd` | 0.4 | 0.6 | Bàn nâng vàng an toàn `#f5b800` |
| Thân container lạnh | Physical | `#f2f4f6` | 0.35 | 0.2 | `clearcoat` 0.6 — chỉ 1 đối tượng dùng Physical |
| Bê tông/tường ngoài | Standard | `#a7a39b` | 0.9 | 0.0 | |

Quy tắc màu dữ liệu: màu chế độ STATUS/ABC/TEMP phải **giữ độ bão hòa đọc được** dưới tone mapping → dùng bảng màu đã kiểm thử (ví dụ trống `#cfd6dc`, đầy `#2e9e5b`, đặt trước `#f0a020`, khóa/QC `#d64545`), roughness 0.7, `envMapIntensity` 0.5. Agent phải chụp ảnh 3 chế độ để Toàn nghiệm thu độ phân biệt màu.

**Post-processing (`@react-three/postprocessing` 2.19.1)**

```tsx
<EffectComposer multisampling={0} enableNormalPass={false}>
  <N8AO halfRes aoRadius={1.2} intensity={2.5} distanceFalloff={1} quality="performance" />
  <Bloom mipmapBlur luminanceThreshold={1} intensity={0.6} />
  <SMAA />
  <Vignette offset={0.25} darkness={0.45} />
</EffectComposer>
```

Tên prop chính xác của `N8AO`/`EffectComposer` trong 2.19.1 **[CHƯA XÁC MINH]** → agent đối chiếu `node_modules/@react-three/postprocessing/dist/index.d.ts`, sai prop thì `tsc` sẽ báo.

**Preset chất lượng** (toggle trong UI, mặc định `AUTO` qua drei `<PerformanceMonitor>`):

| Preset | DPR | N8AO | Bloom | Shadow map | SMAA |
|---|---|---|---|---|---|
| CAO | 1.5 | halfRes | bật | 2048 | bật |
| TRUNG BÌNH | 1.25 | halfRes, quality performance | bật | 1024 | bật |
| THẤP | 1.0 | tắt | tắt | 1024 | bật |

---

## 3. Bố cục kiến trúc

> Kích thước là **tỷ lệ mô phỏng hợp lý theo chuẩn kệ pallet/AS-RS**, không phải số đo thật của Siêu nhà máy Bình Dương **[CHƯA XÁC MINH so với thực tế]** — ghi rõ điều này trong báo cáo đồ án.

### 3.1 Hệ trục và kích thước chuẩn (mét)

Trục: **X** = ngang qua các dãy (A01→A08) · **Z** = dọc theo dãy (B01→B06) · **Y** = lên. Gốc (0,0,0) = góc trước-trái của dãy A01 trên mặt sàn.

| Thông số | Giá trị | Ghi chú |
|---|---|---|
| Pallet | 1.2 (Z) × 1.0 (X) × 0.15 | Pallet công nghiệp phổ biến 1200×1000 |
| Khối hàng trên pallet | 1.1 × 0.95 × 1.2 | Tổng tải cao 1.35 |
| Bề rộng ô (theo Z) | 1.40 | Pallet 1.2 + 2×0.1 khe hở |
| Chiều sâu dãy (theo X) | 1.10 | Single-deep |
| Bước tầng | 1.75 | Tầng L1 dầm ở y = 0.25; L5 ở y = 0.25 + 4×1.75 = 7.25 |
| Chiều cao kệ | 9.20 | Tầng trên cùng + khoảng hở + đỉnh cột |
| Cột kệ | tiết diện 0.10 × 0.08 | Cột tại ranh giới mỗi ô, 2 cột/ranh (trước/sau) |
| Dầm | 0.12 × 0.05 | Cam |
| Hành lang Stacker Crane | 1.60 | Giữa A01|A02, A03|A04, A05|A06, A07|A08 |
| Khe lưng (flue) giữa 2 dãy quay lưng | 0.30 | A02|A03, A06|A07 |
| Vách cách nhiệt CL↔ST | dày 0.15, khe 1.0 | Giữa A04 và A05 |
| Ray crane | Ray đáy trong hành lang, ray dẫn hướng trên đỉnh y = 9.4 | |
| Chiều dài kho kệ (Z) | 6 × 1.40 = 8.40 | + 2.5 m vùng chạy đà mỗi đầu |

Tọa độ X của mép trước mỗi dãy (tính sẵn để agent kiểm bằng unit test):

| Dãy | x bắt đầu | x kết thúc | Hành lang kế bên |
|---|---|---|---|
| A01 | 0.00 | 1.10 | aisle 1: 1.10–2.70 |
| A02 | 2.70 | 3.80 | flue 3.80–4.10 |
| A03 | 4.10 | 5.20 | aisle 2: 5.20–6.80 |
| A04 | 6.80 | 7.90 | vách CL/ST: 7.90–8.90 |
| A05 | 8.90 | 10.00 | aisle 3: 10.00–11.60 |
| A06 | 11.60 | 12.70 | flue 12.70–13.00 |
| A07 | 13.00 | 14.10 | aisle 4: 14.10–15.70 |
| A08 | 15.70 | 16.80 | — |

Tâm ô: `x = rowStart + 0.55`, `z = (colIndex + 0.5) × 1.40`, `y = 0.25 + levelIndex × 1.75 + 0.05`. Mọi tọa độ phải sinh từ **hằng số trong `layout.ts`**, không gõ tay trong component.

### 3.2 Mặt bằng 6 khâu — đề xuất I-flow (D1-1)

```
           z < 0 (ĐẦU TRƯỚC – NHẬP)                     z > 8.4 (ĐẦU SAU – XUẤT)
 ┌──────┐   ┌──────┐   ┌────────┐   LGV   ┌──────────────────────┐  RGV rail  ┌────┐ ┌────┐ ┌────┐  ┌──────────┐
 │  RC  │──▶│  QC  │──▶│ P&D IN │ ──────▶ │  AS/RS 8 dãy × 4 aisle│ ─────────▶ │ PK │▶│ PA │▶│ SG │─▶│ SH + Xe  │
 │cửa+  │   │kiểm +│   │ 4 trạm │         │  4 Stacker Crane Exyz │  z ≈ 11.5  │    │ │    │ │JIT │  │container │
 │băng  │   │quấn  │   │đầu aisle│        │  CL A01–A04 │ ST A05–A08│           └────┘ └────┘ └────┘  └──────────┘
 │+RFID │   │màng  │   └────────┘         └──────────────────────┘
 └──────┘   └──────┘        ▲
     OF (phòng WMS + PCCC) – tầng lửng kính, nhìn xuống khu RC/QC, x ≈ -8
```

| Khu | Hình chữ nhật sàn (x₀..x₁, z₀..z₁) | Thành phần |
|---|---|---|
| RC | -24..-12, -14..-4 | 2 cửa cuốn, băng chuyền con lăn dài 10 m, cổng RFID/Barcode khung chữ U |
| QC | -12..-2, -14..-4 | Bàn kiểm, máy quấn màng (turntable + cột) |
| OF | -12..-4, -3..3, sàn lửng y = 3.0 | Phòng kính, tủ PCCC đỏ, màn hình emissive |
| P&D IN | đầu mỗi aisle, z = -2.5..-0.3 | 4 trạm băng chuyền ngắn — LGV thả pallet ở đây |
| AS/RS | 0..16.8, -2.5..10.9 (gồm vùng chạy đà) | Kệ + crane + vách lạnh, kho lạnh có panel bao quanh A01–A04 |
| RGV | ray dọc X tại z = 11.5, x = -1..18 | 1–2 xe RGV, trạm P&D OUT mỗi aisle ở z = 10.9 |
| PK / PA / SG | dãy z = 13..19, x = 0..18 (chia 3) | Bàn soạn, máy đóng gói, 6 làn tập kết sơn sàn |
| SH | z = 19..30 | 3 cửa dock có đệm cao su, 1–2 container lạnh lùi vào dock |

Phương án U-flow (nếu Toàn muốn nhập/xuất cùng phía): chuyển PK/PA/SG/SH sang trái RC, RGV chạy ở z = -3.5 song song P&D IN. Nhược: ray RGV và tuyến LGV giao cắt → khó trình bày.

### 3.3 Nhãn Kệ/Cột/Tầng — không bao giờ chồng chéo

Nguyên tắc: **nhãn là hình học cố định gắn với bề mặt vật lý, đặt theo lưới tính sẵn**, không dùng billboard tự do.

| Cấp nhãn | Vị trí | Kích thước | Hiển thị |
|---|---|---|---|
| Khu (RC, QC, …, CL/ST) | Sơn trên sàn (Text nằm phẳng `rotation-x=-π/2`, y = 0.01) giữa khu | fontSize 1.2 | Luôn bật |
| Dãy A01–A08 | Biển treo đầu dãy ở mặt trước (z = -0.05), y = 9.6, quay về -Z | fontSize 0.45, bề rộng chữ ≤ 1.0 (= chiều sâu dãy) | Khi bật nhãn |
| Cột B01–B06 | Sơn trên sàn trong hành lang, tại tâm z của từng cột | fontSize 0.35 | Khi bật nhãn |
| Tầng L1–L5 | Mặt trước cột đầu dãy (z = -0.06), tại y của từng tầng | fontSize 0.25 | Khi bật nhãn |
| Ô cụ thể (vd A03-B04-L2) | `<Html>` tooltip DOM **chỉ cho ô hover + ô đang chọn** (tối đa 2) | — | Theo tương tác |

Luật chống chồng chéo (kiểm bằng unit test `labels.test.ts`):
1. Mỗi nhãn có bbox 2D trong mặt phẳng của nó = `(textWidth ≈ charCount × fontSize × 0.6) × fontSize`; mọi cặp nhãn **cùng mặt phẳng** phải có bbox không giao nhau, khoảng cách ≥ 0.1 m.
2. `maxWidth` của Text = bề rộng bề mặt chứa nó; `anchorX="center" anchorY="middle"`.
3. Nhãn cách bề mặt 0.01–0.02 m để tránh z-fighting; `depthTest` bật (nhãn bị kệ phía trước che là đúng vật lý).
4. LOD: ẩn nhãn Cột/Tầng khi khoảng cách camera > 35 m (kiểm trong `useFrame` mỗi 10 frame, chỉ đổi `visible`, không setState).
5. Lọc tầng Lx: chỉ hiện nhãn tầng đang lọc.
6. Font: 1 file local, gọi `preloadFont` với tập ký tự cố định (`A-Z0-9-` + chữ Việt dùng trong tên khu) để không giật khi bật nhãn.

Số Text mesh tối đa: 6 (khu) + 8 (dãy) + 4×6 (cột, sơn ở 4 hành lang) + 8×5 (tầng) = 78. Mỗi Text là 1 draw call → chỉ hiện nhóm nhãn khi bật, và LOD như trên. Nếu vượt ngân sách draw call, gộp nhãn tầng thành 1 `CanvasTexture` atlas/dãy (8 draw call).

### 3.4 Hoạt ảnh luồng hàng 6 khâu

Mô hình: **máy trạng thái thuần TS** (`flow/flowMachine.ts`) + 1 component đọc trạng thái trong `useFrame`. Không `setState` mỗi frame; chỉ phát sự kiện khi đổi khâu (cho log UI).

```ts
type FlowStage =
  | 'CONVEYOR_IN' | 'RFID_SCAN' | 'QC_WRAP' | 'LGV_TO_PD'
  | 'CRANE_STORE' | 'STORED'
  | 'CRANE_RETRIEVE' | 'RGV_TO_PK' | 'PICK' | 'PACK' | 'STAGING' | 'LOAD_TRUCK' | 'SHIPPED';

interface FlowJob {
  id: string;
  kind: 'INBOUND' | 'OUTBOUND';
  cellId: string;            // 'A03-B04-L2' — lấy từ prop/demo hiện có, không tự bịa
  stage: FlowStage;
  stageT: number;            // 0..1 tiến độ trong khâu
}
// step(job, dtSeconds, speed) => job mới (hàm thuần, test được)
```

| Khâu | Chuyển động | Thời lượng gốc (×speed) |
|---|---|---|
| CONVEYOR_IN | Pallet trượt dọc băng RC theo đường thẳng | 4 s |
| RFID_SCAN | Dừng dưới cổng, cổng nháy emissive xanh 0.5 s | 1.5 s |
| QC_WRAP | Pallet lên bàn xoay, lớp màng co scale-in theo Y | 3 s |
| LGV_TO_PD | LGV đi theo `CatmullRomCurve3` (waypoint từ `layout.ts`) tới P&D IN của aisle chứa `cellId`, quay hướng theo tangent | 6 s |
| CRANE_STORE | Crane chạy Z tới cột **đồng thời** nâng Y tới tầng (đúng hành vi crane thật), rồi duỗi càng ±X sang dãy trái/phải, hạ, rút càng | 5–8 s theo quãng |
| STORED | Ẩn pallet động, bật instance tĩnh tại ô (đổi màu) | tức thì |
| CRANE_RETRIEVE → RGV_TO_PK | Ngược lại, thả ở P&D OUT; RGV chạy dọc ray tới trạm PK | 6 + 4 s |
| PICK → PACK → STAGING | Đổi trạm, quấn màng lại, xếp vào làn SG | 3 + 3 + 2 s |
| LOAD_TRUCK | Xe nâng/LGV đưa vào thùng container, cửa container đóng | 4 s |

Easing: `maath/easing.damp3` cho vị trí, `damp` cho góc. Crane có ràng buộc: 1 crane xử lý tối đa 1 job; job sau xếp hàng (queue theo aisle). Demo Nhập/Xuất hiện có gọi vào `enqueue(job)`; nút chạy/tạm dừng điều khiển `speed = 0`.

---

## 4. Kế hoạch triển khai (module loop HG-SDAVC)

Mỗi module: Scaffold (Toàn) → Gate 1 → Discussion → Detail Plan → Gate 2 → Implement → Smoke → Gate 3 → Audit → Gate 4. **One prompt = one step; one commit = one logical change.**

Cấu trúc thư mục đề xuất (D2-3):

```
src/scene3d/
  layout.ts            # hằng số kích thước, cellId ↔ tọa độ, hình chữ nhật các khu
  materials.ts         # thư viện vật liệu dùng chung
  labels.ts            # sinh danh sách nhãn + bbox (thuần)
  colorModes.ts        # STATUS/ABC/TEMP → màu (thuần)
  flow/flowMachine.ts  # máy trạng thái (thuần)
  components/ Racks.tsx Pallets.tsx Zones.tsx Cranes.tsx Rgv.tsx Lgv.tsx Labels.tsx Lighting.tsx Effects.tsx PerfHud.tsx
  __tests__/           # vitest
WarehouseScene3D.tsx   # GIỮ NGUYÊN export + props; chỉ ráp các component
```

| Module | Nội dung | Được sửa | Không được sửa | Tiêu chí nghiệm thu |
|---|---|---|---|---|
| **M0 Baseline** | Đóng băng props contract; thêm `PerfHud` (bật bằng `?perf=1`, đọc `gl.info.render.calls/triangles`, FPS trung bình 1 s); đo baseline; audit offline hiện trạng | `PerfHud.tsx`, file contract test | Mọi logic khác | Có bảng baseline FPS/draw calls/triangles + ảnh chụp; danh sách URL ngoài mạng hiện có |
| **M1 Layout** | `layout.ts` + test | `layout.ts`, tests | Component | Test: 240 cellId duy nhất; tọa độ X khớp bảng §3.1 (sai số 1e-6); không ô nào giao nhau; mỗi ô thuộc đúng 1 aisle |
| **M2 Rendering pipeline** | Canvas config, tone mapping, Environment+Lightformer, đèn, BakeShadows, `materials.ts` | `Lighting.tsx`, `materials.ts`, `WarehouseScene3D.tsx` (chỉ phần Canvas) | Props, logic tương tác | Ảnh A/B trước–sau cùng góc camera; kim loại có phản chiếu dải đèn; không tone map 2 lần |
| **M3 Racks + Pallets instanced** | Thay box rời bằng InstancedMesh; chuyển toàn bộ tương tác sang `instanceId` | `Racks.tsx`, `Pallets.tsx`, `colorModes.ts` | Props, API | Checklist tương tác §5.2 PASS 100%; draw calls phần kệ ≤ 10 |
| **M4 Labels** | Font local, nhãn theo §3.3, LOD | `Labels.tsx`, `labels.ts`, `public/fonts/` | — | Test bbox không giao nhau PASS; ảnh 4 góc camera không chồng chữ; dấu tiếng Việt hiển thị đúng |
| **M5 Zones + kiến trúc** | Sàn, vạch, tường, kho lạnh, băng chuyền, cổng RFID, OF, ray RGV, P&D, dock | `Zones.tsx`, … | — | Ảnh top-down khớp sơ đồ §3.2; mỗi khu có nhãn sàn |
| **M6 GLB assets** | Xe container, LGV (, người) + pipeline §2.3 | `public/models/`, `ASSETS_LICENSE.md`, `models/*.tsx` | — | Output `gltf-transform inspect` trước/sau; tổng GLB ≤ 6 MB; license đầy đủ |
| **M7 Post-processing + preset** | Composer, preset CAO/TB/THẤP, `PerformanceMonitor` | `Effects.tsx` | — | FPS theo §5.1 ở preset AUTO |
| **M8 Flow animation** | `flowMachine.ts` + Crane/LGV/RGV động | `flow/`, `Cranes.tsx`, `Lgv.tsx`, `Rgv.tsx` | Backend | Test máy trạng thái (thứ tự khâu, queue crane, pause speed=0); demo nhập 1 pallet đúng ô cellId người dùng chọn |
| **M9 Full test + docs** | Toàn bộ §5, README phần 3D, cập nhật spec → v1.0 | docs | — | Gate 5 |

---

## 5. Tiêu chí nghiệm thu & lệnh kiểm tra

### 5.1 Lệnh bắt buộc (dán output thật vào báo cáo mỗi module)

```bash
cd app_vinamilk/frontend
npm ls three @react-three/fiber @react-three/drei @react-three/postprocessing postprocessing   # không có "invalid"/"UNMET PEER"
npx tsc --noEmit -p tsconfig.app.json      # tên tsconfig [CHƯA XÁC MINH] — kiểm `ls tsconfig*.json`; 0 lỗi
npx vitest run                             # 0 fail; không skip test
npx vite build                             # thành công; ghi kích thước chunk 3D
npx vite preview --host 127.0.0.1 --port 4173
git diff --stat main -- src/**/WarehouseScene3D.tsx   # kiểm phạm vi thay đổi
```

**Hiệu năng** (đo bằng `?perf=1`, cửa sổ 1920×1080 toàn màn hình, Chrome/Edge):
- Máy dev có GPU rời → **bắt buộc ép trình duyệt chạy iGPU** (Windows Settings → System → Display → Graphics → chọn trình duyệt → *Power saving*), kiểm tại `chrome://gpu` rằng renderer là GPU tích hợp. Không chấp nhận số đo trên GPU rời.
- Kịch bản 60 s: orbit camera liên tục + bật nhãn + Demo Nhập/Xuất đang chạy.
- Ngưỡng PASS: FPS trung vị ≥ 58 (vsync 60), FPS thấp nhất 1 s ≥ 45; draw calls ≤ 150; triangles ≤ 600k; tổng texture + GLB ≤ 40 MB; thời gian từ mở trang tới khung hình đầu ≤ 4 s ở `vite preview`.

### 5.2 Checklist tương tác (phải PASS 100%, so với baseline M0)

| # | Tương tác | Kiểm |
|---|---|---|
| 1 | Click pallet/ô → chọn đúng `cellId`, highlight, panel thông tin đúng | Thử 10 ô ngẫu nhiên đủ 8 dãy/5 tầng |
| 2 | Đổi màu STATUS / ABC / TEMP | Màu khớp dữ liệu API cho 10 ô đối chiếu |
| 3 | Lọc tầng L1–L5 | Chỉ tầng chọn hiển thị/được click |
| 4 | Tìm kiếm + bay camera | Camera dừng nhìn thẳng ô, ô nằm giữa khung, không xuyên kệ |
| 5 | Bật/tắt nhãn | Không chồng chữ ở 4 góc camera chuẩn |
| 6 | Chạy/tạm dừng animation | Dừng tức thì, tiếp tục đúng vị trí |
| 7 | Demo Nhập/Xuất | Pallet đi đủ khâu, kết thúc ở đúng ô / đúng container |
| 8 | Props contract | `tsc` PASS với file đóng băng kiểu props (bên dưới) |

Contract test (tạo ở M0, không được sửa sau đó trừ khi spec đổi version):

```ts
// src/scene3d/__tests__/propsContract.ts — chỉ để tsc kiểm, không chạy runtime
import type { ComponentProps } from 'react';
import type WarehouseScene3D from '../../<đường dẫn thật>/WarehouseScene3D';
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Expect<T extends true> = T;
// FrozenProps: agent copy NGUYÊN VĂN interface props hiện tại vào đây ở M0
type FrozenProps = { /* ... */ };
export type _Contract = Expect<Equal<ComponentProps<typeof WarehouseScene3D>, FrozenProps>>;
```

### 5.3 Kiểm tra offline (Gate 3 và Gate 5)

1. `npx vite build && npx vite preview --host 127.0.0.1 --port 4173`, backend chạy ở `127.0.0.1:8001`.
2. Ngắt mạng thật (tắt Wi-Fi / rút cáp) — không chỉ dùng chế độ Offline của DevTools vì chế độ đó chặn cả localhost.
3. Hard reload (Ctrl+Shift+R), DevTools → Network, bỏ tick "Disable cache" sau lần đầu để mô phỏng thuyết trình.
4. PASS khi: không request nào tới host khác `127.0.0.1`/`localhost`; không request failed; Console không lỗi; chữ nhãn hiển thị bằng font local; GLB tải được.
5. Bổ sung (cảnh báo, không phải bằng chứng): `rg -n "gstatic|googleapis|githack|unpkg|jsdelivr" dist/` — liệt kê kèm giải thích từng kết quả (URL mặc định của thư viện không được gọi là chấp nhận được).

### 5.4 Nghiệm thu trực quan (Toàn duyệt ở Gate 4)

Bộ ảnh chụp cố định từ 6 camera preset (lưu trong `docs/screenshots/<RunID>/`): tổng quan 3/4, top-down, hành lang crane CL, đầu kệ RGV, khu RC/QC, dock xuất. Tiêu chí: thấy rõ chiều sâu (AO ở chân kệ và khe dầm), kim loại có highlight dải đèn, kính phòng OF/kho lạnh phản chiếu, người/xe cho cảm giác tỷ lệ, màu dữ liệu phân biệt được ở cả 3 chế độ.

---

## 6. Rủi ro

| Rủi ro | Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Chuyển sang InstancedMesh làm vỡ click/hover | Mất tương tác bắt buộc | M3 làm riêng, checklist §5.2 trước khi sang M4; giữ map `instanceId ↔ cellId` trong `layout.ts` có test |
| N8AO + Bloom nặng trên iGPU | < 60 FPS | Preset THẤP tắt AO/Bloom; `PerformanceMonitor` tự hạ |
| Tone mapping kép với composer | Màu bạc/tối | Ảnh A/B ở M2 |
| Model GLB không rõ giấy phép | Vi phạm bản quyền | Chỉ dùng model có trang giấy phép; fallback procedural |
| Agent cài nhầm `@react-three/postprocessing@3` | Lỗi peer React 19 | Ghim `2.19.1` chính xác, kiểm `npm ls` |
| Font thiếu dấu tiếng Việt | Nhãn lỗi ô vuông | Test hiển thị chuỗi "Khu Mát – Kiểm định – Đóng gói" ở M4 |
