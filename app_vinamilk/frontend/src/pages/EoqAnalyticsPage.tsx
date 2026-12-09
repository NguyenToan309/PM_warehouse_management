import { useState } from "react";
import { Calculator, CheckSquare, ShieldCheck, Square } from "lucide-react";
import { formatVnd, wmsApi } from "../api/client";
import type { EoqResult } from "../types/wms";

const INITIAL_CHECKLIST = [
  { id: 1, group: "5S - Sàng lọc (Seiri)", text: "Loại bỏ bao bì rách, pallet gỗ gãy khỏi khu vực kệ AS/RS", done: true },
  { id: 2, group: "5S - Sắp xếp (Seiton)", text: "Dán nhãn đầy đủ tên Dãy (A01–A08), Khoang (B01–B06), Tầng (L1–L5)", done: true },
  { id: 3, group: "5S - Sạch sẽ (Seiso)", text: "Vệ sinh sàn kho mát 2–6°C chống đóng băng, trơn trượt cho xe AGV", done: true },
  { id: 4, group: "5S - Săn sóc (Seiketsu)", text: "Kiểm tra nhật ký nhiệt độ kho mát và đảo lô cận hạn FEFO hàng tuần", done: true },
  { id: 5, group: "5S - Sẵn sàng (Shitsuke)", text: "Ghi đầy đủ Sổ nhật ký kho và đào tạo nhân viên mới về quy trình 4 bước", done: false },
  { id: 6, group: "An toàn PCCC (NĐ 79/2024)", text: "Lối đi chữa cháy & cửa thoát hiểm luôn thông thoáng, không đặt pallet", done: true },
  { id: 7, group: "An toàn PCCC", text: "Kiểm tra hạn sử dụng bình chữa cháy & đầu phun Sprinkler trên trần kho", done: true },
  { id: 8, group: "An toàn vận hành", text: "Không vượt tải trọng tối đa 1.000 kg/pallet và 6.000 kg/tầng beam", done: true },
];

