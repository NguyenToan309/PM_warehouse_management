import { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Box,
  Calculator,
  ClipboardCheck,
  Container,
  FileText,
  LayoutDashboard,
  QrCode,
  RotateCcw,
  Sliders,
} from "lucide-react";
import { wmsApi } from "./api/client";
import { AuditPage } from "./pages/AuditPage";
import { ContainerPage } from "./pages/ContainerPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { EoqAnalyticsPage } from "./pages/EoqAnalyticsPage";
import { InboundPage } from "./pages/InboundPage";
import { OutboundPage } from "./pages/OutboundPage";
import { ProductsPage } from "./pages/ProductsPage";
import { Warehouse3DPage } from "./pages/Warehouse3DPage";
import { WarehouseConfigPage } from "./pages/WarehouseConfigPage";

type TabId =
  | "dashboard"
  | "warehouse3d"
  | "capacity"
  | "products"
  | "inbound"
  | "audit"
  | "outbound"
  | "container"
  | "eoq"
  | "documents";

type NavItem = { id: TabId; label: string; icon: JSX.Element };

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "TỔNG QUAN",
    items: [{ id: "dashboard", label: "Tổng quan KPI & ABC", icon: <LayoutDashboard className="h-4 w-4" /> }],
  },
  {
    title: "BƯỚC 1: NHẬP KHO",
    items: [{ id: "inbound", label: "Nhập kho (01-VT)", icon: <ArrowDownToLine className="h-4 w-4" /> }],
  },
  {
    title: "BƯỚC 2: LƯU KHO",
    items: [
      { id: "products", label: "SKU / Barcode / RFID", icon: <QrCode className="h-4 w-4" /> },
      { id: "capacity", label: "Sức chứa 4 bước", icon: <Sliders className="h-4 w-4" /> },
      { id: "warehouse3d", label: "Kho 3D AS/RS & 2D", icon: <Box className="h-4 w-4" /> },
    ],
  },
  {
    title: "BƯỚC 3: KIỂM KHO",
    items: [{ id: "audit", label: "Kiểm kho & Đối chiếu (IRA %)", icon: <ClipboardCheck className="h-4 w-4" /> }],
  },
  {
    title: "BƯỚC 4: XUẤT KHO",
    items: [
      { id: "outbound", label: "Xuất kho (02-VT)", icon: <ArrowUpFromLine className="h-4 w-4" /> },
      { id: "container", label: "Đóng Container Lạnh 3D", icon: <Container className="h-4 w-4" /> },
    ],
  },
  {
    title: "CHỨNG TỪ & PHÂN TÍCH",
    items: [
      { id: "documents", label: "Bộ Chứng từ TT 200", icon: <FileText className="h-4 w-4" /> },
      { id: "eoq", label: "Máy tính EOQ & 5S", icon: <Calculator className="h-4 w-4" /> },
    ],
  },
];

