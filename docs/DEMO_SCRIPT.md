# Kịch bản Thuyết trình & Demo Phần mềm (10–12 phút)

> Chuẩn bị trước khi lên trình bày:
> 1. Chạy `start_vinamilk_wms.bat` → mở `http://127.0.0.1:8001`.
> 2. Bấm **"Reset Dữ liệu Demo"** ở góc phải trên để đảm bảo kho sạch, đúng `48` pallet mẫu.
> 3. (Tuỳ chọn nếu dùng điện thoại quét Camera) Vào tab **SKU / Barcode / RFID**, bấm **"Tem nhãn / QR"** ở 1 sản phẩm để chụp lại trên điện thoại sẵn sàng đưa trước Webcam laptop.

---

## Phần 1 — Giới thiệu & Bức tranh Tổng thể (2 phút)
- Mở tab **Tổng quan KPI & ABC**:
  - Chỉ ra 4 chỉ số sống: Tổng `48 / 240` pallet, Tổng trọng lượng (`~27 tấn`), Tỷ lệ lấp đầy, Vòng quay tồn kho (`IT`), tách biệt **Kho Mát `CL (2–6°C)`** và **Kho Thường `ST (18–25°C)`**.
  - Giới thiệu **Biểu đồ ABC Pareto** (nhóm A chiếm ~80% giá trị) và bảng **Cảnh báo Cận hạn FEFO**.
- Mở nhanh tab **Sức chứa 4 bước**:
  - Bấm **"Preset Ví dụ Slide (1.200 Pallet)"** → bấm **"Tính thử 4 bước"** để chứng minh phần mềm tính khớp 100% công thức thầy giảng (`6 dãy × 40 pallet × 5 tầng = 1.200 pallet`), sau đó bấm lại **"Preset AS/RS Vinamilk"**.

## Phần 2 — Bước 1 & Bước 2: Nhập kho, Sinh mã SKU/Barcode/RFID & Mô phỏng Kho 3D (4 phút)
1. **Tab `SKU / Barcode / RFID`**:
   - Mở **Tem nhãn / QR** cho `VNM-SC-100-CD` (Sữa chua ăn Có đường) để chỉ rõ: cấu trúc **SKU**, **GS1 EAN-13** (đầu `893` Việt Nam + Check Digit), **EAN-14**, **RFID EPC-96**, và **Ký mã hiệu bảo quản lạnh**.
2. **Tab `B1: Nhập kho (01-VT)`**:
   - Kiểm tra nhanh thông số **Seal container** & **Nhiệt độ nhận (`4.2°C`)**; thử sửa **Thực nhập** nhỏ hơn **Chứng từ** 2 thùng để phần mềm tự tính cột **Lệch** → bấm **"Xác nhận Nhập kho & Sinh 01-VT"**.
   - Ngay bên dưới khung **Bước 2: Gợi ý Putaway**, chọn chiến lược **FEFO** (hoặc **ABC / JIT**) → bấm **"Gợi ý & Xếp lên Kệ"** để hệ thống tự chọn ô kho mát `CL-...` phù hợp tải trọng & nhiệt độ.
3. **Tab `B2: Kho 3D AS/RS & 2D`**:
   - Cho thấy mô hình **Kho 3D AS/RS Vinamilk** lấy cảm hứng từ Mega Factory Bình Dương: hiện rõ **tên Dãy `A01..A08`, Cột `B01..B06`, Tầng `L1..L5`**, **4 cần trục Crane Exyz** và **2 xe AGV** chạy theo vạch kẻ 5S.
   - Bấm **"Quét Định vị"** (hoặc tìm `VNM-SC-100-CD`) → Camera 3D tự bay tới ô kệ đang chứa pallet đó; bấm nút **"Demo Nhập"** để xem Crane Exyz gắp pallet đưa lên đúng tầng kệ.
   - Chuyển sang **"Sơ đồ 2D Cắt tầng"** để đối chiếu bảng tổng hợp **Pallet & Trọng lượng theo từng Dãy và từng Tầng**.

## Phần 3 — Bước 3: Kiểm kho & Đối chiếu Thất thoát (2 phút)
- Mở tab **`B3: Kiểm kho (IRA %)`**:
  - Chọn `Theo Khu vực -> Kho Mát (CL)` → bấm **"Tạo Phiên Kiểm kê"**.
  - Bấm **"Giả lập Quét RFID"** (hoặc bấm **"Quét Camera"**) → hệ thống tự phát hiện dòng thiếu/thừa → bấm **"Lưu & Tính thất thoát"** để thấy **IRA %** giảm xuống và giá trị thất thoát tính theo VNĐ.
  - Bấm **"Duyệt Điều chỉnh Sổ sách S08-DNN"** để ghi nhận bút toán điều chỉnh vào Thẻ kho.

## Phần 4 — Bước 4: Xuất kho, Chống vi phạm FEFO, Đóng Container 3D & Bộ Chứng từ (3–4 phút)
1. **Tab `B4: Xuất kho (02-VT)`**:
   - Tạo lệnh xuất cho `Co.opmart` (chọn **FEFO** + **Giá FIFO**) → bấm **"Phân bổ Lô (Picking)"**.
   - **Điểm nhấn Camera FEFO**: Bấm **"Quét Camera FEFO"**, thử chọn nút **"Thử quét nhầm lô hạn xa"** → màn hình bật **cảnh báo đỏ `VI PHẠM FEFO`** và chỉ ra đúng lô hết hạn gần nhất cần lấy trước! Sau đó bấm nút **"Quét đúng lô FEFO"** → chuyển sang xanh hợp lệ.
   - Bấm **"Hoàn tất Xuất & Sinh 02-VT"** → bấm nút xanh **"Đóng Container 3D"**.
2. **Tab `Đóng Container Lạnh 3D`**:
   - Chọn **`20ft Reefer (Container Lạnh)`** → bấm **"Tính & Đóng Container 3D"**.
   - Bấm **"Chạy xếp Cont"** để xem từng pallet trượt vào container lạnh, chỉ ra tỷ lệ lấp đầy thể tích (%) và **quả cầu Trọng tâm CoG** nằm ngay tâm cân bằng.
3. **Tab `Bộ Chứng từ TT 200`**:
   - Lần lượt mở nhanh **`01-VT`**, **`02-VT`**, **`S08-DNN`**, **`Biên bản Kiểm kê`**, **`Sơ đồ Đóng Cont`** và bấm **"In A4 / Lưu PDF"** hoặc **"Xuất Excel"** để chốt bài thuyết trình.