export function EoqAnalyticsPage() {
  const [mode, setMode] = useState<"BASIC" | "EPQ" | "DISCOUNT">("BASIC");
  const [D, setD] = useState(12000);
  const [S, setS] = useState(500000);
  const [H, setH] = useState(24000);
  const [unitPrice, setUnitPrice] = useState(355000);
  const [workingDays, setWorkingDays] = useState(300);
  const [leadTimeDays, setLeadTimeDays] = useState(3);
  const [safetyStock, setSafetyStock] = useState(80);
  const [dRate, setDRate] = useState(40);
  const [pRate, setPRate] = useState(100);
  const [discountMode, setDiscountMode] = useState<"VAR_H" | "FIXED_H">("VAR_H");
  const [holdingRate, setHoldingRate] = useState(0.2);
  const [breaksText, setBreaksText] = useState(
    "1,999,355000\n1000,1999,345000\n2000,,335000"
  );

  const [result, setResult] = useState<EoqResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checklist, setChecklist] = useState(INITIAL_CHECKLIST);

  const runCalc = async () => {
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        mode,
        D,
        S,
        H,
        unit_price: unitPrice,
        working_days: workingDays,
        lead_time_days: leadTimeDays,
        safety_stock: safetyStock,
      };
      if (mode === "EPQ") {
        payload.d = dRate;
        payload.p = pRate;
      }
      if (mode === "DISCOUNT") {
        const parsedBreaks = breaksText
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .map((line) => {
            const [minQ, maxQ, price] = line.split(",");
            return {
              min_qty: Number(minQ),
              max_qty: maxQ ? Number(maxQ) : null,
              unit_price: Number(price),
            };
          });
        payload.price_breaks = parsedBreaks;
        if (discountMode === "VAR_H") {
          payload.holding_rate = holdingRate;
        } else {
          payload.fixed_H = H;
        }
      }
      const res = await wmsApi.calculateEoq(payload);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tính toán EOQ");
    }
  };

  const toggleCheck = (id: number) => {
    setChecklist((prev) => prev.map((c) => (c.id === id ? { ...c, done: !c.done } : c)));
  };

  const doneCount = checklist.filter((c) => c.done).length;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Máy tính Mô hình Quản trị Tồn kho (Chương 2)</h2>
            <p className="text-xs text-slate-500">
              EOQ cơ bản &amp; Điểm đặt hàng (ROP), EPQ giao hàng không liên tục, Chiết khấu theo sản lượng (H=const &amp; H≠const)
            </p>
          </div>
          <div className="flex gap-1.5">
            {(
              [
                ["BASIC", "EOQ Cơ bản & ROP"],
                ["EPQ", "EPQ Giao không liên tục"],
                ["DISCOUNT", "EOQ Chiết khấu"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => {
                  setMode(k);
                  setResult(null);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  mode === k ? "bg-[#0F4C81] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-6">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Nhu cầu năm D (đơn vị)</label>
                <input
                  type="number"
                  value={D}
                  onChange={(e) => setD(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Chi phí đặt hàng S (đ/lần)</label>
                <input
                  type="number"
                  value={S}
                  onChange={(e) => setS(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {(mode !== "DISCOUNT" || discountMode === "FIXED_H") && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Chi phí lưu kho H (đ/đv/năm)</label>
                  <input
                    type="number"
                    value={H}
                    onChange={(e) => setH(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              {mode === "BASIC" && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Đơn giá P (đ)</label>
                    <input
                      type="number"
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Số ngày làm việc/năm</label>
                    <input
                      type="number"
                      value={workingDays}
                      onChange={(e) => setWorkingDays(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Thời gian giao hàng L (ngày)</label>
                    <input
                      type="number"
                      value={leadTimeDays}
                      onChange={(e) => setLeadTimeDays(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Tồn kho an toàn SS</label>
                    <input
                      type="number"
                      value={safetyStock}
                      onChange={(e) => setSafetyStock(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              {mode === "EPQ" && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Nhu cầu sử dụng/ngày (d)</label>
                    <input
                      type="number"
                      value={dRate}
                      onChange={(e) => setDRate(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Mức cung ứng/ngày (p &gt; d)</label>
                    <input
                      type="number"
                      value={pRate}
                      onChange={(e) => setPRate(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              {mode === "DISCOUNT" && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Dạng chi phí lưu kho</label>
                    <select
                      value={discountMode}
                      onChange={(e) => setDiscountMode(e.target.value as "VAR_H" | "FIXED_H")}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="VAR_H">H = % × Giá (H ≠ const)</option>
                      <option value="FIXED_H">H cố định (H = const)</option>
                    </select>
                  </div>
                  {discountMode === "VAR_H" && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Tỷ lệ lưu kho (% dạng thập phân)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={holdingRate}
                        onChange={(e) => setHoldingRate(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Các khoảng chiết khấu (mỗi dòng: min_qty,max_qty,unit_price)
                    </label>
                    <textarea
                      rows={3}
                      value={breaksText}
                      onChange={(e) => setBreaksText(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </>
              )}
            </div>

            {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

            <button
              onClick={() => void runCalc()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0c3c66]"
            >
              <Calculator className="h-4 w-4" />
              Tính toán Mô hình Tồn kho
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:col-span-6">
            <h3 className="text-sm font-bold text-slate-800">Kết quả phân tích</h3>
            {!result ? (
              <p className="mt-3 text-xs text-slate-500">
                Nhập tham số bên trái và bấm &ldquo;Tính toán Mô hình Tồn kho&rdquo; để xem sản lượng tối ưu Q*, tổng chi phí TC và điểm đặt hàng ROP.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white p-3 shadow-2xs">
                    <span className="text-xs text-slate-500">Sản lượng đặt tối ưu (Q*)</span>
                    <p className="text-2xl font-bold text-[#0F4C81]">{result.optimal_order_qty}</p>
                  </div>
                  {result.reorder_point !== undefined && (
                    <div className="rounded-xl bg-white p-3 shadow-2xs">
                      <span className="text-xs text-slate-500">Điểm đặt hàng lại (ROP)</span>
                      <p className="text-2xl font-bold text-amber-700">{result.reorder_point}</p>
                    </div>
                  )}
                  {result.total_inventory_cost !== undefined && (
                    <div className="rounded-xl bg-white p-3 shadow-2xs">
                      <span className="text-xs text-slate-500">Tổng CP đặt + lưu kho</span>
                      <p className="text-base font-bold text-slate-900">{formatVnd(result.total_inventory_cost)}</p>
                    </div>
                  )}
                  {result.cycle_days !== undefined && (
                    <div className="rounded-xl bg-white p-3 shadow-2xs">
                      <span className="text-xs text-slate-500">Chu kỳ cung cấp (T)</span>
                      <p className="text-base font-bold text-slate-900">{result.cycle_days} ngày/lần</p>
                    </div>
                  )}
                </div>

                {result.evaluations && (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600">
                        <tr>
                          <th className="px-2.5 py-2">Khoảng SL</th>
                          <th className="px-2.5 py-2 text-right">Đơn giá</th>
                          <th className="px-2.5 py-2 text-right">Q đánh giá</th>
                          <th className="px-2.5 py-2 text-right">Tổng TC</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {result.evaluations.map((ev, i) => (
                          <tr
                            key={i}
                            className={ev.unit_price === result.optimal_unit_price ? "bg-emerald-50 font-semibold" : ""}
                          >
                            <td className="px-2.5 py-2">
                              {ev.min_qty} – {ev.max_qty ?? "∞"}
                            </td>
                            <td className="px-2.5 py-2 text-right">{formatVnd(ev.unit_price)}</td>
                            <td className="px-2.5 py-2 text-right">{ev.evaluated_qty}</td>
                            <td className="px-2.5 py-2 text-right">{formatVnd(ev.total_cost)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5S & PCCC Checklist */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#0F4C81]">
            <ShieldCheck className="h-5 w-5" />
            <h3 className="font-bold text-slate-900">Checklist Thực hành 5S &amp; An toàn PCCC Kho hàng (Chương 4)</h3>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            Hoàn thành: {doneCount} / {checklist.length} ({Math.round((doneCount / checklist.length) * 100)}%)
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {checklist.map((item) => (
            <button
              key={item.id}
              onClick={() => toggleCheck(item.id)}
              className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                item.done ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              {item.done ? (
                <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              )}
              <div>
                <span className="text-[11px] font-bold uppercase text-slate-500">{item.group}</span>
                <p className={`text-xs font-medium ${item.done ? "text-slate-700" : "text-slate-900"}`}>
                  {item.text}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
