# AGENTS.md — Quy ước dự án PM_warehouse_management (HG-SDAVC v3)

## 1. Vai trò & Nguyên tắc chung
- Dự án tuân thủ quy trình **HG-SDAVC v3** (Human-Gated Spec-Driven Agentic Vibe Coding).
- Ngôn ngữ chính: **Python 3.13** (Backend & `shared_core`) và **TypeScript / React 18** (Frontend).
- `docs/SPEC.md` là nguồn sự thật (Source of Truth). Nếu phát hiện code lệch spec, báo cáo ngay cho Human quyết định; không tự ý sửa spec hoặc lách rule.

## 2. Phân quyền quyết định (D1 / D2 / D3)
- **D1 (Bắt buộc Human duyệt)**: Thay đổi phạm vi (scope), kiến trúc tổng thể, schema database, công thức nghiệp vụ đã chốt, xóa/biến đổi dữ liệu thật, sửa `SPEC.md` đã duyệt (`v1.0`).
- **D2 (Đề xuất & chờ duyệt)**: Thêm dependency mới, thay đổi API contract, đổi thuật toán packing/slotting, tách hoặc gộp module lớn.
- **D3 (Tự thực hiện trong phạm vi step)**: Đọc code, viết/chạy unit test & integration test, lint, format, refactor cục bộ, cập nhật docs nội bộ.

## 3. Quy tắc Git & Commit
- **One prompt = One implementation step**.
- **One commit = One logical change**.
- Định dạng commit bắt buộc (Conventional Commits): `<type>(<scope>): <description>`
  - Ví dụ: `feat(shared-core): implement 4-step warehouse capacity calculator`
  - Ví dụ: `test(unit): add EAN-13 check-digit and FEFO strategy tests`
  - Ví dụ: `docs(spec): draft Gate 0 specification v0.1`
- Các `<type>` hợp lệ: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `style`.

## 4. Quy tắc Kiểm thử (Bắt buộc 2 tầng)
1. **Tầng 1 (Unit & Integration Tests)**:
   - Mọi module trong `shared_core/` và endpoint trong `app_vinamilk/backend/` phải có test `pytest`.
   - Test không được ghi đè vào DB thật (`vinamilk_wms.db`) hay thư mục `runs/` thật; luôn dùng fixture DB tạm (`tmp_path` hoặc in-memory SQLite).
   - Không dùng dữ liệu giả hardcode để đánh tráo logic chứng minh chức năng; không sửa/xóa assertion để ép test pass.
2. **Tầng 2 (Normal Run)**:
   - Chỉ chạy khi Tầng 1 pass toàn bộ và Gate 3 đã duyệt.
   - Mỗi lần chạy lưu tại `runs/run_<timestamp>/` kèm Run ID, commit hash, cấu hình và kết quả kiểm chứng, tuyệt đối không ghi đè log cũ.

## 5. Chuẩn Code
- **Python**: Tuân thủ PEP 8, đầy đủ type hints, docstring ngắn cho hàm/class public, xử lý lỗi rõ ràng (cấm bare `except:`), không hardcode secret.
- **TypeScript / React**: Strict type checking, tách rõ API client / state / 3D rendering components, không để logic tính toán nghiệp vụ cốt lõi nằm rải rác ở UI (phải gọi từ backend/`shared_core`).

## 6. Quy tắc Gate
- Dừng báo cáo và chờ Human xác nhận tại **Gate 0** (Spec), **Gate 1–2** (Design từng bước lớn nếu có thay đổi), **Gate 3** (Smoke Run), **Gate 4** (Audit), **Gate 5** (Nghiệm thu).
