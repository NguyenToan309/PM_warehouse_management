import type {
  AuditSession,
  CapacityCalcResponse,
  ContainerPlan,
  EoqResult,
  InboundOrder,
  KpiDashboardResponse,
  OutboundOrder,
  Product,
  StockCardResponse,
  WarehouseConfig,
  WarehouseMapResponse,
} from "../types/wms";

export async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") {
        message = body.detail;
      } else if (Array.isArray(body?.detail)) {
        message = body.detail.map((d: { msg?: string }) => d.msg || JSON.stringify(d)).join("; ");
      }
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const wmsApi = {
  health: () => apiRequest<{ status: string; app: string }>("/api/health"),
  resetDemo: () => apiRequest<{ ok: boolean; message: string }>("/api/demo/reset", { method: "POST" }),

  getDashboardKpi: () => apiRequest<KpiDashboardResponse>("/api/kpi/dashboard"),

  getWarehouseConfig: () => apiRequest<WarehouseConfig>("/api/warehouse/config"),
  calculateCapacity: (payload: Record<string, unknown>) =>
    apiRequest<CapacityCalcResponse>("/api/warehouse/calculate-capacity", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  applyWarehouseConfig: (payload: Record<string, unknown>) =>
    apiRequest<{ config: WarehouseConfig; calc: CapacityCalcResponse; regenerated_grid: boolean }>(
      "/api/warehouse/apply-config",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  getWarehouseMap: () => apiRequest<WarehouseMapResponse>("/api/warehouse/map"),
  toggleLocationLock: (locationId: number, isLocked: boolean, lockReason?: string) =>
    apiRequest(`/api/warehouse/locations/${locationId}/lock`, {
      method: "PATCH",
      body: JSON.stringify({ is_locked: isLocked, lock_reason: lockReason }),
    }),

  listProducts: () => apiRequest<Product[]>("/api/products"),
  createProduct: (payload: Record<string, unknown>) =>
    apiRequest<Product>("/api/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  generateCodes: (payload: Record<string, unknown>) =>
    apiRequest<{ sku: string; ean13: string; ean14: string; pallet_code: string; rfid_epc: string }>(
      "/api/coding/generate",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  lookupCode: (code: string) =>
    apiRequest<{
      matched_by: string;
      product: Product;
      lots: Array<{
        id: number;
        lot_code: string;
        pallet_code: string;
        rfid_epc: string | null;
        qty_units: number;
        weight_kg: number;
        exp_date: string;
        location_code: string | null;
        status: string;
      }>;
    }>(`/api/coding/lookup/${encodeURIComponent(code)}`),

  listInbound: () => apiRequest<InboundOrder[]>("/api/inbound"),
  listOutbound: () => apiRequest<OutboundOrder[]>("/api/outbound"),
  listAudits: () => apiRequest<AuditSession[]>("/api/audits"),
  listContainerPlans: () => apiRequest<ContainerPlan[]>("/api/container/plans"),
  getStockCard: (productId: number) => apiRequest<StockCardResponse>(`/api/stock-cards/${productId}`),

  calculateEoq: (payload: Record<string, unknown>) =>
    apiRequest<EoqResult>("/api/eoq/calculate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export function formatVnd(value: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(value)) + " đ";
}
