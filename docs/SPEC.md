# SPEC: Hệ thống Giả lập Quản lý Kho Thông minh 3D — Vinamilk Smart WMS (Monorepo)

- **Phiên bản**: `v1.0 (Approved — Gate 0 Passed)`
- **Ngày tạo**: `2026-12-09`
- **Học phần**: Quản trị kho hàng và tồn kho (`416038`) — Trường ĐH Giao thông Vận tải TP.HCM
- **Giảng viên hướng dẫn / Chấm điểm**: ThS. Trần Văn Tuyến
- **Quy trình áp dụng**: HG-SDAVC v3 (Human-Gated Spec-Driven Agentic Vibe Coding)

---

## 1. Mục tiêu & Phạm vi (Scope)

### 1.1. Mục tiêu tổng thể
Xây dựng **1 phần mềm hoàn chỉnh (Desktop-ready Offline Web App)** phục vụ thuyết trình cuối kỳ môn Quản trị kho hàng và tồn kho (`416038`), kết hợp chuẩn mực lý thuyết logistics/kế toán kho Việt Nam với **mô phỏng 3D trực quan có animation chi tiết** và **tích hợp Camera quét mã/chụp bằng chứng thực tế**.

### 1.2. Chiến lược 2 Phase trong 1 Monorepo
- **Phase 1 (Trọng tâm hiện tại — Làm hoàn chỉnh 100%)**: **App 1 — `app_vinamilk` (Vinamilk Smart WMS 3D)**
  - Mô phỏng kho thành phẩm & nguyên vật liệu sữa theo mô hình nhà máy hiện đại Vinamilk (tham chiếu thông số thực tế hệ thống **AS/RS Mega Factory Bình Dương** trong tài liệu môn học: `8` dãy kệ, năng suất `120 pallet/giờ`, `Crane Exyz` tự động, `Robot AGV`, vận hành song song `FIFO/FEFO`, phân loại `ABC`, bảo quản đa vùng nhiệt độ **Kho mát `CL` (`2–6°C`)** và **Kho thường `ST` (`18–25°C`)**).
  - Chạy offline 100% qua **1 lệnh duy nhất**: `python run_vinamilk.py` (tự động mở trình duyệt tại `http://localhost:8001`).
- **Phase 2 (Mở rộng sau khi nghiệm thu App 1)**: **App 2 — `app_amazon` (Amazon Fulfillment Center)**
  - Tái sử dụng toàn bộ lõi tính toán `shared_core/`, chỉ thay giao diện, mô phỏng 3D Robot Kiva/Pod và quy tắc `Chaotic Storage / ICQA`.

### 1.3. Bảng ánh xạ Yêu cầu Giảng viên, Yêu cầu Nhóm & Tài liệu học phần

| Nguồn yêu cầu | Hạng mục cụ thể | Phân hệ đáp ứng trong Spec |
|---|---|---|
| **Yêu cầu Nhóm (7 mục)** | 1. Tạo mã SKU, Mã Barcode, thẻ RFID | **M2** (SKU có cấu trúc, EAN-13/EAN-14/Code 128, RFID EPC-96) |
| | 2. Sắp xếp hàng hóa trong kho | **M4** (Putaway & Slotting theo FEFO, FIFO, LIFO, ABC, JIT) |
| | 3. Mô phỏng dãy kệ, tầng, pallet | **M1 + M4** (3D có nhãn tên dãy `A01..A08`, cột `B01..B06`, tầng `L1..L5` + 2D cắt tầng) |
| | 4. Tính tổng số pallet, trọng lượng trong kho | **M1 + M4 + M7** (Công thức 4 bước + thống kê real-time toàn kho/khu/dãy/tầng) |
| | 5. Quản lý nhập, lưu, xuất kho | **M3 + M4 + M6** (Inbound → Putaway → Pick/Outbound) |
| | 6. Mô phỏng toàn bộ kho | **M4** (9 phân khu, Crane AS/RS + AGV animation, luồng xe nâng & đi bộ) |
| | 7. Bộ chứng từ quản lý kho | **M7** (Mẫu `01-VT`, `02-VT`, `S08-DNN`, BB kiểm kê, BB QC, Packing List, Load Plan) |
| **Tin nhắn ThS. Trần Văn Tuyến (4 bước)** | Bước 1: Nhập kho (Chứng từ...) | **M3** (Kiểm seal, nhiệt độ, đối chiếu chứng từ vs thực nhập, `01-VT`) |
| | Bước 2: Lưu kho (SKU, dãy, tầng, pallet, trọng lượng, FIFO/LIFO/FEFO/ABC/JIT, mô phỏng) | **M1 + M2 + M4** |
| | Bước 3: Kiểm kho (Đối chiếu sổ sách, thực tế, thất thoát) | **M5** (Kiểm kê + Camera/RFID + tính chênh lệch, `IRA %`, Biên bản kiểm kê) |
| | Bước 4: Xuất kho (Chứng từ, mô phỏng đóng cont...) | **M6** (Picking FEFO/FIFO, `02-VT`, Packing List, Mô phỏng đóng Container 3D + Trọng tâm) |
| **Điểm cộng sáng tạo (Phiếu chấm điểm 20đ hình thức)** | Tích hợp **Camera** + **EOQ/ROP** + **Vòng quay `IT`** + **5S/PCCC** | **M7** (5 điểm chạm Camera thực tế, máy tính EOQ/ROP Chương 2, chỉ số `IT` Chương 4) |

---

## 2. Kiến trúc hệ thống & Tech Stack (Quyết định D2)

