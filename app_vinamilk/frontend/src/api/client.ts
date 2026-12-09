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
  createInbound: (payload: Record<string, unknown>) =>
    apiRequest<InboundOrder>("/api/inbound", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  completeInbound: (orderId: number, payload: Record<string, unknown>) =>
    apiRequest<InboundOrder & { created_lots?: Array<Record<string, unknown>>; temp_warning?: string | null }>(
      `/api/inbound/${orderId}/complete`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  suggestPutaway: (lotId: number, strategy: string, isJit = false) =>
    apiRequest<{
      lot_id: number;
      lot_code: string;
      strategy: string;
      suggested_location: { id: number; location_code: string; zone_code: string; abc_zone: string };
    }>("/api/putaway/suggest", {
      method: "POST",
      body: JSON.stringify({ lot_id: lotId, strategy, is_jit: isJit }),
    }),
  assignPutaway: (lotId: number, locationId: number) =>
    apiRequest<{
      ok: boolean;
      lot_code: string;
      pallet_code: string;
      from_location: string;
      to_location: string;
      animation_waypoints: Array<{ stage: string; x: number; y: number; z: number; actor: string }>;
    }>("/api/putaway/assign", {
      method: "POST",
      body: JSON.stringify({ lot_id: lotId, location_id: locationId }),
    }),

  listOutbound: () => apiRequest<OutboundOrder[]>("/api/outbound"),
  createOutbound: (payload: Record<string, unknown>) =>
    apiRequest<OutboundOrder>("/api/outbound", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  allocateOutbound: (orderId: number) =>
    apiRequest<OutboundOrder & { shortages?: Array<{ sku: string; shortage_qty: number }> }>(
      `/api/outbound/${orderId}/allocate`,
      { method: "POST" }
    ),
  verifyOutboundScan: (orderId: number, code: string, outboundItemId?: number) =>
    apiRequest<{
      order_id: number;
      scanned_lot_code: string;
      compliant: boolean;
      earliest_lot: { lot_code: string; location_code: string; exp_date: string } | null;
      message: string;
    }>(`/api/outbound/${orderId}/verify-scan`, {
      method: "POST",
      body: JSON.stringify({ code, outbound_item_id: outboundItemId ?? null }),
    }),
  shipOutbound: (orderId: number) =>
    apiRequest<OutboundOrder & { animation_paths?: Array<Record<string, unknown>> }>(
      `/api/outbound/${orderId}/ship`,
      { method: "POST" }
    ),

  listAudits: () => apiRequest<AuditSession[]>("/api/audits"),
  getAudit: (auditId: number) => apiRequest<AuditSession>(`/api/audits/${auditId}`),
  createAudit: (scopeType: string, scopeValue: string) =>
    apiRequest<AuditSession>("/api/audits", {
      method: "POST",
      body: JSON.stringify({ scope_type: scopeType, scope_value: scopeValue }),
    }),
  updateAuditItems: (
    auditId: number,
    items: Array<{
      audit_item_id: number;
      actual_qty: number;
      condition: string;
      evidence_image_path?: string | null;
      note?: string;
    }>
  ) =>
    apiRequest<AuditSession & { summary?: Record<string, unknown> }>(`/api/audits/${auditId}/items`, {
      method: "PUT",
      body: JSON.stringify({ items }),
    }),
  approveAudit: (auditId: number) =>
    apiRequest<AuditSession>(`/api/audits/${auditId}/approve`, { method: "POST" }),

  listContainerPlans: () => apiRequest<ContainerPlan[]>("/api/container/plans"),
  packContainer: (payload: Record<string, unknown>) =>
    apiRequest<ContainerPlan>("/api/container/pack", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getStockCard: (productId: number) => apiRequest<StockCardResponse>(`/api/stock-cards/${productId}`),

  uploadEvidenceFile: async (fileOrBlob: Blob, filename = "evidence.png"): Promise<{ filename: string; url: string }> => {
    const fd = new FormData();
    fd.append("file", fileOrBlob, filename);
    const res = await fetch("/api/uploads/evidence", { method: "POST", body: fd });
    if (!res.ok) {
      throw new Error(`Upload lỗi (HTTP ${res.status})`);
    }
    return (await res.json()) as { filename: string; url: string };
  },

  calculateEoq: (payload: Record<string, unknown>) =>
    apiRequest<EoqResult>("/api/eoq/calculate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export function formatVnd(value: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(value)) + " đ";
}