const WORKFLOW_STEPS: Array<{ step: number; label: string; targetTab: TabId; ownedTabs: TabId[] }> = [
  { step: 1, label: "B1: Nhập kho", targetTab: "inbound", ownedTabs: ["inbound"] },
  { step: 2, label: "B2: Lưu kho 3D", targetTab: "warehouse3d", ownedTabs: ["products", "capacity", "warehouse3d"] },
  { step: 3, label: "B3: Kiểm kho", targetTab: "audit", ownedTabs: ["audit"] },
  { step: 4, label: "B4: Xuất kho & Cont", targetTab: "outbound", ownedTabs: ["outbound", "container"] },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [resetting, setResetting] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedOutboundForCont, setSelectedOutboundForCont] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void wmsApi
      .health()
      .then(() => setBackendOnline(true))
      .catch(() => setBackendOnline(false));
  }, [refreshTick]);

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      const res = await wmsApi.resetDemo();
      setToast(res.message);
      setRefreshTick((t) => t + 1);
      setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Reset thất bại");
    } finally {
      setResetting(false);
    }
  };

  const activeGroup = NAV_GROUPS.find((g) => g.items.some((n) => n.id === activeTab));
  const activeItem = activeGroup?.items.find((n) => n.id === activeTab);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="no-print flex w-64 shrink-0 flex-col bg-[#0F4C81] text-white">
        <div className="border-b border-white/15 px-5 py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-400 font-black text-[#0F4C81]">
              V
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-wide">VINAMILK WMS 3D</h1>
              <p className="text-[11px] text-sky-200">AS/RS &amp; Cold Chain Simulator</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-3 overflow-y-auto p-3">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-sky-300/80">
                {group.title}
              </p>
              {group.items.map((item) => {
                const active = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? "bg-white text-[#0F4C81] shadow-sm"
                        : "text-sky-100 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-white/15 p-4 text-[11px] text-sky-200">
          <p className="font-semibold text-white">Môn: Quản trị kho hàng (416038)</p>
          <p className="mt-0.5">GVHD: ThS. Trần Văn Tuyến</p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="no-print border-b border-slate-200 bg-white px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                {activeGroup && (
                  <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0F4C81]">
                    {activeGroup.title}
                  </span>
                )}
                <h2 className="text-base font-bold text-slate-900">{activeItem?.label}</h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Quy trình chuẩn 4 bước: Nhập kho → Lưu kho 3D AS/RS → Kiểm kho → Xuất kho &amp; Container lạnh
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  backendOnline === true
                    ? "bg-emerald-50 text-emerald-700"
                    : backendOnline === false
                      ? "bg-rose-50 text-rose-700"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    backendOnline === true
                      ? "bg-emerald-500"
                      : backendOnline === false
                        ? "bg-rose-500"
                        : "bg-slate-400"
                  }`}
                />
                {backendOnline === true
                  ? "API Online (:8001)"
                  : backendOnline === false
                    ? "API Offline"
                    : "Đang kiểm tra..."}
              </span>

              <button
                onClick={() => void handleResetDemo()}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`} />
                Reset Dữ liệu Demo
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            {WORKFLOW_STEPS.map((ws, idx) => {
              const isCurrent = ws.ownedTabs.includes(activeTab);
              return (
                <div key={ws.step} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab(ws.targetTab)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      isCurrent
                        ? "bg-[#0F4C81] text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-sky-50 hover:text-[#0F4C81]"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                        isCurrent ? "bg-white text-[#0F4C81]" : "bg-slate-300 text-slate-700"
                      }`}
                    >
                      {ws.step}
                    </span>
                    {ws.label}
                  </button>
                  {idx < WORKFLOW_STEPS.length - 1 && <span className="text-xs text-slate-300">→</span>}
                </div>
              );
            })}
          </div>
        </header>

        {toast && (
          <div className="no-print mx-6 mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            {toast}
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-6">
          {activeTab === "dashboard" && <DashboardPage refreshTick={refreshTick} />}
          {activeTab === "warehouse3d" && (
            <Warehouse3DPage
              refreshTick={refreshTick}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
            />
          )}
          {activeTab === "capacity" && (
            <WarehouseConfigPage
              refreshTick={refreshTick}
              onConfigSaved={() => setRefreshTick((t) => t + 1)}
            />
          )}
          {activeTab === "products" && <ProductsPage refreshTick={refreshTick} />}
          {activeTab === "inbound" && (
            <InboundPage
              refreshTick={refreshTick}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onGoToWarehouse3D={() => setActiveTab("warehouse3d")}
              onGoToDocuments={() => setActiveTab("documents")}
            />
          )}
          {activeTab === "audit" && (
            <AuditPage
              refreshTick={refreshTick}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onGoToDocuments={() => setActiveTab("documents")}
            />
          )}
          {activeTab === "outbound" && (
            <OutboundPage
              refreshTick={refreshTick}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onGoToContainerPack={(outboundId) => {
                setSelectedOutboundForCont(outboundId);
                setActiveTab("container");
              }}
            />
          )}
          {activeTab === "container" && (
            <ContainerPage
              refreshTick={refreshTick}
              initialOutboundId={selectedOutboundForCont}
            />
          )}
          {activeTab === "eoq" && <EoqAnalyticsPage />}
          {activeTab === "documents" && <DocumentsPage refreshTick={refreshTick} />}
        </main>
      </div>
    </div>
  );
}
