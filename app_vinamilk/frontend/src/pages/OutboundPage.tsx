import { useEffect, useState } from "react";
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  Container,
  FileSpreadsheet,
  ListChecks,
  Plus,
  Send,
  ShieldCheck,
} from "lucide-react";
import { formatVnd, wmsApi } from "../api/client";
import { CameraScannerModal } from "../components/camera/CameraScannerModal";
import type { OutboundOrder, Product } from "../types/wms";

interface OutboundPageProps {
  refreshTick: number;
  onDataChanged: () => void;
  onGoToContainerPack?: (outboundId: number) => void;
}

export function OutboundPage({ refreshTick, onDataChanged, onGoToContainerPack }: OutboundPageProps) {
  const [orders, setOrders] = useState<OutboundOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<OutboundOrder | null>(null);

  const [customerName, setCustomerName] = useState("Hệ thống Siêu thị Co.opmart Bình Dương");
  const customerAddr = "TP. Thủ Dầu Một, Bình Dương";
  const [strategy, setStrategy] = useState("FEFO");
  const [valuationMethod, setValuationMethod] = useState("FIFO");
  const [reqProductId, setReqProductId] = useState<number>(0);
  const [reqQty, setReqQty] = useState<number>(30);

  const [camOpen, setCamOpen] = useState(false);
  const [demoScanCodes, setDemoScanCodes] = useState<Array<{ label: string; code: string }>>([]);
  const [fefoBanner, setFefoBanner] = useState<{ compliant: boolean; text: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [ordList, prodList] = await Promise.all([wmsApi.listOutbound(), wmsApi.listProducts()]);
      setOrders(ordList);
      setProducts(prodList);
      if (prodList.length > 0 && reqProductId === 0) {
        setReqProductId(prodList[0].id);
      }
      if (selected) {
        const ref = ordList.find((o) => o.id === selected.id) || null;
        setSelected(ref);
      } else if (ordList.length > 0) {
        setSelected(ordList[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu xuất kho");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTick]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setFefoBanner(null);
    try {
      const created = await wmsApi.createOutbound({
        customer_name: customerName,
        customer_address: customerAddr,
        strategy,
        valuation_method: valuationMethod,
        items: [{ product_id: reqProductId, requested_qty: reqQty }],
      });
      setSelected(created);
      setMessage(`Đã tạo đơn xuất ${created.doc_number}. Bấm 'Phân bổ Lô' để tạo Picking List theo ${strategy}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tạo đơn xuất");
    }
  };

  const handleAllocate = async () => {
    if (!selected) return;
    setError(null);
    setMessage(null);
    try {
      const res = await wmsApi.allocateOutbound(selected.id);
      setSelected(res);
      setMessage(
        res.shortages && res.shortages.length > 0
          ? `Đã phân bổ một phần (Thiếu hàng: ${res.shortages.map((s) => `${s.sku}: ${s.shortage_qty}`).join(", ")})`
          : `Đã phân bổ lô hàng theo ${res.strategy} thành công.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi phân bổ lô");
    }
  };

  const openFefoCamera = async () => {
    if (!selected) return;
    const firstItem = selected.items[0];
    const codes: Array<{ label: string; code: string }> = [];
    if (firstItem?.lot_code) {
      codes.push({ label: `Quét đúng lô FEFO: ${firstItem.lot_code}`, code: firstItem.lot_code });
      try {
        const lookup = await wmsApi.lookupCode(firstItem.sku);
        const laterLot = lookup.lots.find((l) => l.lot_code !== firstItem.lot_code);
        if (laterLot) {
          codes.push({
            label: `Thử quét nhầm lô hạn xa (${laterLot.lot_code})`,
            code: laterLot.lot_code,
          });
        }
      } catch {
        // ignore
      }
    }
    setDemoScanCodes(codes);
    setCamOpen(true);
  };

  const handleVerifyScan = async (code: string) => {
    if (!selected) return;
    setError(null);
    try {
      const res = await wmsApi.verifyOutboundScan(selected.id, code, selected.items[0]?.id);
      setFefoBanner({ compliant: res.compliant, text: res.message });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi xác thực FEFO");
    }
  };

  const handleShip = async () => {
    if (!selected) return;
    setError(null);
    setMessage(null);
    try {
      const res = await wmsApi.shipOutbound(selected.id);
      setSelected(res);
      setMessage(`Đã xuất kho ${res.doc_number} — Sinh Phiếu xuất kho 02-VT & trừ tồn Thẻ kho S08-DNN.`);
      await load();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể hoàn tất xuất kho");
    }
  };

  return (
    <div className="space-y-6">
      {/* Create Outbound */}
      <form onSubmit={handleCreate} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Bước 4: Quản lý Xuất kho, Xác thực FEFO &amp; Chứng từ (02-VT)</h2>
          <p className="text-xs text-slate-500">
            Tự động chọn lô theo FEFO / FIFO / LIFO, quét Camera chống vi phạm FEFO và tính giá xuất kho theo Chương 4
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Khách hàng / Siêu thị</label>
            <input
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Sản phẩm SKU cần xuất</label>
            <select
              value={reqProductId}
              onChange={(e) => setReqProductId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name} (Tồn: {p.current_stock_units ?? 0})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">SL yêu cầu</label>
            <input
              type="number"
              min={1}
              value={reqQty}
              onChange={(e) => setReqQty(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Chiến lược &amp; Định giá</label>
            <div className="flex gap-1">
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-300 px-2 py-1.5 text-xs font-semibold"
              >
                <option value="FEFO">FEFO</option>
                <option value="FIFO">FIFO</option>
                <option value="LIFO">LIFO</option>
              </select>
              <select
                value={valuationMethod}
                onChange={(e) => setValuationMethod(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-300 px-2 py-1.5 text-xs font-semibold"
              >
                <option value="FIFO">Giá FIFO</option>
                <option value="WEIGHTED_AVG">Bình quân</option>
                <option value="SPECIFIC">Đích danh</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3c66]"
          >
            <Plus className="h-4 w-4" />
            Tạo Lệnh Xuất kho
          </button>
        </div>
      </form>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">{error}</div>}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {message}
        </div>
      )}
      {fefoBanner && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
            fefoBanner.compliant
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-rose-300 bg-rose-50 text-rose-800"
          }`}
        >
          {fefoBanner.compliant ? <ShieldCheck className="h-5 w-5" /> : <AlertOctagon className="h-5 w-5" />}
          <span>{fefoBanner.text}</span>
        </div>
      )}

      {/* Order list & Detail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Danh sách Phiếu Xuất (02-VT)</h3>
          <div className="space-y-2">
            {orders.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setSelected(o);
                  setFefoBanner(null);
                }}
                className={`w-full rounded-xl border p-3 text-left text-xs ${
                  selected?.id === o.id ? "border-[#0F4C81] bg-sky-50" : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#0F4C81]">{o.doc_number}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      o.status === "SHIPPED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {o.status}
                  </span>
                </div>
                <p className="mt-1 truncate font-medium text-slate-700">{o.customer_name}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {o.strategy} • {o.valuation_method} • {formatVnd(o.total_amount_vnd)}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8">
          {selected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-mono text-base font-bold text-[#0F4C81]">
                    {selected.doc_number} — {selected.customer_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Chiến lược: <strong>{selected.strategy}</strong> • Tính giá: <strong>{selected.valuation_method}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/documents/02-VT/${selected.id}/export-xlsx`}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Xuất Excel 02-VT
                  </a>
                  {selected.status === "DRAFT" && (
                    <button
                      onClick={() => void handleAllocate()}
                      className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      <ListChecks className="h-4 w-4" />
                      Phân bổ Lô (Picking)
                    </button>
                  )}
                  {selected.status === "PICKING" && (
                    <>
                      <button
                        onClick={() => void openFefoCamera()}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        <Camera className="h-4 w-4" />
                        Quét Camera FEFO
                      </button>
                      <button
                        onClick={() => void handleShip()}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3c66]"
                      >
                        <Send className="h-4 w-4" />
                        Hoàn tất Xuất &amp; Sinh 02-VT
                      </button>
                    </>
                  )}
                  {selected.status === "SHIPPED" && onGoToContainerPack && (
                    <button
                      onClick={() => onGoToContainerPack(selected.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Container className="h-4 w-4" />
                      Đóng Container 3D
                    </button>
                  )}
                </div>
              </div>

              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-2 py-2">Lô / Vị trí kệ</th>
                    <th className="px-2 py-2">HSD</th>
                    <th className="px-2 py-2 text-right">SL</th>
                    <th className="px-2 py-2 text-center">Camera FEFO</th>
                    <th className="px-3 py-2 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selected.items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2">
                        <div className="font-mono font-bold text-[#0F4C81]">{it.sku}</div>
                        <div className="max-w-[160px] truncate text-[11px] text-slate-500">{it.product_name}</div>
                      </td>
                      <td className="px-2 py-2 font-mono">
                        <div>{it.lot_code || "(Chưa phân bổ)"}</div>
                        <div className="text-[11px] text-slate-500">{it.location_code}</div>
                      </td>
                      <td className="px-2 py-2">{it.exp_date || "—"}</td>
                      <td className="px-2 py-2 text-right font-bold">{it.actual_qty || it.requested_qty}</td>
                      <td className="px-2 py-2 text-center">
                        {it.fefo_verified ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Đã xác thực
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                            Chờ quét
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">{formatVnd(it.line_total_vnd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-xs">
                <span className="font-semibold text-slate-600">Tổng số tiền viết bằng chữ: </span>
                <span className="font-bold italic text-slate-900">{selected.total_amount_words}</span>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500">Chọn một phiếu xuất kho ở cột bên trái.</p>
          )}
        </div>
      </div>

      <CameraScannerModal
        isOpen={camOpen}
        mode="SCAN"
        title="Quét Camera Xác thực Xuất kho FEFO"
        hint="Hệ thống sẽ kiểm tra lô vừa quét có đúng hạn sử dụng gần nhất (FEFO) hay không"
        demoCodes={demoScanCodes}
        onScanCode={(code) => void handleVerifyScan(code)}
        onClose={() => setCamOpen(false)}
      />
    </div>
  );
}