### 2.1. Cấu trúc thư mục Monorepo
```text
PM_warehouse_management/
├── AGENTS.md                       # Quy tắc quản trị & làm việc HG-SDAVC
├── .gitignore
├── requirements.txt                # Dependencies Python 3.13
├── run_vinamilk.py                 # Entrypoint 1 lệnh khởi chạy App Vinamilk (:8001)
├── docs/
│   ├── SPEC.md                     # Tài liệu đặc tả (từ v0.1 -> v1.0)
│   └── DEMO_SCRIPT.md              # Kịch bản thuyết trình 4 bước + Camera (tạo ở Step 7)
├── shared_core/                    # Lõi Python nghiệp vụ thuần (không phụ thuộc UI/DB)
│   ├── __init__.py
│   ├── capacity.py                 # Công thức 4 bước tính sức chứa kho & tải trọng
│   ├── coding.py                   # Sinh SKU, Barcode EAN-13/14/Code128, RFID EPC-96
│   ├── strategies.py               # FEFO, FIFO, LIFO, ABC (Pareto), JIT/ROP, Chaotic
│   ├── eoq.py                      # Mô hình EOQ cơ bản, không liên tục, chiết khấu, ROP
│   ├── valuation.py                # Tính giá xuất kho: Đích danh, FIFO, Bình quân gia quyền
│   ├── audit.py                    # Đối chiếu tồn sổ sách vs thực tế, thất thoát, IRA %
│   ├── container_packing.py        # Thuật toán xếp pallet/kiện vào Container 3D & CoG
│   └── documents.py                # Chuẩn hóa dữ liệu & export Excel/HTML chứng từ TT 200/133
├── app_vinamilk/
│   ├── backend/
│   │   ├── main.py                 # FastAPI app + mount static build từ frontend/dist
│   │   ├── database.py             # SQLAlchemy 2.x engine & session (SQLite)
│   │   ├── models.py               # ORM 13 bảng dữ liệu
│   │   ├── schemas.py              # Pydantic v2 request/response schemas
│   │   ├── seed.py                 # Dữ liệu mẫu Vinamilk + hàm reset_demo_db()
│   │   ├── routers/                # API routers theo phân hệ M1..M7
│   │   └── data/                   # Chứa vinamilk_wms.db & uploads/ (snapshot camera)
│   └── frontend/
│       ├── package.json
│       ├── vite.config.ts
│       └── src/
│           ├── api/                # Typed API client
│           ├── components/
│           │   ├── scene3d/        # WarehouseScene3D (AS/RS + Labels + Animation) & ContainerScene3D
│           │   ├── map2d/          # Sơ đồ 2D cắt tầng L1..Ln + tra cứu vị trí
│           │   ├── camera/         # CameraScannerModal & EvidenceCapture
│           │   └── documents/      # Templates in A4 chuẩn 01-VT, 02-VT, S08-DNN, BB, Tem nhãn
│           └── pages/              # Dashboard, Kho 3D/2D, Danh mục SKU, Nhập/Kiểm/Xuất, EOQ, Chứng từ
├── tests/
│   ├── unit/                       # Tầng 1: pytest cho toàn bộ shared_core
│   └── integration/                # Tầng 1: FastAPI TestClient cho luồng API end-to-end
└── runs/                           # Tầng 2: Log các lần Normal Run (Run ID, config, metrics)
```

### 2.2. Tech Stack chi tiết
- **Backend**: `Python 3.13.7`, `FastAPI`, `Uvicorn`, `SQLAlchemy 2.x`, `SQLite`, `Pydantic v2`, `python-barcode` (sinh SVG/PNG EAN-13, Code128), `qrcode`, `openpyxl` (xuất Excel), `pytest`, `httpx`.
- **Frontend**: `Node v24.20.0`, `React 18`, `TypeScript`, `Vite`, `Tailwind CSS`, `@react-three/fiber` + `@react-three/drei` + `three` (Mô phỏng 3D + `Html`/`Text` nhãn kệ/cột/tầng), `html5-qrcode` (Camera quét Barcode/QR trực tiếp trên trình duyệt), `JsBarcode` + `qrcode.react` (hiển thị tem nhãn sắc nét để in hoặc đưa điện thoại quét test), `Recharts` (biểu đồ ABC Pareto, tồn kho, KPI), `Lucide React`.
- **In/Xuất Chứng từ**: Trình kết xuất **A4 Print-to-PDF** chuẩn thông tư BTC (giữ đúng từng cột, chữ ký, mẫu số như slide Chương 4) + xuất file `.xlsx` qua `openpyxl`.

---

## 3. Đặc tả 7 Phân hệ Nghiệp vụ (M1–M7)

### M1. Cấu hình Kho & Tính Sức chứa (Theo `Thiết kế kho- tính số pallet.pptx` & `vinamilk.doc`)
1. **Tham số đầu vào**:
   - Kích thước kho tổng & hữu dụng: Dài (`L`), Rộng (`W`), Cao hữu dụng (`H`, đã trừ đèn/sprinkler/dầm mái), diện tích trừ hao (cột, lối PCCC, cửa).
   - Hệ thống kệ: `Selective` (mặc định kho thường/mát), `AS/RS Double-Deep / High-Bay` (mô phỏng Mega Factory Bình Dương), `Drive-In`, `Push-Back`.
   - Thông số kỹ thuật: Chiều rộng lối đi xe nâng/crane (`m`), chiều sâu dãy kệ (`m`), kích thước pallet (`1000×1200 mm` hoặc `1100×1100 mm`), chiều cao pallet hàng (`m`), khoảng hở an toàn (`m`), tải trọng tối đa mỗi pallet (`kg`) và mỗi tầng/beam (`kg`).
2. **Công thức 4 bước (làm tròn xuống `floor` cho số nguyên vật lý)**:
   - **Bước 1**: $\text{Số dãy kệ} = \lfloor (W_{\text{hữu dụng}} - \sum \text{Lối đi}) / \text{Chiều sâu dãy kệ} \rfloor$
   - **Bước 2**: $\text{Số pallet / dãy / tầng} = \lfloor L_{\text{dãy kệ}} / \text{Chiều rộng pallet} \rfloor$
   - **Bước 3**: $\text{Số tầng kệ} = \lfloor H_{\text{hữu dụng}} / (\text{Chiều cao pallet} + \text{Khoảng an toàn}) \rfloor$
   - **Bước 4**: $\text{Tổng sức chứa pallet} = \text{Số dãy} \times \text{Số pallet/dãy/tầng} \times \text{Số tầng}$
   - $\text{Tổng tải trọng thiết kế (tấn)} = (\text{Tổng sức chứa pallet} \times \text{Tải trọng tối đa 1 pallet}) / 1000$
