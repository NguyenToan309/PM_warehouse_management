# Vinamilk Smart WMS 3D — Phần mềm Giả lập Quản trị Kho hàng & Tồn kho

Đồ án học phần **Quản trị kho hàng và tồn kho (`416038`)** — Trường ĐH Giao thông Vận tải TP.HCM (GVHD: ThS. Trần Văn Tuyến).

## 1. Khởi chạy nhanh 1 lệnh (Chế độ Offline hoàn toàn)
- **Cách 1 (Khuyên dùng trên Windows)**: Bấm đúp file `start_vinamilk_wms.bat`
- **Cách 2 (Terminal)**:
  ```powershell
  .\.venv\Scripts\python.exe run_vinamilk.py
  ```
Trình duyệt tự động mở tại `http://127.0.0.1:8001`. Bấm **"Reset Dữ liệu Demo"** ở góc trên bên phải bất cứ lúc nào để khôi phục kho về trạng thái chuẩn thuyết trình.

## 2. Các phân hệ chính (Đầy đủ 4 bước & 7 yêu cầu môn học)
1. **Tổng quan KPI & ABC Pareto**: Tổng số pallet, tổng trọng lượng (tấn/kg), tỷ lệ lấp đầy, phân tách Kho Mát `CL (2–6°C)` vs Kho Thường `ST (18–25°C)`, vòng quay tồn kho `IT`, cảnh báo cận hạn FEFO & tồn thấp `≤ ROP`.
2. **Tính toán Sức chứa 4 Bước**: Theo đúng slide *Thiết kế kho - tính số pallet* (kèm Preset AS/RS Vinamilk `240` pallet và Preset Slide `1.200` pallet).
3. **Danh mục SKU, Barcode (GS1 EAN-13/14) & RFID EPC-96**: Sinh mã tự động đúng thuật toán Check Digit Modulo 10, gắn ký mã hiệu bảo quản và mở **Tem nhãn QR/Barcode test Camera**.
4. **Mô phỏng Kho 3D AS/RS & Sơ đồ 2D cắt tầng**:
   - Đầy đủ **9 phân khu** (`RC, QC, CL, ST, PK, PA, SG, SH, OF`), vạch kẻ 5S.
   - Hiện rõ **tên Dãy (`A01–A08`), tên Cột (`B01–B06`), tên Tầng (`L1–L5`)**.
   - **Animation mượt**: 4 cần trục **Stacker Crane Exyz** & 2 **xe AGV**, tìm kiếm/quét Camera bay tới vị trí pallet.
5. **Quy trình 4 bước tích hợp Camera**:
   - **Bước 1 — Nhập kho**: Kiểm seal, nhiệt độ xe lạnh, đối chiếu chứng từ vs thực nhập, chụp ảnh QC, sinh `01-VT`.
   - **Bước 2 — Lưu kho (Putaway)**: Gợi ý vị trí theo `FEFO / FIFO / LIFO / ABC / JIT`.
   - **Bước 3 — Kiểm kho**: Đối chiếu sổ sách – thực tế – thất thoát, quét Camera/giả lập RFID, tính `IRA %`, duyệt điều chỉnh `S08-DNN`.
   - **Bước 4 — Xuất kho & Đóng Container Lạnh 3D**: Picking list, **quét Camera cảnh báo đỏ nếu vi phạm FEFO**, tính giá xuất kho (`FIFO / Bình quân gia quyền / Đích danh`), sinh `02-VT` và mô phỏng xếp Container `20ft/40ft Reefer` kèm **Trọng tâm CoG**.
6. **Máy tính EOQ / EPQ / Chiết khấu / ROP & Checklist 5S/PCCC**.
7. **Bộ Chứng từ A4 & Excel (`.xlsx`)**: Mẫu `01-VT`, `02-VT` (TT 200/2014/TT-BTC), `S08-DNN` (TT 133/2016/TT-BTC), Biên bản kiểm kê, Sơ đồ đóng Container.

## 3. Kiểm thử (2 tầng HG-SDAVC)
- **Tầng 1 (Unit & Integration `pytest`)**:
  ```powershell
  .\.venv\Scripts\pytest -v
  ```
- **Build Frontend**:
  ```powershell
  cd app_vinamilk\frontend
  npm run build
  ```
- **Tầng 2 (Normal Run lưu log tại `runs/`)**:
  Chạy `run_vinamilk.py` ở 1 terminal, sau đó chạy:
  ```powershell
  .\.venv\Scripts\python.exe scripts\run_normal_verification.py
  ```
