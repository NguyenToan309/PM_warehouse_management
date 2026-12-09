import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Container,
  FileSpreadsheet,
  Pause,
  Play,
  RotateCcw,
  Scale,
  Sparkles,
} from "lucide-react";
import { wmsApi } from "../api/client";
import { ContainerScene3D } from "../components/scene3d/ContainerScene3D";
import type { ContainerPlan, OutboundOrder, Product } from "../types/wms";

interface ContainerPageProps {
  refreshTick: number;
  initialOutboundId?: number | null;
}

export function ContainerPage({ refreshTick, initialOutboundId }: ContainerPageProps) {
  const [plans, setPlans] = useState<ContainerPlan[]>([]);
  const [outboundOrders, setOutboundOrders] = useState<OutboundOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activePlan, setActivePlan] = useState<ContainerPlan | null>(null);

  const [containerType, setContainerType] = useState("20FT_REEFER");
  const [sourceMode, setSourceMode] = useState<"OUTBOUND" | "CUSTOM">(initialOutboundId ? "OUTBOUND" : "CUSTOM");
  const [selectedOutboundId, setSelectedOutboundId] = useState<number>(initialOutboundId || 0);
  const [customSkuIdx, setCustomSkuIdx] = useState(0);
  const [customQtyPallets, setCustomQtyPallets] = useState(10);

  const [visibleStep, setVisibleStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [planList, outList, prodList] = await Promise.all([
        wmsApi.listContainerPlans(),
        wmsApi.listOutbound(),
        wmsApi.listProducts(),
      ]);
      setPlans(planList);
      setOutboundOrders(outList);
      setProducts(prodList);

      if (initialOutboundId) {
        setSourceMode("OUTBOUND");
        setSelectedOutboundId(initialOutboundId);
      } else if (outList.length > 0 && selectedOutboundId === 0) {
        setSelectedOutboundId(outList[0].id);
      }

      if (!activePlan && planList.length > 0) {
        setActivePlan(planList[0]);
        setVisibleStep(planList[0].placements.length);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu container");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTick, initialOutboundId]);

  useEffect(() => {
    if (!isPlaying || !activePlan) return;
    if (visibleStep >= activePlan.placements.length) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setVisibleStep((s) => s + 1);
    }, 650);
    return () => clearTimeout(timer);
  }, [isPlaying, visibleStep, activePlan]);

  const handlePack = async () => {
    setError(null);
    try {
      let payload: Record<string, unknown>;
      if (sourceMode === "OUTBOUND" && selectedOutboundId > 0) {
        payload = { container_type: containerType, outbound_order_id: selectedOutboundId };
      } else {
        const prod = products[customSkuIdx] || products[0];
        if (!prod) throw new Error("Chưa có dữ liệu SKU");
        payload = {
          container_type: containerType,
          items: [
            {
              sku: prod.sku,
              name: prod.name,
              lot_code: `LOT-CONT-${prod.sku.slice(-5)}`,
              pallet_code: `PLT-CONT-01`,
              length_cm: prod.length_cm,
              width_cm: prod.width_cm,
              height_cm: Math.min(prod.height_cm, 110),
              weight_kg: prod.pallet_gross_weight_kg,
              qty: customQtyPallets,
              stackable: prod.stackable,
              color: prod.storage_zone_type === "CL" ? "#0ea5e9" : "#1d4ed8",
            },
          ],
        };
      }
      const created = await wmsApi.packContainer(payload);
      setActivePlan(created);
      setVisibleStep(0);
      setIsPlaying(true);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tính toán xếp container 3D");
    }
  };

  const loadBalance = activePlan
    ? (() => {
        const visiblePlacements = activePlan.placements.slice(0, visibleStep);
        const currentPlacement = visibleStep > 0 ? activePlan.placements[visibleStep - 1] : null;
        let loadedWeightKg = 0;
        let frontWeightKg = 0;
        let rearWeightKg = 0;
        let leftWeightKg = 0;
        let rightWeightKg = 0;
        for (const p of visiblePlacements) {
          loadedWeightKg += p.weight_kg;
          const cx = p.x_cm + p.dx_cm / 2;
          const cy = p.y_cm + p.dy_cm / 2;
          if (cx < activePlan.inner_l_cm / 2) frontWeightKg += p.weight_kg;
          else rearWeightKg += p.weight_kg;
          if (cy < activePlan.inner_w_cm / 2) leftWeightKg += p.weight_kg;
          else rightWeightKg += p.weight_kg;
        }
        const frontPct = loadedWeightKg > 0 ? Math.round((frontWeightKg / loadedWeightKg) * 100) : 50;
        const rearPct = loadedWeightKg > 0 ? 100 - frontPct : 50;
        const leftPct = loadedWeightKg > 0 ? Math.round((leftWeightKg / loadedWeightKg) * 100) : 50;
        const rightPct = loadedWeightKg > 0 ? 100 - leftPct : 50;
        const axleWarning =
          loadedWeightKg > 0 && (frontPct > 60 || rearPct > 60 || leftPct > 60 || rightPct > 60);
        return {
          currentPlacement,
          loadedWeightKg,
          frontWeightKg,
          rearWeightKg,
          leftWeightKg,
          rightWeightKg,
          frontPct,
          rearPct,
          leftPct,
          rightPct,
          axleWarning,
        };
      })()
    : null;

  return (
    <div className="space-y-6">
      {/* Control Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Mô phỏng Đóng Container Lạnh 3D (Load Plan)</h2>
            <p className="text-xs text-slate-500">
              Thuật toán 3D Bin/Pallet Packing: kiểm tra giới hạn tải trọng, thể tích lấp đầy (%) và cân bằng Trọng tâm (CoG)
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Loại Container</label>
            <select
              value={containerType}
              onChange={(e) => setContainerType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="20FT_REEFER">20ft Reefer (Container Lạnh)</option>
              <option value="40FT_REEFER">40ft Reefer (Container Lạnh)</option>
              <option value="20FT_DC">20ft Dry Container</option>
              <option value="40FT_DC">40ft Dry Container</option>
              <option value="40FT_HC">40ft High Cube</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Nguồn hàng</label>
            <select
              value={sourceMode}
              onChange={(e) => setSourceMode(e.target.value as "OUTBOUND" | "CUSTOM")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="CUSTOM">Chọn Pallet mô phỏng</option>
              <option value="OUTBOUND">Từ Phiếu Xuất kho</option>
            </select>
          </div>

          {sourceMode === "OUTBOUND" ? (
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-slate-600">Phiếu Xuất kho (02-VT)</label>
              <select
                value={selectedOutboundId}
                onChange={(e) => setSelectedOutboundId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                {outboundOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.doc_number} — {o.customer_name} ({o.status})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Sản phẩm SKU</label>
                <select
                  value={customSkuIdx}
                  onChange={(e) => setCustomSkuIdx(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {products.map((p, i) => (
                    <option key={p.id} value={i}>
                      {p.sku} — {p.pallet_gross_weight_kg} kg/plt
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-1">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Số Pallet</label>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={customQtyPallets}
                  onChange={(e) => setCustomQtyPallets(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                />
              </div>
            </>
          )}

          <div className="flex items-end sm:col-span-3">
            <button
              onClick={() => void handlePack()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3c66]"
            >
              <Sparkles className="h-4 w-4" />
              Tính &amp; Đóng Container 3D
            </button>
          </div>
        </div>
        {error && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
      </div>

      {/* Active Plan 3D + Details */}
      {activePlan && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] text-slate-500">Số Pallet đã xếp</span>
              <p className="text-xl font-bold text-[#0F4C81]">
                {activePlan.placements.length} pallet
                {activePlan.unplaced.length > 0 && (
                  <span className="ml-1 text-xs text-rose-600">(Dư {activePlan.unplaced.length})</span>
                )}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] text-slate-500">Tỷ lệ lấp đầy Thể tích</span>
              <p className="text-xl font-bold text-sky-700">{activePlan.volume_utilization_pct}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] text-slate-500">Tải trọng hàng / Max</span>
              <p className="text-base font-bold text-slate-900">
                {new Intl.NumberFormat("vi-VN").format(activePlan.total_cargo_weight_kg)} /{" "}
                {new Intl.NumberFormat("vi-VN").format(activePlan.max_payload_kg)} kg
              </p>
              <span className="text-[11px] text-slate-500">({activePlan.weight_utilization_pct}%)</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] text-slate-500">Cân bằng Trọng tâm (CoG)</span>
              <p
                className={`mt-0.5 flex items-center gap-1 text-sm font-bold ${
                  activePlan.is_balanced ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {activePlan.is_balanced ? <CheckCircle2 className="h-4 w-4" /> : <Scale className="h-4 w-4" />}
                {activePlan.is_balanced ? "Đạt cân bằng" : "Cảnh báo lệch tâm"}
              </p>
              <span className="text-[10px] text-slate-500">
                CoG: ({activePlan.cog_x_cm}, {activePlan.cog_y_cm}, {activePlan.cog_z_cm}) cm
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="space-y-3 xl:col-span-8">
              {/* Step-by-Step Loading Guide Banner */}
              <div className="rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0F4C81]">
                    Hướng dẫn xếp từng bước (EasyCargo Step-by-Step): Bước {visibleStep} /{" "}
                    {activePlan.placements.length}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-600">
                    Đã xếp: {new Intl.NumberFormat("vi-VN").format(Math.round(loadBalance?.loadedWeightKg ?? 0))} kg
                  </span>
                </div>
                {loadBalance?.currentPlacement ? (
                  <p className="mt-1 text-slate-700">
                    Đặt pallet{" "}
                    <strong className="font-mono text-[#0F4C81]">
                      {loadBalance.currentPlacement.pallet_code || `#${loadBalance.currentPlacement.step}`}
                    </strong>{" "}
                    (<strong>{loadBalance.currentPlacement.sku}</strong> — {loadBalance.currentPlacement.name}) tại tọa độ{" "}
                    <span className="font-mono font-semibold">
                      ({loadBalance.currentPlacement.x_cm}, {loadBalance.currentPlacement.y_cm},{" "}
                      {loadBalance.currentPlacement.z_cm}) cm
                    </span>{" "}
                    •{" "}
                    <span className="font-semibold">
                      {loadBalance.currentPlacement.rotated ? "Xoay ngang 90°" : "Giữ thẳng hướng chuẩn"}
                    </span>{" "}
                    • {loadBalance.currentPlacement.weight_kg} kg
                  </p>
                ) : (
                  <p className="mt-1 text-slate-600">
                    Nhấn <strong>Chạy xếp Cont</strong> hoặc <strong>Bước tiếp</strong> để mô phỏng trình tự đóng từng
                    pallet từ đầu vách lạnh ra cửa container.
                  </p>
                )}
              </div>

              <ContainerScene3D plan={activePlan} visibleStep={visibleStep} />

              {/* Animation Playback Controls */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
                <button
                  onClick={() => {
                    if (visibleStep >= activePlan.placements.length) setVisibleStep(0);
                    setIsPlaying((p) => !p);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlaying ? "Tạm dừng" : "Chạy xếp Cont"}
                </button>
                <button
                  type="button"
                  disabled={visibleStep <= 0}
                  onClick={() => {
                    setIsPlaying(false);
                    setVisibleStep((s) => Math.max(0, s - 1));
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Lùi
                </button>
                <button
                  type="button"
                  disabled={visibleStep >= activePlan.placements.length}
                  onClick={() => {
                    setIsPlaying(false);
                    setVisibleStep((s) => Math.min(activePlan.placements.length, s + 1));
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Bước tiếp
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setVisibleStep(0);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Đặt lại
                </button>
                <input
                  type="range"
                  min={0}
                  max={activePlan.placements.length}
                  value={visibleStep}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setVisibleStep(Number(e.target.value));
                  }}
                  className="min-w-[120px] flex-1"
                />
                <span className="font-mono text-xs font-bold text-slate-700">
                  Bước {visibleStep} / {activePlan.placements.length}
                </span>
                <a
                  href={`/api/documents/LOAD_PLAN/${activePlan.id}/export-xlsx`}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Excel Load Plan
                </a>
              </div>

              {/* Front/Rear & Left/Right Load Balance (EasyCargo style) */}
              {loadBalance && (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Scale className="h-4 w-4 text-[#0F4C81]" />
                      Phân bổ tải trọng theo Trục container (Tại bước {visibleStep})
                    </h4>
                    {loadBalance.axleWarning ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Cảnh báo lệch trục (&gt;60%)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Phân bổ trục ổn định
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-600">
                        <span>Đầu cont / Vách lạnh: {loadBalance.frontPct}% ({Math.round(loadBalance.frontWeightKg)} kg)</span>
                        <span>Cửa cont: {loadBalance.rearPct}% ({Math.round(loadBalance.rearWeightKg)} kg)</span>
                      </div>
                      <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                        <div
                          style={{ width: `${loadBalance.frontPct}%` }}
                          className="bg-[#0F4C81] transition-all duration-300"
                        />
                        <div
                          style={{ width: `${loadBalance.rearPct}%` }}
                          className="bg-sky-400 transition-all duration-300"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-600">
                        <span>Mạn trái: {loadBalance.leftPct}% ({Math.round(loadBalance.leftWeightKg)} kg)</span>
                        <span>Mạn phải: {loadBalance.rightPct}% ({Math.round(loadBalance.rightWeightKg)} kg)</span>
                      </div>
                      <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                        <div
                          style={{ width: `${loadBalance.leftPct}%` }}
                          className="bg-emerald-600 transition-all duration-300"
                        />
                        <div
                          style={{ width: `${loadBalance.rightPct}%` }}
                          className="bg-teal-400 transition-all duration-300"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* History & Coordinates */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 xl:col-span-4">
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                  <Container className="h-4 w-4 text-[#0F4C81]" />
                  Lịch sử Phương án Đóng Cont
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {plans.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setActivePlan(p);
                        setVisibleStep(p.placements.length);
                        setIsPlaying(false);
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                        activePlan.id === p.id
                          ? "border-[#0F4C81] bg-[#0F4C81] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700"
                      }`}
                    >
                      {p.plan_code}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-96 overflow-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="py-1.5">B#</th>
                      <th className="py-1.5">SKU</th>
                      <th className="py-1.5">Tọa độ (cm)</th>
                      <th className="py-1.5 text-right">Kg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activePlan.placements.map((pl) => (
                      <tr
                        key={pl.step}
                        onClick={() => {
                          setIsPlaying(false);
                          setVisibleStep(pl.step);
                        }}
                        className={`cursor-pointer ${pl.step === visibleStep ? "bg-amber-50 font-bold" : "hover:bg-slate-50"}`}
                      >
                        <td className="py-1.5 font-mono">{pl.step}</td>
                        <td className="py-1.5 font-mono text-[#0F4C81]">{pl.sku}</td>
                        <td className="py-1.5 font-mono">
                          ({pl.x_cm}, {pl.y_cm}, {pl.z_cm}){pl.rotated ? " ↻" : ""}
                        </td>
                        <td className="py-1.5 text-right">{pl.weight_kg}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
