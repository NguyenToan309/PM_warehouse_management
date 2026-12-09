import { useEffect, useState } from "react";
import { Camera, CheckCircle2, ClipboardCheck, FileSpreadsheet, FileText, Plus, Radio, Save } from "lucide-react";
import { formatVnd, wmsApi } from "../api/client";
import { CameraScannerModal } from "../components/camera/CameraScannerModal";
import type { AuditSession } from "../types/wms";

interface AuditPageProps {
  refreshTick: number;
  onDataChanged: () => void;
  onGoToDocuments?: () => void;
}

const AUDIT_REASON_OPTIONS = [
  "Thất thoát / Mất mát",
  "Hư hỏng / Móp méo",
  "Hết hạn sử dụng",
  "Sai sót nhập liệu",
  "Nhầm vị trí",
];

export function AuditPage({ refreshTick, onDataChanged, onGoToDocuments }: AuditPageProps) {
  const [sessions, setSessions] = useState<AuditSession[]>([]);
  const [active, setActive] = useState<AuditSession | null>(null);
  const [scopeType, setScopeType] = useState("ZONE");
  const [scopeValue, setScopeValue] = useState("CL");

  const [counts, setCounts] = useState<Record<number, { actual_qty: number; condition: string; note: string; evidence?: string }>>({});
  const [camScanOpen, setCamScanOpen] = useState(false);
  const [snapshotTargetId, setSnapshotTargetId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const list = await wmsApi.listAudits();
      setSessions(list);
      if (active) {
        const updated = list.find((s) => s.id === active.id) || null;
        setActive(updated);
      } else if (list.length > 0) {
        setActive(list[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu kiểm kho");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTick]);

  useEffect(() => {
    if (!active) return;
    const m: Record<number, { actual_qty: number; condition: string; note: string; evidence?: string }> = {};
    for (const it of active.items) {
      m[it.id] = {
        actual_qty: it.actual_qty,
        condition: it.variance_type === "DAMAGED" || it.variance_type === "EXPIRED" ? it.variance_type : "OK",
        note: it.note,
        evidence: it.evidence_image_path || undefined,
      };
    }
    setCounts(m);
  }, [active?.id]);

  const handleCreate = async () => {
    setError(null);
    setMessage(null);
    try {
      const s = await wmsApi.createAudit(scopeType, scopeType === "FULL" ? "ALL" : scopeValue);
      setActive(s);
      setMessage(`Đã mở phiên kiểm kê ${s.audit_code} (${s.items.length} vị trí).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tạo phiên kiểm kê");
    }
  };

  const handleSaveItems = async () => {
    if (!active) return;
    setError(null);
    setMessage(null);
    try {
      const payload = active.items.map((it) => ({
        audit_item_id: it.id,
        actual_qty: counts[it.id]?.actual_qty ?? it.actual_qty,
        condition: counts[it.id]?.condition ?? "OK",
        evidence_image_path: counts[it.id]?.evidence ?? it.evidence_image_path,
        note: counts[it.id]?.note ?? "",
      }));
      const res = await wmsApi.updateAuditItems(active.id, payload);
      setActive(res);
      setMessage(`Đã đối chiếu sổ sách vs thực tế — Độ chính xác tồn kho IRA = ${res.ira_percent}%.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi cập nhật số kiểm đếm");
    }
  };

  const handleApprove = async () => {
    if (!active) return;
    setError(null);
    setMessage(null);
    try {
      const res = await wmsApi.approveAudit(active.id);
      setActive(res);
      setMessage(`Đã duyệt điều chỉnh tồn kho cho phiên ${res.audit_code} và ghi bút toán Thẻ kho S08-DNN.`);
      await load();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi duyệt kiểm kê");
    }
  };

  const simulateRfidSweep = () => {
    if (!active || active.status === "APPROVED") return;
    const next = { ...counts };
    active.items.forEach((it, idx) => {
      if (idx === 0 && it.book_qty >= 2) {
        next[it.id] = { ...next[it.id], actual_qty: it.book_qty - 2, note: "RFID phát hiện thiếu 2 đv" };
      } else if (idx === 1) {
        next[it.id] = { ...next[it.id], actual_qty: it.book_qty + 1, note: "RFID phát hiện thừa 1 đv" };
      } else {
        next[it.id] = { ...next[it.id], actual_qty: it.book_qty };
      }
    });
    setCounts(next);
    setMessage("Đã giả lập quét RFID hàng loạt — bấm 'Lưu & Tính thất thoát' để ghi nhận chênh lệch.");
  };

  const handleCameraAuditScan = async (code: string) => {
    if (!active) return;
    try {
      const res = await wmsApi.lookupCode(code);
      const lotCodes = new Set(res.lots.map((l) => l.lot_code));
      const matchedItem = active.items.find((it) => lotCodes.has(it.lot_code) || it.sku === res.product.sku);
      if (!matchedItem) {
        setError(`Mã ${code} không nằm trong phiên kiểm kê này.`);
        return;
      }
      setCounts((prev) => ({
        ...prev,
        [matchedItem.id]: {
          ...(prev[matchedItem.id] || { actual_qty: 0, condition: "OK", note: "" }),
          actual_qty: (prev[matchedItem.id]?.actual_qty ?? matchedItem.actual_qty) + 1,
          note: "Đã quét Camera kiểm đếm",
        },
      }));
      setMessage(`Camera đã cộng +1 thực tế cho vị trí ${matchedItem.location_code} (${matchedItem.lot_code}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không nhận diện được mã");
    }
  };

  const demoCodes = active
    ? active.items.slice(0, 4).map((it) => ({ label: `${it.location_code} (${it.lot_code})`, code: it.lot_code }))
    : [];

  const diffSummary = active
    ? (() => {
        let shortageQty = 0;
        let surplusQty = 0;
        let lossValueVnd = 0;
        let netVarianceValueVnd = 0;
        let varianceLocations = 0;
        for (const it of active.items) {
          const actual = counts[it.id]?.actual_qty ?? it.actual_qty;
          const diff = actual - it.book_qty;
          const val = diff * it.unit_cost_vnd;
          if (diff !== 0) {
            varianceLocations += 1;
            if (diff < 0) {
              shortageQty += Math.abs(diff);
              lossValueVnd += Math.abs(val);
            } else {
              surplusQty += diff;
            }
          }
          netVarianceValueVnd += val;
        }
        return {
          shortageQty,
          surplusQty,
          lossValueVnd,
          netVarianceValueVnd,
          varianceLocations,
          totalLocations: active.items.length,
        };
      })()
    : null;

  return (
    <div className="space-y-6">
      {/* Create Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Bước 3: Kiểm kho &amp; Đối chiếu Thất thoát (IRA %)</h2>
          <p className="text-xs text-slate-500">
            Đối chiếu Tồn sổ sách vs Tồn thực tế (nhập tay / Camera Barcode / Giả lập đầu đọc RFID cầm tay)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scopeType}
            onChange={(e) => {
              const v = e.target.value;
              setScopeType(v);
              setScopeValue(v === "ZONE" ? "CL" : v === "ABC" ? "A" : "ALL");
            }}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
          >
            <option value="ZONE">Theo Khu vực (CL / ST)</option>
            <option value="ABC">Theo Nhóm ABC</option>
            <option value="FULL">Toàn bộ Kho</option>
          </select>

          {scopeType === "ZONE" && (
            <select
              value={scopeValue}
              onChange={(e) => setScopeValue(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="CL">Kho Mát (CL)</option>
              <option value="ST">Kho Thường (ST)</option>
            </select>
          )}
          {scopeType === "ABC" && (
            <select
              value={scopeValue}
              onChange={(e) => setScopeValue(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="A">Nhóm A</option>
              <option value="B">Nhóm B</option>
              <option value="C">Nhóm C</option>
            </select>
          )}

          <button
            onClick={() => void handleCreate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3c66]"
          >
            <Plus className="h-4 w-4" />
            Tạo Phiên Kiểm kê
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">{error}</div>}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Session List */}
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-3">
          <h3 className="text-sm font-bold text-slate-900">Các phiên kiểm kê</h3>
          {sessions.length === 0 && (
            <p className="text-xs text-slate-400">Chưa có phiên kiểm kê nào. Hãy tạo phiên mới.</p>
          )}
          <div className="space-y-2">
            {sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => setActive(s)}
                className={`w-full rounded-xl border p-3 text-left text-xs ${
                  active?.id === s.id ? "border-[#0F4C81] bg-sky-50" : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#0F4C81]">{s.audit_code}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold">{s.status}</span>
                </div>
                <div className="mt-1 text-slate-600">
                  {s.scope_type}: {s.scope_value} • IRA: <strong>{s.ira_percent}%</strong>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Active Workbench */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-9">
          {!active ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Chọn hoặc tạo một phiên kiểm kê để bắt đầu đối chiếu sổ sách vs thực tế.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-mono text-base font-bold text-[#0F4C81]">{active.audit_code}</h3>
                  <p className="text-xs text-slate-500">
                    Độ chính xác tồn kho (IRA): <strong className="text-slate-900">{active.ira_percent}%</strong> • Chênh lệch ròng:{" "}
                    <strong className="text-rose-600">{formatVnd(active.total_variance_value_vnd)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/documents/AUDIT/${active.id}/export-xlsx`}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Xuất Excel
                  </a>
                  {onGoToDocuments && (
                    <button
                      type="button"
                      onClick={onGoToDocuments}
                      className="inline-flex items-center gap-1 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] hover:bg-sky-100"
                    >
                      <FileText className="h-4 w-4" />
                      Mở Biên bản 05-VT
                    </button>
                  )}
                  {active.status !== "APPROVED" && (
                    <>
                      <button
                        onClick={() => setCamScanOpen(true)}
                        className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <Camera className="h-4 w-4" />
                        Quét Camera
                      </button>
                      <button
                        onClick={simulateRfidSweep}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Radio className="h-4 w-4" />
                        Giả lập Quét RFID
                      </button>
                      <button
                        onClick={() => void handleSaveItems()}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        <Save className="h-4 w-4" />
                        Lưu &amp; Tính thất thoát
                      </button>
                      <button
                        onClick={() => void handleApprove()}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3c66]"
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        Duyệt Điều chỉnh S08-DNN
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* SAP EWM Style Difference Analyzer Summary */}
              {diffSummary && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <span className="text-[11px] font-semibold text-slate-500">Tổng SL chênh lệch (Thiếu / Thừa)</span>
                    <p className="mt-1 font-mono text-sm font-bold">
                      <span className="text-rose-600">-{diffSummary.shortageQty} đv</span>
                      <span className="mx-1.5 text-slate-400">/</span>
                      <span className="text-sky-700">+{diffSummary.surplusQty} đv</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs">
                    <span className="text-[11px] font-semibold text-rose-700">Tổng Giá trị Thất thoát (VNĐ)</span>
                    <p className="mt-1 text-sm font-bold text-rose-700">{formatVnd(diffSummary.lossValueVnd)}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <span className="text-[11px] font-semibold text-slate-500">Số vị trí lệch / Tổng vị trí</span>
                    <p className="mt-1 font-mono text-sm font-bold text-[#0F4C81]">
                      {diffSummary.varianceLocations} / {diffSummary.totalLocations} vị trí
                    </p>
                  </div>
                </div>
              )}

              <div className="max-h-[460px] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Vị trí / Lô</th>
                      <th className="px-2 py-2">SKU</th>
                      <th className="px-2 py-2 text-right">Sổ sách</th>
                      <th className="px-2 py-2 text-right">Thực tế</th>
                      <th className="px-2 py-2 text-right">Lệch</th>
                      <th className="px-2 py-2 text-right">Giá trị lệch</th>
                      <th className="px-2 py-2">Tình trạng</th>
                      <th className="px-2 py-2">Nguyên nhân &amp; Ảnh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {active.items.map((it) => {
                      const c = counts[it.id] || { actual_qty: it.actual_qty, condition: "OK", note: it.note };
                      const diff = c.actual_qty - it.book_qty;
                      const diffVal = diff * it.unit_cost_vnd;
                      const selectedReason = AUDIT_REASON_OPTIONS.includes(c.note) ? c.note : "";
                      return (
                        <tr key={it.id}>
                          <td className="px-3 py-2 font-mono">
                            <div className="font-bold text-[#0F4C81]">{it.location_code}</div>
                            <div className="text-[11px] text-slate-500">{it.lot_code}</div>
                          </td>
                          <td className="px-2 py-2">
                            <div className="font-mono font-semibold">{it.sku}</div>
                            <div className="max-w-[150px] truncate text-[11px] text-slate-500">{it.product_name}</div>
                          </td>
                          <td className="px-2 py-2 text-right font-semibold">{it.book_qty}</td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              disabled={active.status === "APPROVED"}
                              value={c.actual_qty}
                              onChange={(e) =>
                                setCounts((prev) => ({
                                  ...prev,
                                  [it.id]: { ...c, actual_qty: Number(e.target.value) },
                                }))
                              }
                              className="w-16 rounded border border-slate-300 px-1.5 py-1 text-right"
                            />
                          </td>
                          <td
                            className={`px-2 py-2 text-right font-bold ${
                              diff === 0 ? "text-emerald-700" : diff < 0 ? "text-rose-600" : "text-sky-700"
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </td>
                          <td
                            className={`px-2 py-2 text-right font-mono font-semibold ${
                              diffVal === 0 ? "text-slate-500" : diffVal < 0 ? "text-rose-600" : "text-sky-700"
                            }`}
                          >
                            {diffVal > 0 ? `+${formatVnd(diffVal)}` : formatVnd(diffVal)}
                          </td>
                          <td className="px-2 py-2">
                            <select
                              disabled={active.status === "APPROVED"}
                              value={c.condition}
                              onChange={(e) =>
                                setCounts((prev) => ({
                                  ...prev,
                                  [it.id]: { ...c, condition: e.target.value },
                                }))
                              }
                              className="rounded border border-slate-300 px-1.5 py-1 text-[11px]"
                            >
                              <option value="OK">Bình thường</option>
                              <option value="DAMAGED">Hư hỏng</option>
                              <option value="EXPIRED">Hết hạn</option>
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                disabled={active.status === "APPROVED"}
                                value={selectedReason}
                                onChange={(e) => {
                                  const reason = e.target.value;
                                  const nextCond =
                                    reason === "Hư hỏng / Móp méo"
                                      ? "DAMAGED"
                                      : reason === "Hết hạn sử dụng"
                                        ? "EXPIRED"
                                        : c.condition;
                                  setCounts((prev) => ({
                                    ...prev,
                                    [it.id]: { ...c, condition: nextCond, note: reason },
                                  }));
                                }}
                                className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px]"
                              >
                                <option value="">Chọn nguyên nhân...</option>
                                {AUDIT_REASON_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                disabled={active.status === "APPROVED"}
                                placeholder="Ghi chú..."
                                value={c.note}
                                onChange={(e) =>
                                  setCounts((prev) => ({
                                    ...prev,
                                    [it.id]: { ...c, note: e.target.value },
                                  }))
                                }
                                className="w-24 rounded border border-slate-200 px-2 py-1 text-[11px]"
                              />
                              {active.status !== "APPROVED" && (
                                <button
                                  type="button"
                                  title="Chụp ảnh bằng chứng kiểm kho"
                                  onClick={() => setSnapshotTargetId(it.id)}
                                  className="rounded bg-slate-100 p-1 text-slate-600 hover:bg-slate-200"
                                >
                                  <Camera className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {c.evidence && (
                                <img src={c.evidence} alt="Audit" className="h-6 w-6 rounded border object-cover" />
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      <CameraScannerModal
        isOpen={camScanOpen}
        mode="SCAN"
        title="Quét Camera Kiểm đếm Hàng tồn"
        hint="Quét mã lô / pallet / RFID để tăng nhanh số lượng thực tế"
        demoCodes={demoCodes}
        onScanCode={(code) => void handleCameraAuditScan(code)}
        onClose={() => setCamScanOpen(false)}
      />
      <CameraScannerModal
        isOpen={snapshotTargetId !== null}
        mode="SNAPSHOT"
        title="Chụp ảnh Hàng hư hỏng / Thất thoát"
        hint="Đính kèm ảnh trực tiếp vào dòng Biên bản kiểm kê"
        onSnapshotUploaded={(url) => {
          if (snapshotTargetId !== null) {
            setCounts((prev) => ({
              ...prev,
              [snapshotTargetId]: { ...prev[snapshotTargetId], evidence: url },
            }));
          }
          setSnapshotTargetId(null);
        }}
        onClose={() => setSnapshotTargetId(null)}
      />
    </div>
  );
}