3. **Sinh sơ đồ vị trí chuẩn (`SƠ ĐỒ KHO.xlsx`)**:
   - Mã vị trí 5 cấp: `Zone-Aisle-Bay-Level-Bin` (vd: `CL-A01-B01-L1-P01` cho kho mát, `ST-A05-B03-L2-P01` cho kho thường).
   - Preset mặc định Vinamilk (tỷ lệ thu nhỏ trực quan từ Mega Factory Bình Dương): **8 dãy kệ (`A01..A08`) × 6 khoang (`B01..B06`) × 5 tầng (`L1..L5`) = 240 vị trí lưu trữ chính** (`A01..A04` là Kho mát `CL` `2–6°C`; `A05..A08` là Kho thường `ST` `18–25°C`), kèm các khu `RC`, `QC`, `PK`, `PA`, `SG`, `SH`, `OF` (`276+` vị trí toàn kho), hiển thị đối chiếu thông số quy mô thật Mega Factory (`27.168` pallet, `120 pallet/giờ`).

### M2. Danh mục Hàng hóa: SKU, Barcode, RFID & Ký mã hiệu
1. **Cấu trúc mã SKU Vinamilk**: `[HÃNG]-[NHÓM]-[DUNG_TÍCH/QUY_CÁCH]-[DÒNG]`
   - Ví dụ: `VNM-ST-180-CO` (Sữa tươi tiệt trùng Có đường 180ml), `VNM-SC-100-NT` (Sữa chua ăn Nha đam 100g — Kho mát), `VNM-SB-900-OP` (Sữa bột Optimum Gold 900g).
2. **Tạo mã Barcode chuẩn (`shared_core/coding.py`)**:
   - **EAN-13** (đơn vị bán lẻ/lốc): Prefix Việt Nam `893` + mã doanh nghiệp `4673` (hoặc cấu hình) + 5 chữ số mã mặt hàng + **1 số kiểm tra (Check Digit)** tính đúng chuẩn GS1 Modulo 10 (`3×vị trí chẵn + 1×vị trí lẻ`).
   - **EAN-14 / ITF-14** (thùng carton/pallet): Indicator `1` + 12 số gốc + Check Digit GS1.
   - **Code 128** (mã lô/pallet nội bộ): `PLT-YYYYMMDD-XXXX`.
3. **Thẻ RFID (EPC-96 Hex)**:
   - Sinh tự động mã định danh 24 ký tự hex (vd: `E280116060000204A8F10001`), gán theo từng Pallet / Lô hàng để mô phỏng đọc không tiếp xúc hàng loạt khi nhập/kiểm kê.
4. **Ký mã hiệu bảo quản bao bì (theo Slide Chương 4)**:
   - Thuộc tính gắn kèm SKU: `fragile` (Dễ vỡ), `keep_dry` (Tránh ẩm), `this_way_up` (Hướng lên trên), `cold_chain` (Bảo quản lạnh `2–6°C`), `no_sunlight` (Tránh ánh nắng).
5. **Trang in Tem nhãn & Thẻ test Camera**:
   - Render SVG/Canvas sắc nét chứa Barcode + QR Code (mã hóa JSON `{sku, lot_code, ean13, rfid_epc}`) + ký mã hiệu để in hoặc mở trên điện thoại dùng Camera quét test ngay khi thuyết trình.

### M3. Bước 1 — Quản lý Nhập kho (Inbound — Theo Chương 4)
1. **Quy trình 6 bước chuẩn**:
   1. Tạo **Yêu cầu nhập kho / PO** (từ Dây chuyền sản xuất Bình Dương hoặc Nhà cung cấp nguyên liệu).
   2. **Tiếp nhận tại cửa `RC`**: ghi nhận biển số xe/container, kiểm tra số **niêm phong (Seal)**, kiểm tra **nhiệt độ thùng xe** (bắt buộc `2–6°C` đối với hàng `cold_chain`).
   3. **Kiểm đếm & QC tại `QC`**: nhập hoặc **quét Camera Barcode/QR** từng lô, ghi nhận `NSX`, `HSD`, số thùng/kiện, trọng lượng; đối chiếu **Số lượng theo chứng từ (Cột 1)** vs **Số lượng thực nhập (Cột 2)**; có nút **Chụp ảnh bằng chứng QC** qua Camera nếu phát hiện bao bì móp/thiếu/lệch nhiệt độ.
   4. Nếu lệch số lượng/chất lượng: hệ thống cảnh báo và tự lập **Biên bản chênh lệch / Biên bản giao nhận hàng hóa**.
   5. **Xác nhận nhập kho**: sinh số chứng từ `PNK-YYYYMMDD-XXX`, tạo mới `inventory_lots` (kèm Barcode Pallet & RFID EPC), tạo **Phiếu nhập kho (Mẫu 01-VT)** và tự động ghi dòng nhập vào **Thẻ kho (Mẫu S08-DNN)**.
   6. Chuyển trạng thái sang chờ cất hàng (`PUTAWAY_PENDING`) để kích hoạt **Bước 2** + animation AGV/Crane đưa pallet vào kệ.

### M4. Bước 2 — Lưu kho, Sắp xếp & Mô phỏng Kho 2D/3D chi tiết
1. **Động cơ gợi ý vị trí (Putaway & Slotting Engine)**:
   - Người dùng chọn chiến lược sắp xếp (có thể chuyển đổi để so sánh):
     - **FEFO (First Expired First Out)**: hàng có HSD ngắn/sắp hết hạn xếp gần cửa xuất / tầng thấp dễ lấy (`L1–L2`), ưu tiên xuất trước; tự động gắn nhãn **`Cận hạn`** khi $\text{HSD} - \text{Hiện tại} \le 30\text{ ngày}$ (hoặc $\le 7\text{ ngày}$ với sữa chua/sữa thanh trùng).
     - **FIFO (First In First Out)**: hàng nhập trước bố trí ở vị trí ưu tiên xuất trước.
     - **LIFO (Last In First Out)**: hàng nhập sau xếp ở phía ngoài/ưu tiên lấy trước (dùng mô phỏng đối chứng khi học thuyết trình).
     - **ABC (Phân tích Pareto)**: tự phân nhóm `A` (~70–80% giá trị/tần suất xuất) đặt ở khoang gần cửa xuất (`B01–B02`, tầng `L1–L2`); nhóm `B` ở giữa (`B03–B04`); nhóm `C` ở cuối dãy/tầng cao (`B05–B06`, `L4–L5`).
     - **JIT (Just-In-Time / Cross-docking)**: với lô nguyên liệu/đơn gấp dưới ngưỡng ROP hoặc gắn cờ JIT, hệ thống đề xuất đi thẳng từ `RC → SG/SH` (Cross-docking) bỏ qua lưu kệ dài hạn.
   - Ràng buộc cứng: Khớp vùng nhiệt độ (`cold_chain` bắt buộc vào khu `CL`, không cho vào `ST`), không xếp vào ô `Khóa` hoặc `Đầy`, kiểm tra **không vượt tải trọng tối đa của pallet & tầng kệ**.
