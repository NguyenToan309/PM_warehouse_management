import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Camera,
  Grid2x2,
  Lock,
  Pause,
  Play,
  Radio,
  Search,
  Tag,
  Unlock,
} from "lucide-react";
import { wmsApi } from "../api/client";
import { CameraScannerModal } from "../components/camera/CameraScannerModal";
import { WarehouseMap2D } from "../components/map2d/WarehouseMap2D";
import { ColorMode, DemoTask, WarehouseScene3D } from "../components/scene3d/WarehouseScene3D";
import type { WarehouseLocation, WarehouseMapResponse } from "../types/wms";

interface Warehouse3DPageProps {
  refreshTick: number;
  onDataChanged: () => void;
}

export function Warehouse3DPage({ refreshTick, onDataChanged }: Warehouse3DPageProps) {
  const [mapData, setMapData] = useState<WarehouseMapResponse | null>(null);
  const [viewMode, setViewMode] = useState<"3D" | "2D">("3D");
  const [colorMode, setColorMode] = useState<ColorMode>("STATUS");
  const [levelFilter, setLevelFilter] = useState<string>("ALL");
  const [showLabels, setShowLabels] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedLocation, setSelectedLocation] = useState<WarehouseLocation | null>(null);
  const [focusLocation, setFocusLocation] = useState<WarehouseLocation | null>(null);
  const [demoTask, setDemoTask] = useState<DemoTask | null>(null);
  const [camLocateOpen, setCamLocateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMap = async () => {
    setError(null);
    try {
      const data = await wmsApi.getWarehouseMap();
      setMapData(data);
      if (selectedLocation) {
        const updated = data.locations.find((l) => l.id === selectedLocation.id) || null;
        setSelectedLocation(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải sơ đồ kho");
    }
  };

  useEffect(() => {
    void loadMap();
  }, [refreshTick]);

  const matchedLocationIds = useMemo(() => {
    const set = new Set<number>();
    if (!mapData) return set;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return set;

    for (const loc of mapData.locations) {
      const hay = [
        loc.location_code,
        loc.lot?.sku,
        loc.lot?.product_name,
        loc.lot?.lot_code,
        loc.lot?.pallet_code,
        loc.lot?.rfid_epc,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (hay.includes(q)) {
        set.add(loc.id);
      }
    }
    return set;
  }, [mapData, searchQuery]);

  const handleSearchFocus = () => {
    if (!mapData || matchedLocationIds.size === 0) return;
    const first = mapData.locations.find((l) => matchedLocationIds.has(l.id));
    if (first) {
      setSelectedLocation(first);
      setFocusLocation(first);
      setViewMode("3D");
    }
  };

  const handleToggleLock = async (loc: WarehouseLocation) => {
    try {
      await wmsApi.toggleLocationLock(
        loc.id,
        !loc.is_locked,
        !loc.is_locked ? "Khóa bảo trì từ giao diện 3D/2D" : undefined
      );
      await loadMap();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể thay đổi trạng thái khóa");
    }
  };

  const triggerCraneDemo = (type: "INBOUND" | "OUTBOUND" | "FULL_CYCLE") => {
    if (!mapData) return;
    const target =
      selectedLocation && (selectedLocation.zone_code === "CL" || selectedLocation.zone_code === "ST")
        ? selectedLocation
        : mapData.locations.find((l) => (l.zone_code === "CL" || l.zone_code === "ST") && l.lot !== null) || null;
    if (target) {
      setSelectedLocation(target);
    }
    setIsPlaying(true);
    setDemoTask({ type, targetLocation: target, startedAt: Date.now() });
  };

  const handleCameraLocate = async (code: string) => {
    setError(null);
    try {
      const res = await wmsApi.lookupCode(code);
      const queryTarget = res.lots[0]?.location_code || res.product.sku;
      setSearchQuery(queryTarget);
      if (mapData) {
        const target = mapData.locations.find(
          (l) => l.location_code === queryTarget || l.lot?.sku === res.product.sku
        );
        if (target) {
          setSelectedLocation(target);
          setFocusLocation(target);
          setViewMode("3D");
        }
      }
      setCamLocateOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tìm thấy vị trí khớp mã quét");
    }
  };

  if (!mapData) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        {error ? `Lỗi: ${error}` : "Đang tải mô hình kho 3D AS/RS Vinamilk..."}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setViewMode("3D")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                viewMode === "3D" ? "bg-[#0F4C81] text-white" : "text-slate-600"
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              Mô phỏng 3D AS/RS
            </button>
            <button
              onClick={() => setViewMode("2D")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                viewMode === "2D" ? "bg-[#0F4C81] text-white" : "text-slate-600"
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              Sơ đồ 2D Cắt tầng
            </button>
          </div>

          <select
            value={colorMode}
            onChange={(e) => setColorMode(e.target.value as ColorMode)}
            className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="STATUS">Màu theo Trạng thái</option>
            <option value="ABC">Màu theo Nhóm ABC</option>
            <option value="TEMP">Màu theo Vùng Nhiệt độ</option>
          </select>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Tất cả 5 tầng (L1–L5)</option>
            <option value="L1">Chỉ tầng L1</option>
            <option value="L2">Chỉ tầng L2</option>
            <option value="L3">Chỉ tầng L3</option>
            <option value="L4">Chỉ tầng L4</option>
            <option value="L5">Chỉ tầng L5</option>
          </select>

          <button
            onClick={() => setShowLabels((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
              showLabels
                ? "border-sky-300 bg-sky-50 text-sky-800"
                : "border-slate-300 bg-white text-slate-600"
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            Tên Kệ/Cột/Tầng
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm SKU, Lô, Vị trí..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearchFocus()}
              className="w-48 rounded-xl border border-slate-300 py-1.5 pl-8 pr-2 text-xs focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
          <button
            onClick={() => setCamLocateOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
          >
            <Camera className="h-3.5 w-3.5" />
            Quét Định vị
          </button>
          {matchedLocationIds.size > 0 && (
            <button
              onClick={handleSearchFocus}
              className="rounded-xl bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
            >
              Bay tới ({matchedLocationIds.size})
            </button>
          )}

          {viewMode === "3D" && (
            <>
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isPlaying ? "Tạm dừng" : "Chạy"}
              </button>
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="rounded-xl border border-slate-300 px-2 py-1.5 text-xs font-semibold"
              >
                <option value={0.5}>0.5x</option>
                <option value={1}>1x</option>
                <option value={2}>2x</option>
              </select>
              <button
                onClick={() => triggerCraneDemo("FULL_CYCLE")}
                className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
              >
                Demo 4 Bước (Full)
              </button>
              <button
                onClick={() => triggerCraneDemo("INBOUND")}
                className="rounded-xl bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Demo Nhập
              </button>
              <button
                onClick={() => triggerCraneDemo("OUTBOUND")}
                className="rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Demo Xuất
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <span className="text-[11px] font-semibold text-slate-500">Tổng vị trí kho</span>
          <p className="text-lg font-bold text-slate-900">{mapData.summary.total_locations} vị trí</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <span className="text-[11px] font-semibold text-slate-500">Tổng Pallet hiện có</span>
          <p className="text-lg font-bold text-[#0F4C81]">{mapData.summary.total_pallets} pallet</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <span className="text-[11px] font-semibold text-slate-500">Tổng Trọng lượng trong kho</span>
          <p className="text-lg font-bold text-indigo-700">
            {mapData.summary.total_weight_tons.toFixed(2)} tấn ({new Intl.NumberFormat("vi-VN").format(mapData.summary.total_weight_kg)} kg)
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <span className="text-[11px] font-semibold text-slate-500">Trạng thái Crane / AGV</span>
          <p className="text-sm font-bold text-emerald-700">
            {demoTask
              ? `Đang mô phỏng ${
                  demoTask.type === "FULL_CYCLE"
                    ? "TOÀN QUY TRÌNH 4 BƯỚC"
                    : demoTask.type === "INBOUND"
                      ? "NHẬP KHO"
                      : "XUẤT KHO"
                }`
              : isPlaying
                ? "Vận hành tự động 24/7"
                : "Đang tạm dừng"}
          </p>
        </div>
      </div>

      {/* Main Canvas + Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-9">
          {viewMode === "3D" ? (
            <WarehouseScene3D
              locations={mapData.locations}
              selectedLocation={selectedLocation}
              matchedLocationIds={matchedLocationIds}
              focusLocation={focusLocation}
              colorMode={colorMode}
              levelFilter={levelFilter}
              showLabels={showLabels}
              isPlaying={isPlaying}
              speed={speed}
              demoTask={demoTask}
              onSelectLocation={(loc) => setSelectedLocation(loc)}
            />
          ) : (
            <WarehouseMap2D
              mapData={mapData}
              levelFilter={levelFilter}
              selectedLocation={selectedLocation}
              matchedLocationIds={matchedLocationIds}
              onSelectLevel={(lv) => setLevelFilter(lv)}
              onSelectLocation={(loc) => setSelectedLocation(loc)}
              onFocusIn3D={(loc) => {
                setSelectedLocation(loc);
                setFocusLocation(loc);
                setViewMode("3D");
              }}
            />
          )}
        </div>

        {/* Location / Pallet Inspector */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-3">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
            Chi tiết Vị trí &amp; Pallet
          </h3>

          {!selectedLocation ? (
            <p className="mt-4 text-xs text-slate-500">
              Click trực tiếp vào một pallet hoặc ô kệ trên mô hình 3D / sơ đồ 2D để xem thông tin SKU, RFID, trọng lượng và hạn sử dụng.
            </p>
          ) : (
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="font-mono text-sm font-extrabold text-[#0F4C81]">
                  {selectedLocation.location_code}
                </div>
                <div className="mt-1 text-slate-600">{selectedLocation.zone_name}</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded bg-slate-200 px-2 py-0.5 font-semibold text-slate-800">
                    {selectedLocation.status}
                  </span>
                  <span className="rounded bg-sky-100 px-2 py-0.5 font-semibold text-sky-800">
                    Khu ABC: {selectedLocation.abc_zone}
                  </span>
                </div>
              </div>

              {selectedLocation.lot ? (
                <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/40 p-3">
                  <div>
                    <span className="text-[11px] text-slate-500">Sản phẩm</span>
                    <p className="font-bold text-slate-900">{selectedLocation.lot.product_name}</p>
                    <p className="font-mono text-[11px] text-[#0F4C81]">SKU: {selectedLocation.lot.sku}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[11px] text-slate-500">Mã Lô</span>
                      <p className="font-mono font-semibold">{selectedLocation.lot.lot_code}</p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Mã Pallet</span>
                      <p className="font-mono font-semibold">{selectedLocation.lot.pallet_code}</p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Số lượng</span>
                      <p className="font-bold text-slate-900">
                        {selectedLocation.lot.qty_units} / {selectedLocation.lot.units_per_pallet}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Trọng lượng</span>
                      <p className="font-bold text-slate-900">{selectedLocation.lot.weight_kg} kg</p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">NSX</span>
                      <p className="font-semibold">{selectedLocation.lot.mfg_date}</p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">HSD</span>
                      <p className="font-bold text-amber-700">
                        {selectedLocation.lot.exp_date} ({selectedLocation.lot.days_to_expiry}d)
                      </p>
                    </div>
                  </div>
                  {selectedLocation.lot.rfid_epc && (
                    <div className="flex items-center gap-1.5 rounded bg-emerald-100 px-2 py-1 font-mono text-[10px] text-emerald-900">
                      <Radio className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{selectedLocation.lot.rfid_epc}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-3 text-slate-500">
                  Vị trí đang trống (Tải trọng tối đa: {selectedLocation.max_weight_kg} kg).
                  {selectedLocation.lock_reason && (
                    <p className="mt-1 font-semibold text-rose-600">Lý do khóa: {selectedLocation.lock_reason}</p>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  onClick={() => void handleToggleLock(selectedLocation)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                    selectedLocation.is_locked
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-slate-200 text-slate-800 hover:bg-slate-300"
                  }`}
                >
                  {selectedLocation.is_locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {selectedLocation.is_locked ? "Mở khóa vị trí" : "Khóa bảo trì vị trí"}
                </button>
                {(selectedLocation.zone_code === "CL" || selectedLocation.zone_code === "ST") && (
                  <button
                    onClick={() => triggerCraneDemo(selectedLocation.lot ? "OUTBOUND" : "INBOUND")}
                    className="rounded-xl bg-[#0F4C81] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0c3c66]"
                  >
                    Mô phỏng Crane Exyz tại ô này
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <CameraScannerModal
        isOpen={camLocateOpen}
        mode="SCAN"
        title="Quét Camera Định vị Pallet trên Kho 3D"
        hint="Quét SKU / EAN-13 / Lot / RFID để bay camera 3D tới đúng ô kệ"
        demoCodes={mapData.locations
          .filter((l) => l.lot !== null)
          .slice(0, 4)
          .map((l) => ({
            label: `${l.location_code} (${l.lot?.sku})`,
            code: l.lot?.lot_code || "",
          }))}
        onScanCode={(c) => void handleCameraLocate(c)}
        onClose={() => setCamLocateOpen(false)}
      />
    </div>
  );
}
