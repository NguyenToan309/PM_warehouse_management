import { useEffect, useState } from "react";
import { FileSpreadsheet, Printer } from "lucide-react";
import { formatVnd, wmsApi } from "../api/client";
import type {
  AuditSession,
  ContainerPlan,
  InboundOrder,
  OutboundOrder,
  Product,
  StockCardResponse,
} from "../types/wms";

type DocTab = "01-VT" | "02-VT" | "S08-DNN" | "AUDIT" | "LOAD_PLAN";

interface DocumentsPageProps {
  refreshTick: number;
}

export function DocumentsPage({ refreshTick }: DocumentsPageProps) {
  const [docTab, setDocTab] = useState<DocTab>("01-VT");
  const [inbounds, setInbounds] = useState<InboundOrder[]>([]);
  const [outbounds, setOutbounds] = useState<OutboundOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [audits, setAudits] = useState<AuditSession[]>([]);
  const [plans, setPlans] = useState<ContainerPlan[]>([]);

  const [selectedId, setSelectedId] = useState<number>(0);
  const [stockCard, setStockCard] = useState<StockCardResponse | null>(null);

  useEffect(() => {
    void Promise.all([
      wmsApi.listInbound(),
      wmsApi.listOutbound(),
      wmsApi.listProducts(),
      wmsApi.listAudits(),
      wmsApi.listContainerPlans(),
    ]).then(([inb, outb, prods, aud, cont]) => {
      setInbounds(inb);
      setOutbounds(outb);
      setProducts(prods);
      setAudits(aud);
      setPlans(cont);
    });
  }, [refreshTick]);

  // Reset selectedId when switching docTab
  useEffect(() => {
    if (docTab === "01-VT" && inbounds.length > 0) setSelectedId(inbounds[0].id);
    else if (docTab === "02-VT" && outbounds.length > 0) setSelectedId(outbounds[0].id);
    else if (docTab === "S08-DNN" && products.length > 0) setSelectedId(products[0].id);
    else if (docTab === "AUDIT" && audits.length > 0) setSelectedId(audits[0].id);
    else if (docTab === "LOAD_PLAN" && plans.length > 0) setSelectedId(plans[0].id);
    else setSelectedId(0);
  }, [docTab, inbounds.length, outbounds.length, products.length, audits.length, plans.length]);

  useEffect(() => {
    if (docTab === "S08-DNN" && selectedId > 0) {
      void wmsApi.getStockCard(selectedId).then(setStockCard).catch(() => setStockCard(null));
    }
  }, [docTab, selectedId, refreshTick]);

  const activeInbound = inbounds.find((x) => x.id === selectedId) || inbounds[0];
  const activeOutbound = outbounds.find((x) => x.id === selectedId) || outbounds[0];
  const activeAudit = audits.find((x) => x.id === selectedId) || audits[0];
  const activePlan = plans.find((x) => x.id === selectedId) || plans[0];

  const exportRecordId =
    docTab === "01-VT"
      ? activeInbound?.id
      : docTab === "02-VT"
        ? activeOutbound?.id
        : docTab === "S08-DNN"
          ? stockCard?.product_id
          : docTab === "AUDIT"
            ? activeAudit?.id
            : activePlan?.id;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["01-VT", "Phiếu Nhập kho (01-VT)"],
              ["02-VT", "Phiếu Xuất kho (02-VT)"],
              ["S08-DNN", "Thẻ kho (S08-DNN)"],
              ["AUDIT", "Biên bản Kiểm kê"],
              ["LOAD_PLAN", "Sơ đồ Đóng Cont"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setDocTab(id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                docTab === id ? "bg-[#0F4C81] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            {docTab === "01-VT" &&
              inbounds.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.doc_number} — {x.source_name}
                </option>
              ))}
            {docTab === "02-VT" &&
              outbounds.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.doc_number} — {x.customer_name}
                </option>
              ))}
            {docTab === "S08-DNN" &&
              products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            {docTab === "AUDIT" &&
              audits.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.audit_code} ({a.ira_percent}%)
                </option>
              ))}
            {docTab === "LOAD_PLAN" &&
              plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.plan_code} ({p.container_type})
                </option>
              ))}
          </select>

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3c66]"
          >
            <Printer className="h-4 w-4" />
            In A4 / Lưu PDF
          </button>

          {exportRecordId && (
            <a
              href={`/api/documents/${docTab}/${exportRecordId}/export-xlsx`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Xuất Excel
            </a>
          )}
        </div>
      </div>

      {/* Printable A4 Form Container */}
      <div className="print-only-area mx-auto max-w-4xl rounded-2xl border border-slate-300 bg-white p-8 shadow-sm">
        {docTab === "01-VT" && activeInbound && (
          <div className="space-y-4 text-xs text-slate-900">
            <div className="flex justify-between">
              <div>
                <p className="font-bold">Đơn vị: CÔNG TY CỔ PHẦN SỮA VIỆT NAM (VINAMILK)</p>
                <p>Bộ phận: Kho Thành phẩm &amp; Nguyên vật liệu AS/RS Bình Dương</p>
              </div>
              <div className="text-right">
                <p className="font-bold">Mẫu số: 01 - VT</p>
                <p className="italic">(Ban hành theo TT số 200/2014/TT-BTC</p>
                <p className="italic">ngày 22/12/2014 của Bộ Tài chính)</p>
              </div>
            </div>

            <div className="pt-2 text-center">
              <h2 className="text-lg font-extrabold uppercase">PHIẾU NHẬP KHO</h2>
              <p>Số: <strong className="font-mono">{activeInbound.doc_number}</strong> • Ngày: {activeInbound.created_at.slice(0, 10)}</p>
            </div>

            <div className="space-y-1">
              <p>- Họ và tên người giao: <strong>{activeInbound.deliverer_name || "—"}</strong> • Nguồn: {activeInbound.source_name}</p>
              <p>- Phương tiện / Container: {activeInbound.vehicle_no} / {activeInbound.container_no} • Seal: {activeInbound.seal_no} ({activeInbound.seal_intact ? "Nguyên vẹn" : "Mất niêm phong"}) • Nhiệt độ nhận: {activeInbound.arrival_temp_c ?? "—"}°C</p>
            </div>

            <table className="w-full border-collapse border border-slate-700 text-xs">
              <thead>
                <tr className="bg-slate-100 text-center font-bold">
                  <th rowSpan={2} className="border border-slate-700 p-1.5">STT</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Tên, nhãn hiệu, quy cách hàng hóa</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Mã số SKU</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">ĐVT</th>
                  <th colSpan={2} className="border border-slate-700 p-1">Số lượng</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Đơn giá</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Thành tiền</th>
                </tr>
                <tr className="bg-slate-100 text-center font-bold">
                  <th className="border border-slate-700 p-1">Theo CT (1)</th>
                  <th className="border border-slate-700 p-1">Thực nhập (2)</th>
                </tr>
              </thead>
              <tbody>
                {activeInbound.items.map((it, i) => (
                  <tr key={it.id}>
                    <td className="border border-slate-700 p-1.5 text-center">{i + 1}</td>
                    <td className="border border-slate-700 p-1.5">{it.product_name} (Lô {it.lot_code})</td>
                    <td className="border border-slate-700 p-1.5 font-mono">{it.sku}</td>
                    <td className="border border-slate-700 p-1.5 text-center">{it.unit}</td>
                    <td className="border border-slate-700 p-1.5 text-right">{it.doc_qty}</td>
                    <td className="border border-slate-700 p-1.5 text-right font-bold">{it.actual_qty}</td>
                    <td className="border border-slate-700 p-1.5 text-right">{formatVnd(it.unit_price_vnd)}</td>
                    <td className="border border-slate-700 p-1.5 text-right font-semibold">{formatVnd(it.line_total_vnd)}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td colSpan={7} className="border border-slate-700 p-1.5 text-center">Cộng</td>
                  <td className="border border-slate-700 p-1.5 text-right">{formatVnd(activeInbound.total_amount_vnd)}</td>
                </tr>
              </tbody>
            </table>

            <p>- Tổng số tiền (viết bằng chữ): <strong className="italic">{activeInbound.total_amount_words}</strong></p>

            <div className="grid grid-cols-4 gap-4 pt-6 text-center">
              <div><p className="font-bold">Người lập phiếu</p><p className="italic">(Ký, họ tên)</p></div>
              <div><p className="font-bold">Người giao hàng</p><p className="italic">(Ký, họ tên)</p></div>
              <div><p className="font-bold">Thủ kho</p><p className="italic">(Ký, họ tên)</p></div>
              <div><p className="font-bold">Kế toán trưởng</p><p className="italic">(Ký, họ tên)</p></div>
            </div>
          </div>
        )}

        {docTab === "02-VT" && activeOutbound && (
          <div className="space-y-4 text-xs text-slate-900">
            <div className="flex justify-between">
              <div>
                <p className="font-bold">Đơn vị: CÔNG TY CỔ PHẦN SỮA VIỆT NAM (VINAMILK)</p>
                <p>Địa chỉ: KCN Mỹ Phước, Bình Dương</p>
              </div>
              <div className="text-right">
                <p className="font-bold">Mẫu số: 02 - VT</p>
                <p className="italic">(Ban hành theo TT số 200/2014/TT-BTC</p>
                <p className="italic">ngày 22/12/2014 của BTC)</p>
              </div>
            </div>

            <div className="pt-2 text-center">
              <h2 className="text-lg font-extrabold uppercase">PHIẾU XUẤT KHO</h2>
              <p>Số: <strong className="font-mono">{activeOutbound.doc_number}</strong> • Ngày: {activeOutbound.created_at.slice(0, 10)}</p>
            </div>

            <div className="space-y-1">
              <p>- Họ và tên người nhận hàng / Đơn vị: <strong>{activeOutbound.customer_name}</strong> ({activeOutbound.customer_address || "TP.HCM"})</p>
              <p>- Lý do xuất kho: {activeOutbound.reason} • Chiến lược lấy hàng: <strong>{activeOutbound.strategy}</strong> • Tính giá: <strong>{activeOutbound.valuation_method}</strong></p>
            </div>

            <table className="w-full border-collapse border border-slate-700 text-xs">
              <thead>
                <tr className="bg-slate-100 text-center font-bold">
                  <th rowSpan={2} className="border border-slate-700 p-1.5">STT</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Tên hàng hóa / Lô / Vị trí</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Mã số</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">ĐVT</th>
                  <th colSpan={2} className="border border-slate-700 p-1">Số lượng</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Đơn giá</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Thành tiền</th>
                </tr>
                <tr className="bg-slate-100 text-center font-bold">
                  <th className="border border-slate-700 p-1">Yêu cầu</th>
                  <th className="border border-slate-700 p-1">Thực xuất</th>
                </tr>
              </thead>
              <tbody>
                {activeOutbound.items.map((it, i) => (
                  <tr key={it.id}>
                    <td className="border border-slate-700 p-1.5 text-center">{i + 1}</td>
                    <td className="border border-slate-700 p-1.5">
                      {it.product_name} ({it.lot_code} @ {it.location_code || "Kệ AS/RS"})
                    </td>
                    <td className="border border-slate-700 p-1.5 font-mono">{it.sku}</td>
                    <td className="border border-slate-700 p-1.5 text-center">{it.unit}</td>
                    <td className="border border-slate-700 p-1.5 text-right">{it.requested_qty}</td>
                    <td className="border border-slate-700 p-1.5 text-right font-bold">{it.actual_qty}</td>
                    <td className="border border-slate-700 p-1.5 text-right">{formatVnd(it.unit_price_vnd)}</td>
                    <td className="border border-slate-700 p-1.5 text-right font-semibold">{formatVnd(it.line_total_vnd)}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td colSpan={7} className="border border-slate-700 p-1.5 text-center">Cộng</td>
                  <td className="border border-slate-700 p-1.5 text-right">{formatVnd(activeOutbound.total_amount_vnd)}</td>
                </tr>
              </tbody>
            </table>

            <p>- Tổng số tiền (viết bằng chữ): <strong className="italic">{activeOutbound.total_amount_words}</strong></p>

            <div className="grid grid-cols-5 gap-3 pt-6 text-center">
              <div><p className="font-bold">Người lập phiếu</p><p className="italic">(Ký, họ tên)</p></div>
              <div><p className="font-bold">Người nhận hàng</p><p className="italic">(Ký, họ tên)</p></div>
              <div><p className="font-bold">Thủ kho</p><p className="italic">(Ký, họ tên)</p></div>
              <div><p className="font-bold">Kế toán trưởng</p><p className="italic">(Ký, họ tên)</p></div>
              <div><p className="font-bold">Giám đốc</p><p className="italic">(Ký, họ tên)</p></div>
            </div>
          </div>
        )}

        {docTab === "S08-DNN" && stockCard && (
          <div className="space-y-4 text-xs text-slate-900">
            <div className="flex justify-between">
              <div>
                <p className="font-bold">Đơn vị: CÔNG TY CỔ PHẦN SỮA VIỆT NAM (VINAMILK)</p>
              </div>
              <div className="text-right">
                <p className="font-bold">Mẫu số S08-DNN</p>
                <p className="italic">(Ban hành theo Thông tư số 133/2016/TT-BTC)</p>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-lg font-extrabold uppercase">THẺ KHO (SỔ KHO)</h2>
            </div>

            <div>
              <p>- Tên, nhãn hiệu, quy cách vật tư: <strong>{stockCard.product_name}</strong></p>
              <p>- Mã số SKU: <strong className="font-mono">{stockCard.sku}</strong> • Đơn vị tính: <strong>{stockCard.unit}</strong></p>
            </div>

            <table className="w-full border-collapse border border-slate-700 text-xs">
              <thead>
                <tr className="bg-slate-100 text-center font-bold">
                  <th rowSpan={2} className="border border-slate-700 p-1.5">STT</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Ngày, tháng</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Số hiệu chứng từ</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Diễn giải</th>
                  <th colSpan={3} className="border border-slate-700 p-1">Số lượng</th>
                  <th rowSpan={2} className="border border-slate-700 p-1.5">Ký xác nhận KT</th>
                </tr>
                <tr className="bg-slate-100 text-center font-bold">
                  <th className="border border-slate-700 p-1">Nhập</th>
                  <th className="border border-slate-700 p-1">Xuất</th>
                  <th className="border border-slate-700 p-1">Tồn</th>
                </tr>
              </thead>
              <tbody>
                {stockCard.rows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="border border-slate-700 p-1.5 text-center">{i + 1}</td>
                    <td className="border border-slate-700 p-1.5">{r.tx_date}</td>
                    <td className="border border-slate-700 p-1.5 font-mono">{r.doc_number}</td>
                    <td className="border border-slate-700 p-1.5">{r.description}</td>
                    <td className="border border-slate-700 p-1.5 text-right font-semibold text-emerald-700">{r.qty_in || ""}</td>
                    <td className="border border-slate-700 p-1.5 text-right font-semibold text-rose-700">{r.qty_out || ""}</td>
                    <td className="border border-slate-700 p-1.5 text-right font-bold">{r.balance_after}</td>
                    <td className="border border-slate-700 p-1.5 text-center text-slate-400">Đã đối chiếu</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {docTab === "AUDIT" && (
          activeAudit ? (
            <div className="space-y-4 text-xs text-slate-900">
              <div className="text-center">
                <h2 className="text-lg font-extrabold uppercase">BIÊN BẢN KIỂM KÊ HÀNG HÓA TỒN KHO</h2>
                <p>Mã phiên: <strong className="font-mono">{activeAudit.audit_code}</strong> • Phạm vi: {activeAudit.scope_type} ({activeAudit.scope_value})</p>
                <p>Độ chính xác tồn kho (IRA): <strong>{activeAudit.ira_percent}%</strong> • Tổng giá trị chênh lệch: <strong>{formatVnd(activeAudit.total_variance_value_vnd)}</strong></p>
              </div>
              <table className="w-full border-collapse border border-slate-700">
                <thead>
                  <tr className="bg-slate-100 text-center font-bold">
                    <th className="border border-slate-700 p-1.5">Vị trí</th>
                    <th className="border border-slate-700 p-1.5">SKU / Lô</th>
                    <th className="border border-slate-700 p-1.5">Sổ sách</th>
                    <th className="border border-slate-700 p-1.5">Thực tế</th>
                    <th className="border border-slate-700 p-1.5">Chênh lệch</th>
                    <th className="border border-slate-700 p-1.5">Phân loại</th>
                  </tr>
                </thead>
                <tbody>
                  {activeAudit.items.map((it) => (
                    <tr key={it.id}>
                      <td className="border border-slate-700 p-1.5 font-mono">{it.location_code}</td>
                      <td className="border border-slate-700 p-1.5">{it.sku} ({it.lot_code})</td>
                      <td className="border border-slate-700 p-1.5 text-right">{it.book_qty}</td>
                      <td className="border border-slate-700 p-1.5 text-right">{it.actual_qty}</td>
                      <td className="border border-slate-700 p-1.5 text-right font-bold">{it.variance_qty}</td>
                      <td className="border border-slate-700 p-1.5 text-center">{it.variance_type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-slate-500">Chưa có phiên kiểm kê nào. Hãy tạo phiên ở mục B3: Kiểm kho.</p>
          )
        )}

        {docTab === "LOAD_PLAN" && activePlan && (
          <div className="space-y-4 text-xs text-slate-900">
            <div className="text-center">
              <h2 className="text-lg font-extrabold uppercase">SƠ ĐỒ ĐÓNG CONTAINER (CONTAINER LOAD PLAN)</h2>
              <p>Mã phương án: <strong className="font-mono">{activePlan.plan_code}</strong> • Loại Cont: <strong>{activePlan.container_type}</strong></p>
              <p>
                Lấp đầy thể tích: <strong>{activePlan.volume_utilization_pct}%</strong> • Tổng trọng lượng: <strong>{activePlan.total_cargo_weight_kg} kg</strong> • Trọng tâm CoG: <strong>{activePlan.is_balanced ? "Cân bằng đạt chuẩn" : "Lệch tâm"}</strong>
              </p>
            </div>
            <table className="w-full border-collapse border border-slate-700">
              <thead>
                <tr className="bg-slate-100 text-center font-bold">
                  <th className="border border-slate-700 p-1.5">Bước</th>
                  <th className="border border-slate-700 p-1.5">SKU / Tên hàng</th>
                  <th className="border border-slate-700 p-1.5">Pallet</th>
                  <th className="border border-slate-700 p-1.5">Tọa độ (X, Y, Z cm)</th>
                  <th className="border border-slate-700 p-1.5">Kích thước (cm)</th>
                  <th className="border border-slate-700 p-1.5">Trọng lượng</th>
                </tr>
              </thead>
              <tbody>
                {activePlan.placements.map((pl) => (
                  <tr key={pl.step}>
                    <td className="border border-slate-700 p-1.5 text-center">{pl.step}</td>
                    <td className="border border-slate-700 p-1.5">{pl.sku} — {pl.name}</td>
                    <td className="border border-slate-700 p-1.5 font-mono">{pl.pallet_code}</td>
                    <td className="border border-slate-700 p-1.5 font-mono text-center">({pl.x_cm}, {pl.y_cm}, {pl.z_cm})</td>
                    <td className="border border-slate-700 p-1.5 text-center">{pl.dx_cm}×{pl.dy_cm}×{pl.dz_cm}</td>
                    <td className="border border-slate-700 p-1.5 text-right">{pl.weight_kg} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