2. **Mô phỏng 3D Kho Vinamilk (`WarehouseScene3D` — Three.js)**:
   - **Bố cục đầy đủ 9 phân khu**: `RC` (Receiving), `QC` (Kiểm tra chất lượng & Cold Check), `CL` (Kho mát 4 dãy `A01–A04`), `ST` (Kho thường 4 dãy `A05–A08`), `PK` (Picking), `PA` (Packing), `SG` (Staging), `SH` (Shipping — 2 cửa xuất cont lạnh), `OF` (Văn phòng & PCCC).
   - **Vạch kẻ mặt sàn**: Đánh dấu rõ **Luồng xe nâng / AGV** (vàng/xanh dương) và **Luồng đi bộ** (xanh lá) theo chuẩn 5S.
   - **Nhãn định danh 3D rõ ràng (bắt buộc theo yêu cầu người dùng)**:
     - Biển tên từng phân khu treo trên cao (`RECEIVING`, `KHO MÁT 2–6°C`, `KHO THƯỜNG`, `SHIPPING`...).
     - Nhãn **Tên dãy kệ** ở đầu mỗi dãy (`DÃY A01` .. `DÃY A08`).
     - Nhãn **Tên cột / khoang** dọc theo kệ (`B01` .. `B06`).
     - Nhãn **Tên tầng** dọc theo cột khung kệ (`Tầng L1` .. `Tầng L5`).
     - Khi hover/click vào bất kỳ ô/pallet nào: hiện tooltip + panel chi tiết (Mã vị trí `CL-A01-B02-L2-P01`, SKU, Tên hàng, Số lượng, Trọng lượng `kg`, NSX/HSD, RFID EPC, Trạng thái).
   - **Mã màu trạng thái đồng nhất với `SƠ ĐỒ KHO.xlsx`**:
     - `Trống`: khung xám nhạt trong suốt.
     - `Đang dùng`: xanh dương Vinamilk.
     - `Đầy`: xanh đậm / cam tùy mức.
     - `Cận hạn`: vàng hổ phách nhấp nháy nhẹ / viền cảnh báo.
     - `Hết hạn`: đỏ.
     - `Khóa`: xám gạch chéo + biểu tượng khóa.
   - **Hệ thống Animation rõ ràng**:
     - **AS/RS Stacker Crane (Exyz)**: chạy mượt dọc theo đường ray giữa các cặp dãy kệ (`A01–A02`, `A03–A04`, `A05–A06`, `A07–A08`), cabin nâng hạ theo trục `Y` đúng tọa độ tầng `L1..L5` và vươn càng lấy/đặt pallet khi thực hiện lệnh Nhập kho (Putaway) hoặc Xuất kho (Picking).
     - **Robot AGV / Xe nâng điện**: di chuyển theo đường vạch kẻ sàn từ cửa `RC` → `QC` → đầu dãy kệ (khi nhập) hoặc từ đầu dãy kệ → `PK/SG` → cửa `SH` (khi xuất), có chở khối pallet trên càng/lưng khi có tải.
     - **Chế độ Playback & Tương tác**: nút `Demo Luồng Nhập`, `Demo Luồng Xuất`, điều chỉnh tốc độ (`0.5x / 1x / 2x`), nút **Tìm kiếm SKU / Quét Camera để bay Camera 3D & phát sáng (Highlight) đúng vị trí pallet trên kệ**, bộ lọc chế độ xem (`Trạng thái`, `Phân loại ABC`, `Bản đồ nhiệt độ`, `Ẩn/Hiện tầng L1..L5`).
   - **Sơ đồ 2D cắt tầng (`WarehouseMap2D`)**: xem dạng ma trận 2D từng tầng `L1..L5` giống hệt sheet `SoDo` trong `SƠ ĐỒ KHO.xlsx`, hỗ trợ tra cứu SKU và khóa/mở khóa vị trí nhanh.

### M5. Bước 3 — Quản lý Kiểm kho (Inventory Audit)
1. **Tạo phiên kiểm kê**: chọn phạm vi (`Toàn kho`, `Theo khu vực CL/ST`, hoặc `Theo nhóm ABC` / Cycle Count).
2. **Thu thập số lượng thực tế (3 cách)**:
   - Nhập số lượng thực tế trực tiếp từng vị trí.
   - **Quét Camera Barcode/QR** tại kệ để tăng tốc kiểm đếm & xác minh đúng SKU tại đúng vị trí.
   - **Giả lập quét đầu đọc RFID cầm tay** theo dãy kệ (quét hàng loạt các thẻ EPC trong 1 dãy).
   - Chụp ảnh bằng chứng từ Camera nếu phát hiện hàng hỏng/mất nhãn/đổ vỡ.
3. **Đối chiếu & Xử lý chênh lệch (`shared_core/audit.py`)**:
   - Tự động tính: `Chênh lệch = Thực tế - Sổ sách`, phân loại `Khớp / Thừa / Thiếu (Thất thoát) / Hư hỏng / Cận hạn`, tính giá trị thất thoát (VNĐ) và **Độ chính xác tồn kho (`IRA % = Số vị trí khớp / Tổng vị trí kiểm × 100%`)**.
   - Xuất **Biên bản kiểm kê hàng hóa**, cho phép người quản lý bấm **"Duyệt điều chỉnh sổ sách"** → tự động cập nhật tồn kho thực tế và ghi bút toán điều chỉnh vào **Thẻ kho (`S08-DNN`)**.

