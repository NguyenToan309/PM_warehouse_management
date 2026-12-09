import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  PackageCheck,
  RefreshCw,
  Scale,
  Snowflake,
  ThermometerSun,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatVnd, wmsApi } from "../api/client";
import type { KpiDashboardResponse } from "../types/wms";

interface DashboardPageProps {
  refreshTick: number;
}

const STATUS_BADGES: Record<string, string> = {
  Trống: "bg-slate-100 text-slate-700 border-slate-200",
  "Đang dùng": "bg-sky-100 text-sky-800 border-sky-200",
  Đầy: "bg-blue-100 text-blue-900 border-blue-200",
  "Cận hạn": "bg-amber-100 text-amber-800 border-amber-300",
  "Hết hạn": "bg-rose-100 text-rose-800 border-rose-200",
  Khóa: "bg-zinc-200 text-zinc-700 border-zinc-300",
};

export function DashboardPage({ refreshTick }: DashboardPageProps) {
  const [kpi, setKpi] = useState<KpiDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await wmsApi.getDashboardKpi();
      setKpi(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu KPI");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTick]);

  if (loading && !kpi) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <RefreshCw className="mr-2 h-5 w-5 animate-spin text-[#0F4C81]" />
        <span className="text-sm font-medium text-slate-600">Đang tải dữ liệu KPI kho Vinamilk...</span>
      </div>
    );
  }

  if (error && !kpi) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <p className="font-semibold">Lỗi kết nối Backend:</p>
        <p className="mt-1 text-sm">{error}</p>
        <p className="mt-2 text-xs text-rose-600">
          Gợi ý: chạy `uvicorn app_vinamilk.backend.main:app --port 8001` để bật API server.
        </p>
      </div>
    );
  }

  if (!kpi) return null;

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Tổng số Pallet</span>
            <span className="rounded-xl bg-sky-50 p-2 text-[#0F4C81]">
              <Boxes className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{kpi.total_pallets}</span>
            <span className="text-sm text-slate-500">/ {kpi.design_capacity_pallets} vị trí thiết kế</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Mô hình thu nhỏ từ AS/RS Bình Dương (27.168 pallet)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Tổng Trọng lượng Kho</span>
            <span className="rounded-xl bg-indigo-50 p-2 text-indigo-700">
              <Scale className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{kpi.total_weight_tons.toFixed(2)}</span>
            <span className="text-sm font-semibold text-indigo-700">Tấn</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Tương đương {new Intl.NumberFormat("vi-VN").format(kpi.total_weight_kg)} kg (bao gồm bì pallet)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Tỷ lệ Lấp đầy Kệ</span>
            <span className="rounded-xl bg-emerald-50 p-2 text-emerald-700">
              <PackageCheck className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{kpi.occupancy_pct}%</span>
            <span className="text-xs font-medium text-emerald-700">
              {kpi.status_counts["Trống"] ?? 0} ô trống
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0F4C81] to-sky-500"
              style={{ width: `${Math.min(100, kpi.occupancy_pct)}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Vòng quay Tồn kho (IT)</span>
            <span className="rounded-xl bg-amber-50 p-2 text-amber-700">
              <TrendingUp className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{kpi.inventory_turnover_it.toFixed(3)}</span>
            <span className="text-xs text-slate-500">vòng / kỳ</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Giá trị tồn: {formatVnd(kpi.total_inventory_value_vnd)}</p>
        </div>
      </div>

      {/* Zones & Status Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-5">
          <div className="flex items-center gap-2 text-sky-900">
            <Snowflake className="h-5 w-5 text-sky-600" />
            <h3 className="font-bold">Kho Mát Cold Chain (CL: {kpi.zones_breakdown.CL.temp_range})</h3>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white p-3 shadow-2xs">
              <p className="text-xs text-slate-500">Số Pallet</p>
              <p className="text-xl font-bold text-sky-900">{kpi.zones_breakdown.CL.pallets}</p>
            </div>
            <div className="rounded-xl bg-white p-3 shadow-2xs">
              <p className="text-xs text-slate-500">Trọng lượng</p>
              <p className="text-xl font-bold text-sky-900">
                {(kpi.zones_breakdown.CL.weight_kg / 1000).toFixed(2)} T
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-sky-800">Dãy A01–A04 • Sữa chua, Probi, Sữa thanh trùng, Phô mai</p>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-5">
          <div className="flex items-center gap-2 text-indigo-950">
            <ThermometerSun className="h-5 w-5 text-indigo-600" />
            <h3 className="font-bold">Kho Thường Ambient (ST: {kpi.zones_breakdown.ST.temp_range})</h3>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white p-3 shadow-2xs">
              <p className="text-xs text-slate-500">Số Pallet</p>
              <p className="text-xl font-bold text-indigo-950">{kpi.zones_breakdown.ST.pallets}</p>
            </div>
            <div className="rounded-xl bg-white p-3 shadow-2xs">
              <p className="text-xs text-slate-500">Trọng lượng</p>
              <p className="text-xl font-bold text-indigo-950">
                {(kpi.zones_breakdown.ST.weight_kg / 1000).toFixed(2)} T
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-indigo-800">Dãy A05–A08 • Sữa UHT, Sữa đặc Ông Thọ, Sữa bột, Vfresh</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-bold text-slate-900">Trạng thái 240 Ô kệ Lưu trữ</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(kpi.status_counts).map(([label, count]) => (
              <span
                key={label}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  STATUS_BADGES[label] || "bg-slate-100 text-slate-700"
                }`}
              >
                <span>{label}:</span>
                <span className="font-bold">{count}</span>
              </span>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Cảnh báo Cận hạn kích hoạt tự động khi HSD ≤ 30 ngày (hoặc ≤ 7 ngày với sữa thanh trùng).
          </p>
        </div>
      </div>

      {/* ABC Pareto Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Phân tích ABC (Pareto — Chương 1)</h3>
            <p className="text-xs text-slate-500">
              Giá trị tiêu thụ hàng năm (VNĐ) và tỷ trọng tích lũy (%) phân nhóm A (≤80%), B (80–95%), C (&gt;95%)
            </p>
          </div>
        </div>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={kpi.abc_pareto} margin={{ top: 10, right: 20, bottom: 30, left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="sku" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" height={60} />
              <YAxis
                yAxisId="left"
                tickFormatter={(v: number) => `${(v / 1e9).toFixed(1)} tỷ`}
                tick={{ fontSize: 11 }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11 }}
              />
              <Tooltip
                formatter={(value: number, name: string) =>
                  name.includes("%") ? `${value}%` : formatVnd(value)
                }
              />
              <Legend />
              <ReferenceLine yAxisId="right" y={80} stroke="#dc2626" strokeDasharray="4 4" label="Ngưỡng A (80%)" />
              <ReferenceLine yAxisId="right" y={95} stroke="#d97706" strokeDasharray="4 4" label="Ngưỡng B (95%)" />
              <Bar yAxisId="left" dataKey="annual_value" name="Giá trị năm (VNĐ)" fill="#0F4C81" radius={[6, 6, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cumulative_share_pct"
                name="Tích lũy (%)"
                stroke="#0ea5e9"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Near Expiry & Low Stock Alerts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-amber-200 bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-amber-800">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <h3 className="font-bold">Cảnh báo Lô hàng Cận hạn (Ưu tiên xuất FEFO)</h3>
          </div>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Lô / Vị trí</th>
                  <th className="py-2">Sản phẩm</th>
                  <th className="py-2 text-right">SL</th>
                  <th className="py-2 text-right">Còn lại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kpi.near_expiry_alerts.map((a) => (
                  <tr key={a.lot_code}>
                    <td className="py-2 font-mono">
                      <div className="font-semibold text-slate-800">{a.lot_code}</div>
                      <div className="text-[11px] text-slate-500">{a.location_code}</div>
                    </td>
                    <td className="py-2 text-slate-700">{a.product_name}</td>
                    <td className="py-2 text-right font-semibold">{a.qty_units}</td>
                    <td className="py-2 text-right">
                      <span
                        className={`rounded-full px-2 py-0.5 font-bold ${
                          a.days_left <= 7 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {a.days_left} ngày
                      </span>
                    </td>
                  </tr>
                ))}
                {kpi.near_expiry_alerts.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-slate-400">
                      Không có lô hàng cận hạn
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-3 font-bold text-slate-900">Cảnh báo Điểm đặt hàng lại (Tồn ≤ ROP)</h3>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">SKU</th>
                  <th className="py-2">Tên sản phẩm</th>
                  <th className="py-2 text-right">Tồn hiện tại</th>
                  <th className="py-2 text-right">Ngưỡng ROP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kpi.low_stock_alerts.map((item) => (
                  <tr key={item.sku}>
                    <td className="py-2 font-mono font-semibold text-[#0F4C81]">{item.sku}</td>
                    <td className="py-2 text-slate-700">{item.name}</td>
                    <td className="py-2 text-right font-bold text-rose-600">{item.current_units}</td>
                    <td className="py-2 text-right font-semibold text-slate-600">{item.rop_units}</td>
                  </tr>
                ))}
                {kpi.low_stock_alerts.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-emerald-700">
                      Tất cả 12 SKU đều đang có tồn kho an toàn trên ngưỡng ROP.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
