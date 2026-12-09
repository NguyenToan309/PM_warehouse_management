import { useEffect, useState } from "react";
import { Calculator, CheckCircle2, Layers, Save, Warehouse } from "lucide-react";
import { wmsApi } from "../api/client";
import type { CapacityCalcResponse, WarehouseConfig } from "../types/wms";

interface WarehouseConfigPageProps {
  refreshTick: number;
  onConfigSaved: () => void;
}

export function WarehouseConfigPage({ refreshTick, onConfigSaved }: WarehouseConfigPageProps) {
  const [form, setForm] = useState({
    name: "Kho Thông minh AS/RS Vinamilk (Mô hình thu nhỏ)",
    usable_length_m: 48,
    usable_width_m: 30,
    usable_height_m: 9,
    aisle_width_m: 2.2,
    rack_depth_m: 1.2,
    pallet_length_m: 1.0,
    pallet_width_m: 1.2,
    pallet_height_m: 1.5,
    safety_clearance_m: 0.3,
    max_pallet_weight_kg: 1000,
    max_level_weight_kg: 6000,
    deducted_area_m2: 120,
    rack_length_m: "" as string | number,
    total_aisle_width_m: "" as string | number,
    rack_type: "ASRS_SELECTIVE",
  });

  const [preview, setPreview] = useState<CapacityCalcResponse | null>(null);
  const [savedConfig, setSavedConfig] = useState<WarehouseConfig | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void wmsApi
      .getWarehouseConfig()
      .then((cfg) => {
        setSavedConfig(cfg);
        setForm((prev) => ({
          ...prev,
          name: cfg.name,
          usable_length_m: cfg.length_m,
          usable_width_m: cfg.width_m,
          usable_height_m: cfg.usable_height_m,
          aisle_width_m: cfg.aisle_width_m,
          rack_depth_m: cfg.rack_depth_m,
          pallet_length_m: cfg.pallet_length_m,
          pallet_width_m: cfg.pallet_width_m,
          pallet_height_m: cfg.pallet_height_m,
          safety_clearance_m: cfg.safety_clearance_m,
          max_pallet_weight_kg: cfg.max_pallet_weight_kg,
          max_level_weight_kg: cfg.max_level_weight_kg,
          deducted_area_m2: cfg.deducted_area_m2,
          rack_type: cfg.rack_type,
        }));
      })
      .catch(() => {});
  }, [refreshTick]);

  const buildPayload = () => ({
    ...form,
    rack_length_m: form.rack_length_m === "" ? null : Number(form.rack_length_m),
    total_aisle_width_m: form.total_aisle_width_m === "" ? null : Number(form.total_aisle_width_m),
    regenerate_grid: false,
  });

  const handleCalculate = async () => {
    setError(null);
    setMessage(null);
    try {
      const res = await wmsApi.calculateCapacity(buildPayload());
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tính toán sức chứa");
    }
  };

  const handleApply = async () => {
    setError(null);
    setMessage(null);
    try {
      const res = await wmsApi.applyWarehouseConfig(buildPayload());
      setSavedConfig(res.config);
      setPreview(res.calc);
      setMessage("Đã lưu cấu hình sức chứa kho thành công.");
      onConfigSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi lưu cấu hình");
    }
  };

  const applySlidePreset = () => {
    setForm({
      name: "Ví dụ Slide Thiết kế Kho (1.000 m² — 1.200 Pallet)",
      usable_length_m: 50,
      usable_width_m: 30,
      usable_height_m: 9,
      aisle_width_m: 3.5,
      rack_depth_m: 2.2,
      pallet_length_m: 1.0,
      pallet_width_m: 1.2,
      pallet_height_m: 1.5,
      safety_clearance_m: 0.3,
      max_pallet_weight_kg: 1000,
      max_level_weight_kg: 6000,
      deducted_area_m2: 0,
      rack_length_m: 48,
      total_aisle_width_m: 16.8,
      rack_type: "SELECTIVE",
    });
  };

  const applyVinamilkPreset = () => {
    setForm({
      name: "Kho Thông minh AS/RS Vinamilk (Mô hình thu nhỏ 8 dãy)",
      usable_length_m: 48,
      usable_width_m: 30,
      usable_height_m: 9,
      aisle_width_m: 2.2,
      rack_depth_m: 1.2,
      pallet_length_m: 1.0,
      pallet_width_m: 1.2,
      pallet_height_m: 1.5,
      safety_clearance_m: 0.3,
      max_pallet_weight_kg: 1000,
      max_level_weight_kg: 6000,
      deducted_area_m2: 120,
      rack_length_m: "",
      total_aisle_width_m: "",
      rack_type: "ASRS_SELECTIVE",
    });
  };

  const display = preview || (savedConfig
    ? {
        calc_aisles: savedConfig.calc_aisles,
        calc_bays_per_aisle: savedConfig.calc_bays_per_aisle,
        calc_levels: savedConfig.calc_levels,
        calc_total_pallets: savedConfig.calc_total_pallets,
        calc_total_weight_kg: savedConfig.calc_total_weight_kg,
        calc_total_weight_tons: savedConfig.calc_total_weight_kg / 1000,
        effective_area_m2: savedConfig.length_m * savedConfig.width_m - savedConfig.deducted_area_m2,
        volume_m3: (savedConfig.length_m * savedConfig.width_m - savedConfig.deducted_area_m2) * savedConfig.usable_height_m,
      }
    : null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Bài toán Tính toán Sức chứa Kho (4 Bước)</h2>
          <p className="text-xs text-slate-500">
            Theo slide &ldquo;Thiết kế kho - tính số pallet&rdquo;: Diện tích &amp; Chiều cao hữu dụng → Pallet &amp; Tải trọng → 4 bước tính
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={applyVinamilkPreset}
            className="rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
          >
            Preset AS/RS Vinamilk
          </button>
          <button
            onClick={applySlidePreset}
            className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            Preset Ví dụ Slide (1.200 Pallet)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Inputs */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tên mô hình kho</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
              />
            </div>

            {[
              ["Chiều dài kho L (m)", "usable_length_m"],
              ["Chiều rộng kho W (m)", "usable_width_m"],
              ["Chiều cao hữu dụng H (m)", "usable_height_m"],
              ["Diện tích trừ hao cột/PCCC (m²)", "deducted_area_m2"],
              ["Chiều rộng lối đi xe nâng/crane (m)", "aisle_width_m"],
              ["Chiều sâu dãy kệ (m)", "rack_depth_m"],
              ["Chiều dài pallet (m)", "pallet_length_m"],
              ["Chiều rộng pallet (m)", "pallet_width_m"],
              ["Chiều cao pallet hàng (m)", "pallet_height_m"],
              ["Khoảng hở an toàn (m)", "safety_clearance_m"],
              ["Tải trọng tối đa 1 pallet (kg)", "max_pallet_weight_kg"],
              ["Tải trọng tối đa 1 tầng beam (kg)", "max_level_weight_kg"],
            ].map(([label, key]) => (
              <div key={key}>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{label}</label>
                <input
                  type="number"
                  step="0.1"
                  value={form[key as keyof typeof form]}
                  onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
                />
              </div>
            ))}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chiều dài dãy kệ tùy chỉnh (m, bỏ trống = L)
              </label>
              <input
                type="number"
                step="0.1"
                placeholder="Mặc định = L"
                value={form.rack_length_m}
                onChange={(e) => setForm({ ...form, rack_length_m: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tổng bề rộng lối đi cố định (m, tùy chọn)
              </label>
              <input
                type="number"
                step="0.1"
                placeholder="Tự động theo chu kỳ"
                value={form.total_aisle_width_m}
                onChange={(e) => setForm({ ...form, total_aisle_width_m: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
          {message && (
            <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {message}
            </p>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => void handleCalculate()}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
            >
              <Calculator className="h-4 w-4" />
              Tính thử 4 bước
            </button>
            <button
              onClick={() => void handleApply()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0c3c66]"
            >
              <Save className="h-4 w-4" />
              Lưu cấu hình vào DB
            </button>
          </div>
        </div>

        {/* Step-by-Step Output */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center gap-2 text-[#0F4C81]">
            <Warehouse className="h-5 w-5" />
            <h3 className="font-bold">Kết quả Tính toán 4 Bước</h3>
          </div>

          {display && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="text-xs font-bold uppercase text-sky-700">Bước 1: Số dãy kệ theo chiều rộng</span>
                <p className="mt-1 text-2xl font-bold text-slate-900">{display.calc_aisles} dãy kệ</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="text-xs font-bold uppercase text-sky-700">Bước 2: Số vị trí pallet / dãy / tầng</span>
                <p className="mt-1 text-2xl font-bold text-slate-900">{display.calc_bays_per_aisle} pallet / dãy</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="text-xs font-bold uppercase text-sky-700">Bước 3: Số tầng kệ theo chiều cao hữu dụng</span>
                <p className="mt-1 text-2xl font-bold text-slate-900">{display.calc_levels} tầng</p>
              </div>
              <div className="rounded-xl border-2 border-[#0F4C81] bg-sky-50 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#0F4C81]">
                  <Layers className="h-4 w-4" />
                  Bước 4: Tổng Sức chứa &amp; Trọng lượng Thiết kế
                </div>
                <p className="mt-1 text-3xl font-extrabold text-[#0F4C81]">
                  {new Intl.NumberFormat("vi-VN").format(display.calc_total_pallets)} pallet
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-700">
                  Tổng tải trọng tối đa: {new Intl.NumberFormat("vi-VN").format(display.calc_total_weight_tons)} tấn (
                  {new Intl.NumberFormat("vi-VN").format(display.calc_total_weight_kg)} kg)
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Diện tích hữu dụng: {display.effective_area_m2} m² • Thể tích: {display.volume_m3} m³
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