### M6. Bước 4 — Xuất kho & Mô phỏng Đóng Container Lạnh 3D
1. **Lập lệnh xuất & Chọn lô (Picking)**:
   - Tạo đơn xuất cho đại lý/siêu thị (vd: Co.opmart, WinMart, Bách Hóa Xanh).
   - Hệ thống tự động phân bổ các lô/vị trí theo chiến lược đã chọn (**FEFO** mặc định cho Vinamilk, hỗ trợ **FIFO / LIFO / Đích danh**), sinh **Picking List** theo thứ tự đường đi ngắn nhất.
   - **Xác thực xuất kho qua Camera**: khi quét Barcode/QR pallet để xuất, nếu người dùng quét nhầm lô có HSD xa hơn lô khác đang sắp hết hạn (vi phạm FEFO), hệ thống phát **cảnh báo đỏ "VI PHẠM FEFO"** và gợi ý đúng vị trí lô cần lấy trước.
   - **Tính giá trị hàng hóa xuất kho (`shared_core/valuation.py`)**: hỗ trợ đủ 3 phương pháp chuẩn Slide Chương 4 (**Thực tế đích danh**, **FIFO**, **Bình quân gia quyền cuối kỳ**).
   - Hoàn tất xuất kho → sinh **Phiếu xuất kho (Mẫu 02-VT)**, **Packing List**, trừ tồn vị trí (cập nhật 3D/2D + kích hoạt animation Crane/AGV xuất hàng) và ghi **Thẻ kho (`S08-DNN`)**.
2. **Mô phỏng Đóng Container 3D (`ContainerScene3D`)**:
   - **Chọn loại Container**:
     - `20ft Reefer` (Container lạnh — kích thước lòng: `5.44 × 2.29 × 2.27 m`, tải trọng max `27.400 kg`).
     - `40ft Reefer` (Container lạnh — kích thước lòng: `11.56 × 2.29 × 2.50 m`, tải trọng max `29.500 kg`).
     - `20ft DC` (`5.90 × 2.35 × 2.39 m`, max `28.200 kg`), `40ft DC` (`12.03 × 2.35 × 2.39 m`, max `28.750 kg`), `40ft HC` (`12.03 × 2.35 × 2.69 m`, max `28.600 kg`).
   - **Thuật toán xếp hàng 3D (`shared_core/container_packing.py`)**:
     - Xếp pallet/kiện từ danh sách hàng của Phiếu xuất kho (hỗ trợ xoay 90° trên mặt phẳng sàn, cho phép/cấm xếp chồng `stackable` theo thuộc tính SKU, ưu tiên hàng nặng ở dưới/trước, kiểm tra không vượt giới hạn tải trọng & kích thước lòng cont).
     - Tính toán các chỉ số kỹ thuật:
       - Tổng số pallet/kiện xếp được vs còn dư (nếu tràn cont → cảnh báo cần thêm cont).
       - **Tỷ lệ lấp đầy thể tích (%)** & **Tỷ lệ sử dụng tải trọng (%)**.
       - **Tọa độ Trọng tâm (Center of Gravity — CoG)** theo trục dài `X` và trục ngang `Y`, cảnh báo nếu lệch khỏi tâm an toàn (`> 10%` chiều dài hoặc `> 5%` chiều rộng).
   - **Giao diện 3D & Animation**:
     - Vẽ khung Container mở vách hông/mái trong suốt để nhìn rõ bên trong, có điểm đánh dấu trục **Trọng tâm CoG** trên sàn cont.
     - **Animation từng bước (Step-by-step Loading)**: nút `Play / Pause`, thanh trượt `Bước 1..N` để xem từng pallet trượt vào đúng tọa độ `(x, y, z)`, hiển thị nhãn SKU và trọng lượng trên mỗi pallet.
     - Xuất **Sơ đồ đóng Container (Container Load Plan)** dạng bảng tọa độ + ảnh/bản in A4.

### M7. Tích hợp Camera, Bộ Chứng từ, Dashboard KPI & Công cụ Phân tích
1. **Chi tiết 5 điểm chạm Camera thực tế**:
   - Dùng `html5-qrcode` (hỗ trợ cả Webcam laptop lẫn quét trực tiếp tem nhãn từ màn hình điện thoại) + WebRTC `getUserMedia` chụp ảnh lưu base64/file vào `app_vinamilk/backend/data/uploads/`.
   - 5 vị trí tích hợp:
     1. **Nhập kho (`Inbound`)**: Quét Barcode/QR trên thùng/pallet để tự điền SKU/lô & đếm nhanh.
     2. **Tra cứu tại Kho 3D/2D (`Locate`)**: Quét mã bất kỳ → tự động lọc và bay camera 3D tới đúng vị trí pallet trên kệ.
     3. **Kiểm kho (`Audit`)**: Quét liên tục để cộng dồn số lượng thực tế từng vị trí.
     4. **Xuất kho (`Outbound`)**: Quét xác thực đúng lô FEFO, cảnh báo tức thời nếu lấy sai lô.
     5. **Chụp ảnh bằng chứng (`QC / Audit Snapshot`)**: Đính kèm ảnh vào Biên bản QC nhập kho hoặc Biên bản kiểm kê.
   - **Cơ chế dự phòng an toàn (Fallback)**: Mọi modal Camera luôn có nút **"Giả lập quét mã (Demo Mode)"** và ô nhập tay mã SKU/EAN-13/RFID để thuyết trình không bao giờ bị kẹt nếu phòng học thiếu sáng hoặc thiết bị không có camera.
2. **Bộ Chứng từ chuẩn Thông tư 200 & 133 (Xem trước, In A4 / Lưu PDF, Xuất Excel)**:
   - `01-VT`: Phiếu nhập kho (Thông tư `200/2014/TT-BTC`).
   - `02-VT`: Phiếu xuất kho (Thông tư `200/2014/TT-BTC`).
   - `S08-DNN`: Thẻ kho / Sổ kho theo từng SKU (Thông tư `133/2016/TT-BTC`).
   - Biên bản kiểm nhận / QC hàng hóa nhập kho (kèm ảnh chụp bằng chứng & nhiệt độ nhận).
   - Biên bản kiểm kê hàng hóa (đối chiếu sổ sách – thực tế – thất thoát).
   - Bảng kê chi tiết đóng gói (`Packing List`).
   - Sơ đồ đóng Container (`Container Load Plan`).
   - Bộ Tem nhãn SKU / EAN-13 / EAN-14 / QR / RFID EPC (in/hiển thị để test Camera).
