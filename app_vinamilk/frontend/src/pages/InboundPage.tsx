import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import { formatVnd, wmsApi } from "../api/client";
import { CameraScannerModal } from "../components/camera/CameraScannerModal";
import type { InboundOrder, Product } from "../types/wms";

interface InboundPageProps {
  refreshTick: number;
  onDataChanged: () => void;
  onGoToWarehouse3D?: () => void;
  onGoToDocuments?: () => void;
}

interface DraftItem {
  product_id: number;
  mfg_date: string;
  exp_date: string;
  doc_qty: number;
  actual_qty: number;
}

export function InboundPage({ refreshTick, onDataChanged, onGoToWarehouse3D, onGoToDocuments }: InboundPageProps) {
  const [orders, setOrders] = useState<InboundOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<InboundOrder | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const plus30Str = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    source_type: "PRODUCTION",
    source_name: "Nhà máy Sữa Việt Nam - Mega Factory Bình Dương",
    deliverer_name: "Nguyễn Minh Tuấn",
    vehicle_no: "61C-882.19",
    container_no: "VNMU-408812",
    seal_no: "SEAL-2026-99",
    seal_intact: true,
    arrival_temp_c: 4.2,
    discrepancy_note: "",
  });
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [actualInputs, setActualInputs] = useState<Record<number, number>>({});
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);

  // Putaway state for newly created lots
  const [createdLots, setCreatedLots] = useState<Array<Record<string, unknown>>>([]);
  const [putawayStrategy, setPutawayStrategy] = useState("FEFO");
  const [putawayResult, setPutawayResult] = useState<Record<number, string>>({});
  const [tempWarning, setTempWarning] = useState<string | null>(null);

  const [camModal, setCamModal] = useState<"NONE" | "SCAN_CREATE" | "SNAPSHOT">("NONE");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [ordList, prodList] = await Promise.all([wmsApi.listInbound(), wmsApi.listProducts()]);
      setOrders(ordList);
      setProducts(prodList);
      if (prodList.length > 0 && draftItems.length === 0) {
        setDraftItems([
          {
            product_id: prodList[0].id,
            mfg_date: todayStr,
            exp_date: plus30Str,
            doc_qty: 60,
            actual_qty: 60,
          },
        ]);
      }
      if (!selectedOrder && ordList.length > 0) {
        setSelectedOrder(ordList[0]);
      } else if (selectedOrder) {
        const ref = ordList.find((o) => o.id === selectedOrder.id);
        if (ref) setSelectedOrder(ref);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu nhập kho");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTick]);

  useEffect(() => {
    if (!selectedOrder) return;
    const initMap: Record<number, number> = {};
    for (const it of selectedOrder.items) {
      initMap[it.id] = it.actual_qty;
    }
    setActualInputs(initMap);
  }, [selectedOrder?.id]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const created = await wmsApi.createInbound({
        ...form,
        items: draftItems,
      });
      setMessage(`Đã tạo yêu cầu nhập kho ${created.doc_number}. Vui lòng kiểm đếm và xác nhận hoàn tất (01-VT).`);
      setSelectedOrder(created);
      setCreatedLots([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tạo phiếu nhập");
    }
  };

  const handleCompleteOrder = async () => {
    if (!selectedOrder) return;
    setError(null);
    setMessage(null);
    setTempWarning(null);
    try {
      const res = await wmsApi.completeInbound(selectedOrder.id, {
        seal_intact: selectedOrder.seal_intact,
        arrival_temp_c: selectedOrder.arrival_temp_c,
        discrepancy_note: selectedOrder.discrepancy_note,
        evidence_image_path: evidenceUrl,
        items: selectedOrder.items.map((it) => ({
          item_id: it.id,
          actual_qty: actualInputs[it.id] ?? it.actual_qty,
        })),
      });
      setSelectedOrder(res);
      setCreatedLots(res.created_lots || []);
      setTempWarning(res.temp_warning || null);
      setMessage(`Hoàn tất nhập kho ${res.doc_number} — Đã sinh Phiếu nhập kho 01-VT & cập nhật Thẻ kho S08-DNN.`);
      await load();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể hoàn tất nhập kho");
    }
  };

  const handleSuggestAndAssign = async (lotId: number) => {
    setError(null);
    try {
      const sug = await wmsApi.suggestPutaway(lotId, putawayStrategy, putawayStrategy === "JIT");
      const assigned = await wmsApi.assignPutaway(lotId, sug.suggested_location.id);
      setPutawayResult((prev) => ({
        ...prev,
        [lotId]: `Đã xếp vào ${assigned.to_location} (${putawayStrategy}) — AGV/Crane sẵn sàng`,
      }));
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi gợi ý / xếp vị trí");
    }
  };

  const handleCameraScanForInbound = async (code: string) => {
    try {
      const res = await wmsApi.lookupCode(code);
      const prod = res.product;
      setDraftItems((prev) => {
        const idx = prev.findIndex((x) => x.product_id === prod.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], actual_qty: copy[idx].actual_qty + 10 };
          return copy;
        }
        return [
          ...prev,
          {
            product_id: prod.id,
            mfg_date: todayStr,
            exp_date: plus30Str,
            doc_qty: prod.units_per_pallet,
            actual_qty: prod.units_per_pallet,
          },
        ];
      });
      setMessage(`Camera đã quét SKU ${prod.sku} (${prod.name})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tìm thấy mã quét");
    }
  };

  const demoCodes = products.slice(0, 4).map((p) => ({
    label: `${p.sku} (${p.ean13})`,
    code: p.ean13,
  }));

  return (
    <div className="space-y-6">
      {/* Create Inbound Order */}
      <form onSubmit={handleCreateOrder} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Bước 1: Tạo Phiếu Nhập kho &amp; Kiểm nhận (RC / QC)</h2>
            <p className="text-xs text-slate-500">
              Kiểm tra niêm phong Seal, nhiệt độ xe lạnh (2–6°C), đối chiếu Theo chứng từ vs Thực nhập
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCamModal("SCAN_CREATE")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Camera className="h-4 w-4" />
              Quét Camera Barcode/QR
            </button>
            <button
              type="button"
              onClick={() => setCamModal("SNAPSHOT")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Camera className="h-4 w-4 text-purple-600" />
              Chụp ảnh Seal / QC
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Nguồn nhập / Nhà máy / NCC</label>
            <input
              required
              value={form.source_name}
              onChange={(e) => setForm({ ...form, source_name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Người giao hàng</label>
            <input
              value={form.deliverer_name}
              onChange={(e) => setForm({ ...form, deliverer_name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Biển số xe / Container</label>
            <input
              value={form.vehicle_no}
              onChange={(e) => setForm({ ...form, vehicle_no: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Số niêm phong (Seal)</label>
            <input
              value={form.seal_no}
              onChange={(e) => setForm({ ...form, seal_no: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Nhiệt độ xe lúc nhận (°C)</label>
            <input
              type="number"
              step="0.1"
              value={form.arrival_temp_c}
              onChange={(e) => setForm({ ...form, arrival_temp_c: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex items-end pb-1.5">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.seal_intact}
                onChange={(e) => setForm({ ...form, seal_intact: e.target.checked })}
              />
              Niêm phong còn nguyên vẹn
            </label>
          </div>
          {evidenceUrl && (
            <div className="flex items-center gap-2">
              <img src={evidenceUrl} alt="QC" className="h-10 w-10 rounded-lg border object-cover" />
              <span className="text-[11px] font-semibold text-emerald-700">Đã đính kèm ảnh QC</span>
            </div>
          )}
        </div>

        {/* Items list */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">Chi tiết lô hàng nhập</span>
            <button
              type="button"
              onClick={() =>
                products.length > 0 &&
                setDraftItems((prev) => [
                  ...prev,
                  {
                    product_id: products[0].id,
                    mfg_date: todayStr,
                    exp_date: plus30Str,
                    doc_qty: 50,
                    actual_qty: 50,
                  },
                ])
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C81] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm dòng hàng
            </button>
          </div>

          {draftItems.map((it, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-0.5 block text-[11px] text-slate-500">Sản phẩm SKU</label>
                <select
                  value={it.product_id}
                  onChange={(e) => {
                    const copy = [...draftItems];
                    copy[idx].product_id = Number(e.target.value);
                    setDraftItems(copy);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({p.storage_zone_type})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-0.5 block text-[11px] text-slate-500">NSX</label>
                <input
                  type="date"
                  value={it.mfg_date}
                  onChange={(e) => {
                    const copy = [...draftItems];
                    copy[idx].mfg_date = e.target.value;
                    setDraftItems(copy);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-0.5 block text-[11px] text-slate-500">HSD</label>
                <input
                  type="date"
                  value={it.exp_date}
                  onChange={(e) => {
                    const copy = [...draftItems];
                    copy[idx].exp_date = e.target.value;
                    setDraftItems(copy);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-0.5 block text-[11px] text-slate-500">SL Chứng từ (Cột 1)</label>
                <input
                  type="number"
                  min={1}
                  value={it.doc_qty}
                  onChange={(e) => {
                    const copy = [...draftItems];
                    copy[idx].doc_qty = Number(e.target.value);
                    setDraftItems(copy);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-end gap-1 sm:col-span-2">
                <div className="flex-1">
                  <label className="mb-0.5 block text-[11px] text-slate-500">SL Thực nhập</label>
                  <input
                    type="number"
                    min={0}
                    value={it.actual_qty}
                    onChange={(e) => {
                      const copy = [...draftItems];
                      copy[idx].actual_qty = Number(e.target.value);
                      setDraftItems(copy);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                </div>
                {draftItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3c66]"
          >
            Tạo Yêu cầu Nhập kho (QC_CHECK)
          </button>
        </div>
      </form>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">{error}</div>}
      {tempWarning && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
          <AlertTriangle className="h-4 w-4" />
          {tempWarning}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {message}
        </div>
      )}

      {/* Orders List + Active Detail & Putaway */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Danh sách Phiếu Nhập (01-VT)</h3>
          <div className="space-y-2">
            {orders.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setSelectedOrder(o);
                  setCreatedLots([]);
                }}
                className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                  selectedOrder?.id === o.id
                    ? "border-[#0F4C81] bg-sky-50"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#0F4C81]">{o.doc_number}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      o.status === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {o.status}
                  </span>
                </div>
                <p className="mt-1 truncate font-medium text-slate-700">{o.source_name}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {o.items.length} dòng • {formatVnd(o.total_amount_vnd)}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8">
          {selectedOrder ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-mono text-base font-bold text-[#0F4C81]">
                    {selectedOrder.doc_number} — {selectedOrder.source_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Xe: {selectedOrder.vehicle_no} • Seal: {selectedOrder.seal_no} (
                    {selectedOrder.seal_intact ? "Nguyên vẹn" : "Bị rách"}) • Nhiệt độ:{" "}
                    {selectedOrder.arrival_temp_c ?? "—"}°C
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/documents/01-VT/${selectedOrder.id}/export-xlsx`}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Xuất Excel 01-VT
                  </a>
                  {selectedOrder.status === "COMPLETED" && onGoToDocuments && (
                    <button
                      type="button"
                      onClick={onGoToDocuments}
                      className="inline-flex items-center gap-1 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] hover:bg-sky-100"
                    >
                      <FileText className="h-4 w-4" />
                      Mở Phiếu 01-VT (In A4)
                    </button>
                  )}
                  {selectedOrder.status !== "COMPLETED" && (
                    <button
                      onClick={() => void handleCompleteOrder()}
                      className="rounded-xl bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3c66]"
                    >
                      Xác nhận Nhập kho &amp; Sinh 01-VT
                    </button>
                  )}
                </div>
              </div>

              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">SKU / Lô</th>
                    <th className="px-2 py-2">HSD</th>
                    <th className="px-2 py-2 text-right">Theo CT (1)</th>
                    <th className="px-2 py-2 text-right">Thực nhập (2)</th>
                    <th className="px-2 py-2 text-right">Lệch</th>
                    <th className="px-3 py-2 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedOrder.items.map((it) => {
                    const act = selectedOrder.status === "COMPLETED" ? it.actual_qty : actualInputs[it.id] ?? it.actual_qty;
                    const diff = act - it.doc_qty;
                    return (
                      <tr key={it.id}>
                        <td className="px-3 py-2">
                          <div className="font-mono font-bold text-[#0F4C81]">{it.sku}</div>
                          <div className="text-[11px] text-slate-500">{it.lot_code}</div>
                        </td>
                        <td className="px-2 py-2">{it.exp_date}</td>
                        <td className="px-2 py-2 text-right font-semibold">{it.doc_qty}</td>
                        <td className="px-2 py-2 text-right">
                          {selectedOrder.status === "COMPLETED" ? (
                            <span className="font-bold">{it.actual_qty}</span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              value={act}
                              onChange={(e) =>
                                setActualInputs((prev) => ({ ...prev, [it.id]: Number(e.target.value) }))
                              }
                              className="w-20 rounded border border-slate-300 px-2 py-1 text-right"
                            />
                          )}
                        </td>
                        <td
                          className={`px-2 py-2 text-right font-bold ${
                            diff === 0 ? "text-emerald-700" : "text-rose-600"
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">{formatVnd(act * it.unit_price_vnd)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-xs">
                <span className="font-semibold text-slate-600">Tổng số tiền viết bằng chữ: </span>
                <span className="font-bold italic text-slate-900">{selectedOrder.total_amount_words}</span>
              </div>

              {/* Step 2 Putaway Panel after Inbound Completion */}
              {createdLots.length > 0 && (
                <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#0F4C81]">
                      <MapPin className="h-4 w-4" />
                      Bước 2: Gợi ý Putaway &amp; Đưa Pallet vào Kệ AS/RS
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={putawayStrategy}
                        onChange={(e) => setPutawayStrategy(e.target.value)}
                        className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs font-semibold"
                      >
                        <option value="FEFO">Chiến lược FEFO (Hết hạn trước)</option>
                        <option value="FIFO">Chiến lược FIFO (Nhập trước)</option>
                        <option value="ABC">Chiến lược ABC (Nhóm giá trị)</option>
                        <option value="JIT">Chiến lược JIT (Cross-docking SG/PK)</option>
                        <option value="LIFO">Chiến lược LIFO</option>
                      </select>
                      {onGoToWarehouse3D && (
                        <button
                          type="button"
                          onClick={onGoToWarehouse3D}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Box className="h-3.5 w-3.5" />
                          Xem trên Kho 3D AS/RS (B2)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {createdLots.map((cl) => {
                      const lid = Number(cl.lot_id);
                      return (
                        <div
                          key={lid}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white p-3 text-xs"
                        >
                          <div>
                            <span className="font-mono font-bold text-slate-900">{String(cl.lot_code)}</span>
                            <span className="mx-2 text-slate-400">•</span>
                            <span className="font-mono text-[#0F4C81]">{String(cl.pallet_code)}</span>
                            <span className="ml-2 text-slate-500">
                              ({String(cl.qty_units)} đv • {String(cl.weight_kg)} kg)
                            </span>
                          </div>
                          {putawayResult[lid] ? (
                            <span className="font-semibold text-emerald-700">{putawayResult[lid]}</span>
                          ) : (
                            <button
                              onClick={() => void handleSuggestAndAssign(lid)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81] px-3 py-1.5 font-semibold text-white hover:bg-[#0c3c66]"
                            >
                              Gợi ý &amp; Xếp lên Kệ
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-500">Chọn một phiếu nhập kho ở cột bên trái.</p>
          )}
        </div>
      </div>

      <CameraScannerModal
        isOpen={camModal === "SCAN_CREATE"}
        mode="SCAN"
        title="Quét Camera Barcode / QR Nhập kho"
        hint="Quét mã SKU hoặc EAN-13 trên bao bì để tự động thêm vào danh sách nhập kho"
        demoCodes={demoCodes}
        onScanCode={(c) => void handleCameraScanForInbound(c)}
        onClose={() => setCamModal("NONE")}
      />
      <CameraScannerModal
        isOpen={camModal === "SNAPSHOT"}
        mode="SNAPSHOT"
        title="Chụp ảnh Bằng chứng Seal / QC Nhập kho"
        hint="Lưu ảnh trực tiếp vào hồ sơ kiểm nhận lô hàng"
        onSnapshotUploaded={(url) => {
          setEvidenceUrl(url);
          setMessage("Đã chụp và lưu ảnh bằng chứng QC nhập kho.");
        }}
        onClose={() => setCamModal("NONE")}
      />
    </div>
  );
}
