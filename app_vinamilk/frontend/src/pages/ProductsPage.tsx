import { useEffect, useState } from "react";
import { Barcode, Plus, QrCode, Search, Sparkles } from "lucide-react";
import { formatVnd, wmsApi } from "../api/client";
import { BarcodeLabelModal } from "../components/BarcodeLabelModal";
import type { Product } from "../types/wms";

interface ProductsPageProps {
  refreshTick: number;
}

export function ProductsPage({ refreshTick }: ProductsPageProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState<"ALL" | "CL" | "ST">("ALL");
  const [selectedLabel, setSelectedLabel] = useState<Product | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [newSkuForm, setNewSkuForm] = useState({
    brand_code: "VNM",
    category_code: "ST",
    spec_code: "220",
    variant_code: "CD",
    sku: "",
    ean13: "",
    name: "",
    category: "Sữa nước UHT",
    unit: "Thùng",
    units_per_pallet: 48,
    unit_weight_kg: 10.8,
    storage_zone_type: "ST",
    temp_requirement: "18–25°C",
    shelf_life_days: 180,
    abc_class: "B",
    unit_cost_vnd: 340000,
    annual_demand: 4000,
    handling_symbols: ["this_way_up", "keep_dry"],
    stackable: true,
    rop_units: 120,
    safety_stock_units: 40,
  });
  const [previewRfid, setPreviewRfid] = useState<string>("");
  const [previewPallet, setPreviewPallet] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const data = await wmsApi.listProducts();
      setProducts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải danh mục SKU");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTick]);

  const handleAutoGenerate = async () => {
    setError(null);
    try {
      const itemSeq = 200 + products.length + 1;
      const codes = await wmsApi.generateCodes({
        brand_code: newSkuForm.brand_code,
        category_code: newSkuForm.category_code,
        spec_code: newSkuForm.spec_code,
        variant_code: newSkuForm.variant_code,
        item_code: itemSeq,
        pallet_seq: products.length + 1,
      });
      setNewSkuForm((prev) => ({ ...prev, sku: codes.sku, ean13: codes.ean13 }));
      setPreviewRfid(codes.rfid_epc);
      setPreviewPallet(codes.pallet_code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi sinh mã tự động");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await wmsApi.createProduct({
        ...newSkuForm,
        sku: newSkuForm.sku || undefined,
        ean13: newSkuForm.ean13 || undefined,
      });
      setShowCreate(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tạo SKU");
    }
  };

  const filtered = products.filter((p) => {
    if (zoneFilter !== "ALL" && p.storage_zone_type !== zoneFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.sku.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.ean13.includes(q) ||
      p.ean14.includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Danh mục SKU, Mã vạch (EAN-13/14) &amp; Thẻ RFID</h2>
          <p className="text-xs text-slate-500">
            Bấm vào nút &ldquo;Tem nhãn / QR&rdquo; ở mỗi dòng để mở tem test quét Camera trực tiếp
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0c3c66]"
        >
          <Plus className="h-4 w-4" />
          Tạo SKU &amp; Barcode mới
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="space-y-4 rounded-2xl border border-sky-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900">Sinh mã SKU + GS1 EAN-13 + RFID EPC</h3>
            <button
              type="button"
              onClick={() => void handleAutoGenerate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Sparkles className="h-4 w-4" />
              Sinh mã tự động (GS1 Check Digit)
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Hãng</label>
              <input
                value={newSkuForm.brand_code}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, brand_code: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Nhóm (ST/SC/SB...)</label>
              <input
                value={newSkuForm.category_code}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, category_code: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Quy cách</label>
              <input
                value={newSkuForm.spec_code}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, spec_code: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Biến thể</label>
              <input
                value={newSkuForm.variant_code}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, variant_code: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">Tên sản phẩm *</label>
              <input
                required
                placeholder="VD: Sữa tươi Vinamilk Green Farm 180ml"
                value={newSkuForm.name}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Mã SKU (tự sinh nếu trống)</label>
              <input
                value={newSkuForm.sku}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, sku: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">EAN-13 (tự sinh nếu trống)</label>
              <input
                value={newSkuForm.ean13}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, ean13: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Khu bảo quản</label>
              <select
                value={newSkuForm.storage_zone_type}
                onChange={(e) =>
                  setNewSkuForm({
                    ...newSkuForm,
                    storage_zone_type: e.target.value,
                    temp_requirement: e.target.value === "CL" ? "2–6°C" : "18–25°C",
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="ST">Kho Thường (ST: 18–25°C)</option>
                <option value="CL">Kho Mát (CL: 2–6°C)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Phân loại ABC</label>
              <select
                value={newSkuForm.abc_class}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, abc_class: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="A">Nhóm A</option>
                <option value="B">Nhóm B</option>
                <option value="C">Nhóm C</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Đơn vị / Pallet</label>
              <input
                type="number"
                value={newSkuForm.units_per_pallet}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, units_per_pallet: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Đơn giá vốn (VNĐ)</label>
              <input
                type="number"
                value={newSkuForm.unit_cost_vnd}
                onChange={(e) => setNewSkuForm({ ...newSkuForm, unit_cost_vnd: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          {previewRfid && (
            <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-mono text-emerald-800">
              Mã Pallet mẫu: {previewPallet} • Thẻ RFID EPC-96: {previewRfid}
            </div>
          )}
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3c66]"
            >
              Lưu SKU vào Danh mục
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo SKU, tên sản phẩm, mã EAN-13/EAN-14..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {(["ALL", "CL", "ST"] as const).map((z) => (
            <button
              key={z}
              onClick={() => setZoneFilter(z)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                zoneFilter === z ? "bg-[#0F4C81] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {z === "ALL" ? "Tất cả" : z === "CL" ? "Kho Mát (CL)" : "Kho Thường (ST)"}
            </button>
          ))}
        </div>
      </div>

      {/* Products Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">SKU / Tên hàng</th>
              <th className="px-3 py-3">Vùng / ABC</th>
              <th className="px-3 py-3">Barcode EAN-13 / 14</th>
              <th className="px-3 py-3 text-right">Tồn kho</th>
              <th className="px-3 py-3 text-right">Trọng lượng</th>
              <th className="px-3 py-3 text-right">Đơn giá</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="font-mono font-bold text-[#0F4C81]">{p.sku}</div>
                  <div className="mt-0.5 font-medium text-slate-800">{p.name}</div>
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-2 py-0.5 font-bold ${
                        p.storage_zone_type === "CL"
                          ? "bg-sky-100 text-sky-800"
                          : "bg-indigo-100 text-indigo-800"
                      }`}
                    >
                      {p.storage_zone_type} ({p.temp_requirement})
                    </span>
                    <span className="rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
                      {p.abc_class}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3 font-mono text-slate-600">
                  <div className="flex items-center gap-1">
                    <Barcode className="h-3.5 w-3.5 text-slate-400" />
                    {p.ean13}
                  </div>
                  <div className="text-[11px] text-slate-400">14: {p.ean14}</div>
                </td>
                <td className="px-3 py-3 text-right">
                  <div className="font-bold text-slate-900">
                    {p.current_stock_units ?? 0} {p.unit}
                  </div>
                  <div className="text-[11px] text-slate-500">{p.current_pallets ?? 0} pallet</div>
                </td>
                <td className="px-3 py-3 text-right font-semibold text-slate-700">
                  {new Intl.NumberFormat("vi-VN").format(p.current_weight_kg ?? 0)} kg
                </td>
                <td className="px-3 py-3 text-right font-semibold text-slate-700">{formatVnd(p.unit_cost_vnd)}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => setSelectedLabel(p)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Tem nhãn / QR
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <BarcodeLabelModal product={selectedLabel} onClose={() => setSelectedLabel(null)} />
    </div>
  );
}