3. **Dashboard KPI & Công cụ Chương 1–2–4**:
   - **Thống kê thực tế**: Tổng số vị trí, số vị trí đang dùng/trống/cận hạn/khóa, **Tổng số pallet hiện có**, **Tổng trọng lượng toàn kho (tấn & kg)**, tỷ lệ lấp đầy (%), phân bổ theo kho mát `CL` vs kho thường `ST`.
   - **Phân tích ABC (Pareto)** & biểu đồ giá trị tồn kho.
   - **Chỉ số Vòng quay hàng tồn kho (`IT`)**: $\text{IT} = \frac{\text{Giá trị hàng xuất/bán}}{\text{Giá trị hàng tồn kho bình quân}}$.
   - **Máy tính Mô hình Quản trị Tồn kho (Chương 2)**:
     - EOQ cơ bản ($Q^* = \sqrt{\frac{2DS}{H}}$), tổng chi phí $TC$, số lần đặt hàng, chu kỳ đặt hàng $T$.
     - EOQ giao hàng không liên tục (EPQ: $Q^* = \sqrt{\frac{2DS}{H(1 - d/p)}}$).
     - EOQ chiết khấu theo sản lượng (cả trường hợp $H = \text{const}$ và $H \neq \text{const}$).
     - Điểm đặt hàng lại ($\text{ROP} = d \times L + SS$).
   - **Checklist 5S & An toàn PCCC kho lạnh/kho thường** (theo Chương 4 & slide cuối).

---

## 4. Database Schema (SQLite — 13 Bảng)

1. **`warehouse_configs`**: `id (PK)`, `name`, `length_m`, `width_m`, `usable_height_m`, `deducted_area_m2`, `rack_type`, `aisle_width_m`, `rack_depth_m`, `pallet_length_m`, `pallet_width_m`, `pallet_height_m`, `safety_clearance_m`, `max_pallet_weight_kg`, `max_level_weight_kg`, `calc_aisles`, `calc_bays_per_aisle`, `calc_levels`, `calc_total_pallets`, `calc_total_weight_kg`, `created_at`, `updated_at`.
2. **`zones`**: `id (PK)`, `code (UNIQUE: RC, QC, CL, ST, PK, PA, SG, SH, OF)`, `name`, `zone_type`, `temp_min_c`, `temp_max_c`, `color_hex`, `description`.
3. **`locations`**: `id (PK)`, `zone_id (FK->zones.id)`, `aisle (e.g. A01)`, `bay (B01)`, `level (L1)`, `bin (P01)`, `short_code (ST-A01-B01)`, `location_code (UNIQUE: CL-A01-B01-L1-P01)`, `max_capacity_units`, `max_weight_kg`, `is_locked (bool)`, `lock_reason`, `pos_x`, `pos_y`, `pos_z`, `abc_zone (A/B/C)`.
4. **`products`**: `id (PK)`, `sku (UNIQUE)`, `name`, `category`, `unit`, `units_per_pallet`, `unit_weight_kg`, `pallet_gross_weight_kg`, `length_cm`, `width_cm`, `height_cm`, `ean13 (UNIQUE)`, `ean14`, `storage_zone_type (CL/ST)`, `temp_requirement`, `shelf_life_days`, `abc_class (A/B/C)`, `unit_cost_vnd`, `handling_symbols_json`, `stackable (bool)`, `rop_units`, `safety_stock_units`, `created_at`.
5. **`rfid_tags`**: `id (PK)`, `epc_code (UNIQUE)`, `lot_id (FK->inventory_lots.id)`, `assigned_at`, `status (ACTIVE/RELEASED)`.
6. **`inventory_lots`**: `id (PK)`, `lot_code (UNIQUE)`, `product_id (FK->products.id)`, `location_id (FK->locations.id, NULLABLE)`, `pallet_code (UNIQUE)`, `qty_units`, `weight_kg`, `unit_cost_vnd`, `mfg_date`, `exp_date`, `received_at`, `status (IN_STOCK/RESERVED/DEPLETED/QUARANTINE)`.
7. **`inbound_orders`**: `id (PK)`, `doc_number (UNIQUE: PNK-...)`, `source_type (PRODUCTION/SUPPLIER)`, `source_name`, `deliverer_name`, `vehicle_no`, `container_no`, `seal_no`, `seal_intact (bool)`, `arrival_temp_c`, `status (DRAFT/QC_CHECK/COMPLETED)`, `discrepancy_note`, `evidence_image_path`, `created_at`, `completed_at`.
8. **`inbound_items`**: `id (PK)`, `inbound_order_id (FK)`, `product_id (FK)`, `lot_code`, `mfg_date`, `exp_date`, `doc_qty (Cột 1)`, `actual_qty (Cột 2)`, `unit_price_vnd`, `target_location_id (FK, NULLABLE)`.
9. **`outbound_orders`**: `id (PK)`, `doc_number (UNIQUE: PXK-...)`, `customer_name`, `customer_address`, `reason`, `strategy (FEFO/FIFO/LIFO/SPECIFIC)`, `valuation_method (SPECIFIC/FIFO/WEIGHTED_AVG)`, `status (DRAFT/PICKING/PACKED/SHIPPED)`, `total_amount_vnd`, `created_at`, `shipped_at`.
10. **`outbound_items`**: `id (PK)`, `outbound_order_id (FK)`, `product_id (FK)`, `lot_id (FK->inventory_lots.id, NULLABLE)`, `requested_qty (Cột 1)`, `actual_qty (Cột 2)`, `unit_price_vnd`, `line_total_vnd`, `fefo_verified (bool)`.
11. **`stock_cards`**: `id (PK)`, `product_id (FK)`, `tx_date`, `doc_number`, `tx_type (IN/OUT/AUDIT_ADJ)`, `description`, `qty_in`, `qty_out`, `balance_after`, `unit_cost_vnd`, `created_at`.
12. **`audit_sessions`**: `id (PK)`, `audit_code (UNIQUE: KK-...)`, `scope_type (FULL/ZONE/ABC)`, `scope_value`, `status (IN_PROGRESS/COMPLETED/APPROVED)`, `ira_percent`, `total_variance_value_vnd`, `created_by`, `created_at`, `approved_at`.
    *(kèm bảng con **`audit_items`**: `id (PK)`, `audit_session_id (FK)`, `location_id (FK)`, `lot_id (FK, NULLABLE)`, `product_id (FK, NULLABLE)`, `book_qty`, `actual_qty`, `variance_qty`, `variance_type (MATCH/SURPLUS/LOSS/DAMAGED/EXPIRED)`, `variance_value_vnd`, `evidence_image_path`, `note`).*
