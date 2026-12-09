import { Eye } from "lucide-react";
import type { WarehouseLocation, WarehouseMapResponse } from "../../types/wms";

interface WarehouseMap2DProps {
  mapData: WarehouseMapResponse;
  levelFilter: string;
  selectedLocation: WarehouseLocation | null;
  matchedLocationIds: Set<number>;
  onSelectLevel: (level: string) => void;
  onSelectLocation: (loc: WarehouseLocation) => void;
  onFocusIn3D: (loc: WarehouseLocation) => void;
}

const CELL_STYLES: Record<string, string> = {
  Trống: "border-slate-200 bg-slate-50 text-slate-400 hover:border-slate-400",
  "Đang dùng": "border-sky-300 bg-sky-50 text-sky-900 hover:border-sky-500",
  Đầy: "border-blue-400 bg-blue-100 text-blue-950 hover:border-blue-600",
  "Cận hạn": "border-amber-400 bg-amber-100 text-amber-950 hover:border-amber-600",
  "Hết hạn": "border-rose-400 bg-rose-100 text-rose-950 hover:border-rose-600",
  Khóa: "border-zinc-400 bg-zinc-200 text-zinc-700 hover:border-zinc-600",
};

export function WarehouseMap2D({
  mapData,
  levelFilter,
  selectedLocation,
  matchedLocationIds,
  onSelectLevel,
  onSelectLocation,
  onFocusIn3D,
}: WarehouseMap2DProps) {
  const activeLevel = levelFilter === "ALL" ? "L1" : levelFilter;
  const aisles = ["A01", "A02", "A03", "A04", "A05", "A06", "A07", "A08"];
  const bays = ["B01", "B02", "B03", "B04", "B05", "B06"];

  const lookup = new Map<string, WarehouseLocation>();
  for (const loc of mapData.locations) {
    if ((loc.zone_code === "CL" || loc.zone_code === "ST") && loc.level === activeLevel) {
      lookup.set(`${loc.aisle}-${loc.bay}`, loc);
    }
  }

  const opZones = ["RC", "PK", "SG", "SH"];

  return (
    <div className="space-y-5">
      {/* Level Selector + Operational Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-700">Tầng kệ hiển thị (Sơ đồ 2D):</span>
          {["L1", "L2", "L3", "L4", "L5"].map((lv) => (
            <button
              key={lv}
              onClick={() => onSelectLevel(lv)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                activeLevel === lv ? "bg-[#0F4C81] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {lv}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">
          Chuẩn định danh 5 cấp: <code className="font-mono font-semibold text-[#0F4C81]">Zone-Aisle-Bay-Level-Bin</code>
        </span>
      </div>

      {/* Main Rack Matrix */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
        <div className="min-w-[780px]">
          <div className="mb-2 grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-600">
            <div className="rounded bg-slate-100 py-1.5">Dãy \ Khoang</div>
            {bays.map((b) => (
              <div key={b} className="rounded bg-slate-100 py-1.5">
                Cột {b}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {aisles.map((a, idx) => {
              const isCold = idx < 4;
              return (
                <div key={a} className="grid grid-cols-7 gap-2">
                  <div
                    className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-xs font-bold ${
                      isCold ? "border-sky-300 bg-sky-50 text-sky-900" : "border-indigo-200 bg-indigo-50 text-indigo-900"
                    }`}
                  >
                    <span>Dãy {a}</span>
                    <span className="text-[10px] font-medium">{isCold ? "CL (2–6°C)" : "ST (18–25°C)"}</span>
                  </div>

                  {bays.map((b) => {
                    const loc = lookup.get(`${a}-${b}`);
                    if (!loc) return <div key={b} className="rounded-xl bg-slate-50" />;
                    const isSel = selectedLocation?.id === loc.id;
                    const isMatch = matchedLocationIds.has(loc.id);

                    return (
                      <button
                        key={loc.id}
                        onClick={() => onSelectLocation(loc)}
                        className={`relative flex flex-col justify-between rounded-xl border p-2 text-left transition ${
                          CELL_STYLES[loc.status] || CELL_STYLES["Trống"]
                        } ${isSel ? "ring-2 ring-[#0F4C81] ring-offset-1" : ""} ${
                          isMatch ? "ring-2 ring-amber-400" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-bold">{loc.short_code}</span>
                          {loc.lot && (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                onFocusIn3D(loc);
                              }}
                              title="Xem trên 3D"
                              className="rounded bg-white/80 p-0.5 text-[#0F4C81] hover:bg-white"
                            >
                              <Eye className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        {loc.lot ? (
                          <div className="mt-1">
                            <div className="truncate font-mono text-[11px] font-bold">{loc.lot.sku}</div>
                            <div className="text-[10px]">
                              {loc.lot.qty_units} đv • {loc.lot.weight_kg} kg
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 text-[10px] font-semibold">{loc.status}</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Operational Zones Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {opZones.map((zc) => {
          const slots = mapData.locations.filter((l) => l.zone_code === zc);
          const pallets = slots.filter((s) => s.lot !== null).length;
          return (
            <div key={zc} className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-900">Khu {zc}</span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {pallets} / {slots.length} ô
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {slots.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => onSelectLocation(s)}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                      s.lot ? "border-sky-400 bg-sky-100 text-sky-900" : "border-slate-200 bg-slate-50 text-slate-500"
                    }`}
                  >
                    {s.bay}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Totals by Aisle & Level */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h4 className="mb-2 text-xs font-bold uppercase text-slate-700">Tổng Pallet &amp; Trọng lượng theo Dãy kệ</h4>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-1.5">Dãy kệ</th>
                <th className="py-1.5 text-right">Số Pallet</th>
                <th className="py-1.5 text-right">Tổng Trọng lượng (kg)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mapData.summary.by_aisle.map((a) => (
                <tr key={a.aisle}>
                  <td className="py-1.5 font-mono font-bold text-[#0F4C81]">{a.aisle}</td>
                  <td className="py-1.5 text-right font-semibold">{a.pallets}</td>
                  <td className="py-1.5 text-right">{new Intl.NumberFormat("vi-VN").format(a.weight_kg)} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h4 className="mb-2 text-xs font-bold uppercase text-slate-700">Tổng Pallet &amp; Trọng lượng theo Tầng kệ</h4>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-1.5">Tầng kệ</th>
                <th className="py-1.5 text-right">Số Pallet</th>
                <th className="py-1.5 text-right">Tổng Trọng lượng (kg)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mapData.summary.by_level.map((lv) => (
                <tr key={lv.level}>
                  <td className="py-1.5 font-mono font-bold text-[#0F4C81]">{lv.level}</td>
                  <td className="py-1.5 text-right font-semibold">{lv.pallets}</td>
                  <td className="py-1.5 text-right">{new Intl.NumberFormat("vi-VN").format(lv.weight_kg)} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