13. **`container_plans`**: `id (PK)`, `plan_code (UNIQUE: CONT-...)`, `outbound_order_id (FK, NULLABLE)`, `container_type (20FT_REEFER/40FT_REEFER/20FT_DC/40FT_DC/40FT_HC)`, `inner_l_cm`, `inner_w_cm`, `inner_h_cm`, `max_payload_kg`, `total_cargo_weight_kg`, `volume_utilization_pct`, `weight_utilization_pct`, `cog_x_cm`, `cog_y_cm`, `cog_z_cm`, `is_balanced (bool)`, `placements_json`, `unplaced_json`, `created_at`.

*(Ghi chú: Tách `audit_items` là bảng thứ 14 độc lập để chuẩn hóa 3NF cho `audit_sessions`).*

---

## 5. API Contract (FastAPI — Prefix `/api`)

| Nhóm | Method & Endpoint | Chức năng |
|---|---|---|
| **System / Demo** | `GET /api/health` | Kiểm tra trạng thái server & DB |
| | `POST /api/demo/reset` | Khôi phục toàn bộ dữ liệu mẫu Vinamilk về trạng thái chuẩn thuyết trình |
| **M1: Warehouse** | `GET /api/warehouse/config` | Lấy cấu hình kho hiện tại & kết quả tính 4 bước |
| | `POST /api/warehouse/calculate-capacity` | Tính thử công thức 4 bước (không lưu DB) |
| | `POST /api/warehouse/apply-config` | Áp dụng cấu hình mới & tái sinh sơ đồ vị trí |
| | `GET /api/warehouse/map` | Lấy toàn bộ 9 khu, danh sách vị trí, trạng thái (Trống/Đang dùng/Đầy/Cận hạn/Khóa), tổng pallet & tổng trọng lượng |
| | `PATCH /api/warehouse/locations/{id}/lock` | Khóa / mở khóa vị trí |
| **M2: Products & Coding** | `GET /api/products`, `POST /api/products`, `PUT /api/products/{id}` | Quản lý danh mục SKU, tự sinh EAN-13/EAN-14/SKU |
| | `POST /api/coding/generate` | Sinh chuỗi SKU, EAN-13 (check digit), EAN-14, RFID EPC-96 |
| | `GET /api/coding/lookup/{code}` | Tra cứu nhanh bằng mã SKU / EAN-13 / Barcode Pallet / RFID EPC (phục vụ Camera) |
| **M3: Inbound** | `GET /api/inbound`, `POST /api/inbound` | Danh sách & tạo phiếu yêu cầu nhập kho |
| | `POST /api/inbound/{id}/complete` | Kiểm đếm thực nhập, kiểm tra seal/nhiệt độ, sinh `01-VT` & ghi `S08-DNN` |
| **M4: Putaway & Sim** | `POST /api/putaway/suggest` | Gợi ý vị trí tối ưu theo `FEFO / FIFO / LIFO / ABC / JIT` |
| | `POST /api/putaway/assign` | Xếp pallet vào vị trí & trả về lộ trình animation (RC → QC → Aisle/Bay/Level) |
| | `POST /api/inventory/move` | Chuyển vị trí pallet (đảo kho) |
| **M5: Audit** | `GET /api/audits`, `POST /api/audits` | Tạo phiên kiểm kê (snapshot tồn sổ sách) |
| | `PUT /api/audits/{id}/items` | Cập nhật số đếm thực tế (nhập tay / Camera / giả lập RFID) |
| | `POST /api/audits/{id}/approve` | Duyệt điều chỉnh tồn kho & ghi `S08-DNN` |
| **M6: Outbound & Cont** | `GET /api/outbound`, `POST /api/outbound` | Tạo đơn xuất kho |
| | `POST /api/outbound/{id}/allocate` | Tự động chọn lô/vị trí theo `FEFO / FIFO / LIFO` |
| | `POST /api/outbound/{id}/verify-scan` | Xác thực Camera quét xuất kho, kiểm tra vi phạm FEFO |
| | `POST /api/outbound/{id}/ship` | Hoàn tất xuất kho, tính giá xuất kho, sinh `02-VT` & `S08-DNN` |
| | `POST /api/container/pack` | Chạy thuật toán xếp Container 3D, tính thể tích, tải trọng & trọng tâm CoG |
| | `GET /api/container/plans` | Lịch sử các phương án đóng container |
| **M7: KPI, EOQ, Docs, Upload** | `GET /api/kpi/dashboard` | Tổng hợp pallet, trọng lượng, tỷ lệ lấp đầy, ABC Pareto, `IT`, cảnh báo |
| | `POST /api/eoq/calculate` | Tính EOQ cơ bản, không liên tục, chiết khấu (`H=const`, `H≠const`), ROP |
| | `GET /api/documents/{doc_type}/{id}/export-xlsx` | Xuất chứng từ ra file `.xlsx` |
| | `GET /api/stock-cards/{product_id}` | Lấy dữ liệu Thẻ kho `S08-DNN` theo SKU |
| | `POST /api/uploads/evidence` | Lưu ảnh chụp bằng chứng từ Camera |

---

## 6. Bộ dữ liệu mẫu Vinamilk (`seed.py`)

Khởi tạo sẵn dữ liệu nhất quán để mở app lên là thấy ngay kho sống động:
- **12 SKU đặc trưng của Vinamilk** phân bổ đủ 3 nhóm **ABC** và 2 vùng nhiệt độ:
  - **Kho mát `CL` (`2–6°C`, Dãy `A01–A04`)**: Sữa chua ăn Có đường 100g, Sữa chua Nha đam 100g, Sữa chua uống Probi 65ml, Sữa tươi thanh trùng 900ml, Phô mai Con Bò Cười / Vinamilk, Kem hộp.
  - **Kho thường `ST` (`18–25°C`, Dãy `A05–A08`)**: Sữa tươi tiệt trùng 100% 180ml (Có đường / Ít đường), Sữa đặc Ông Thọ 380g, Sữa bột Optimum Gold 900g, Nước ép trái cây Vfresh, Đường tinh luyện (NVL).
- **Trạng thái phong phú trên sơ đồ 3D/2D**:
  - Có sẵn ~45–55 pallet đang lưu trên các dãy `A01..A08` (đủ các trạng thái `Đang dùng`, `Đầy`, `Cận hạn ≤ 30 ngày / ≤ 7 ngày`, `Trống`, và `2` vị trí `Khóa` bảo trì).
  - Có sẵn 2 phiếu nhập mẫu, 2 phiếu xuất mẫu, thẻ kho lịch sử để xem được ngay `Vòng quay tồn kho IT` & `ABC Pareto`.
  - Nút **"Reset Dữ liệu Demo"** trên thanh header để khôi phục kho về trạng thái chuẩn trong 1 giây trước khi thuyết trình.

---

## 7. Chiến lược Kiểm thử 2 tầng & Tiêu chí Nghiệm thu (HG-SDAVC)

### 7.1. Tầng 1 — Unit Test & API Integration Test (`pytest`)
- `tests/unit/test_capacity.py`: kiểm chứng đúng 100% số liệu ví dụ trong `Thiết kế kho- tính số pallet.pptx` (kho `20×50m`, cao `9m`, pallet `1000×1200mm`, 6 dãy × 40 pallet × 5 tầng = `1.200` pallet) và cấu hình Vinamilk.
- `tests/unit/test_coding.py`: kiểm chứng Check Digit EAN-13/EAN-14 với mã thực tế (`893...`), tính duy nhất của RFID EPC-96.
- `tests/unit/test_strategies.py`: kiểm chứng sắp xếp thứ tự lô theo `FEFO` vs `FIFO` vs `LIFO`, phân loại `ABC` Pareto (80/15/5), gợi ý vị trí `Putaway` không vi phạm vùng lạnh/tải trọng/ô khóa.
- `tests/unit/test_valuation_and_eoq.py`: kiểm chứng 3 phương pháp tính giá xuất kho khớp bài tập Slide Chương 4 (`Đích danh`, `FIFO`, `Bình quân gia quyền`) và công thức EOQ/ROP Chương 2.
- `tests/unit/test_audit.py`: kiểm chứng tính `variance_qty`, phân loại thừa/thiếu/thất thoát, `IRA %`.
- `tests/unit/test_container_packing.py`: kiểm chứng không giao cắt 3D (AABB non-overlap), không vượt ranh giới thùng cont, không vượt tải trọng tối đa, tính đúng tọa độ trọng tâm `CoG`.
- `tests/integration/test_api_flows.py`: chạy toàn bộ luồng khép kín `Inbound -> Putaway -> Audit -> Outbound (FEFO verify) -> Container Pack -> Stock Card` trên SQLite tạm (không đụng DB thật).

### 7.2. Tầng 2 — Normal Run (Chỉ chạy sau khi Tầng 1 pass và Gate 3 đã duyệt)
- Chạy kịch bản đầy đủ trên giao diện thật + API thật, lưu log có Run ID tại `runs/run_<timestamp>_<commit>/summary.json` gồm commit hash, số lượng test pass, kết quả kịch bản 4 bước, số pallet, tổng trọng lượng, hệ số đóng cont.

### 7.3. Các Gate kiểm soát
- **Gate 0**: Duyệt `docs/SPEC.md` (`v0.1 -> v1.0`).
- **Gate 1–2**: Kiểm tra thiết kế chi tiết mỗi module trước khi code.
- **Gate 3**: Smoke Run hoàn chỉnh sau khi xong tính năng.
- **Gate 4**: Audit đối chiếu từng tiêu chí `SPEC v1.0` (`MATCH / MISMATCH / NOT_VERIFIED`).
- **Gate 5**: Nghiệm thu bàn giao cuối kỳ + Kịch bản thuyết trình.

---

## 8. Lộ trình Thực hiện Từng bước (One Prompt = One Step)

1. **Step 1**: Khởi tạo cấu trúc repo + viết toàn bộ `shared_core/` + Unit tests `tests/unit/` + chạy `pytest` xác minh xanh 100%.
2. **Step 2**: Xây dựng `app_vinamilk/backend/` (SQLAlchemy 14 bảng, FastAPI routers, `seed.py` dữ liệu Vinamilk) + `tests/integration/` + chạy `pytest`.
3. **Step 3**: Khởi tạo `app_vinamilk/frontend/` (React + Vite + Tailwind) với Layout chuẩn, Dashboard KPI, Cấu hình kho (4 bước), Danh mục SKU/Barcode/RFID & in tem test, Máy tính EOQ/ROP.
4. **Step 4**: Xây dựng **Mô phỏng 3D Kho Vinamilk (`WarehouseScene3D`)** có nhãn nổi tên dãy/cột/tầng, animation Crane Exyz & AGV, bay camera tới SKU, chuyển đổi 2D cắt tầng.
5. **Step 5**: Xây dựng luồng nghiệp vụ **4 bước** (Nhập kho → Lưu kho → Kiểm kho → Xuất kho) tích hợp **Camera Scanner & Snapshot**.
6. **Step 6**: Xây dựng **Mô phỏng Đóng Container Lạnh 3D (`ContainerScene3D`)**, Bộ chứng từ A4 Print/PDF & Excel chuẩn TT 200/133, và script 1 lệnh `run_vinamilk.py` phục vụ build tĩnh.
7. **Step 7**: Smoke Run (Gate 3) → Normal Run (Tầng 2) → Audit toàn hệ thống (Gate 4) → Hoàn thiện `DEMO_SCRIPT.md` & nghiệm thu (Gate 5).
