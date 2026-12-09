export interface WarehouseConfig {
  id: number;
  name: string;
  length_m: number;
  width_m: number;
  usable_height_m: number;
  deducted_area_m2: number;
  rack_type: string;
  aisle_width_m: number;
  rack_depth_m: number;
  pallet_length_m: number;
  pallet_width_m: number;
  pallet_height_m: number;
  safety_clearance_m: number;
  max_pallet_weight_kg: number;
  max_level_weight_kg: number;
  calc_aisles: number;
  calc_bays_per_aisle: number;
  calc_levels: number;
  calc_total_pallets: number;
  calc_total_weight_kg: number;
  updated_at: string;
}

export interface CapacityCalcResponse {
  calc_aisles: number;
  calc_bays_per_aisle: number;
  calc_levels: number;
  calc_total_pallets: number;
  calc_total_weight_kg: number;
  calc_total_weight_tons: number;
  effective_area_m2: number;
  volume_m3: number;
}

export interface ZoneInfo {
  id: number;
  code: string;
  name: string;
  zone_type: string;
  temp_min_c: number | null;
  temp_max_c: number | null;
  color_hex: string;
  description: string;
}

export interface LocationLotInfo {
  id: number;
  lot_code: string;
  pallet_code: string;
  rfid_epc: string | null;
  product_id: number;
  sku: string;
  product_name: string;
  abc_class: string;
  qty_units: number;
  units_per_pallet: number;
  weight_kg: number;
  mfg_date: string;
  exp_date: string;
  days_to_expiry: number;
}

export interface WarehouseLocation {
  id: number;
  zone_code: string;
  zone_name: string;
  aisle: string;
  bay: string;
  level: string;
  bin: string;
  short_code: string;
  location_code: string;
  max_capacity_units: number;
  max_weight_kg: number;
  current_qty: number;
  current_weight_kg: number;
  is_locked: boolean;
  lock_reason: string | null;
  status: string;
  abc_zone: string;
  pos_x: number;
  pos_y: number;
  pos_z: number;
  lot: LocationLotInfo | null;
}

export interface WarehouseMapResponse {
  zones: ZoneInfo[];
  locations: WarehouseLocation[];
  summary: {
    total_locations: number;
    total_pallets: number;
    total_weight_kg: number;
    total_weight_tons: number;
    status_counts: Record<string, number>;
    by_zone: Array<{
      zone_code: string;
      zone_name: string;
      pallets: number;
      weight_kg: number;
      total_slots: number;
    }>;
    by_aisle: Array<{
      aisle: string;
      pallets: number;
      weight_kg: number;
      slots: number;
    }>;
    by_level: Array<{
      level: string;
      pallets: number;
      weight_kg: number;
    }>;
  };
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit: string;
  units_per_pallet: number;
  unit_weight_kg: number;
  pallet_gross_weight_kg: number;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  ean13: string;
  ean14: string;
  storage_zone_type: string;
  temp_requirement: string;
  shelf_life_days: number;
  abc_class: string;
  unit_cost_vnd: number;
  annual_demand: number;
  handling_symbols: string[];
  stackable: boolean;
  rop_units: number;
  safety_stock_units: number;
  current_stock_units?: number;
  current_weight_kg?: number;
  current_pallets?: number;
}

export interface AbcParetoRow {
  sku: string;
  name: string;
  annual_demand: number;
  unit_cost_vnd: number;
  annual_value: number;
  value_share_pct: number;
  cumulative_share_pct: number;
  abc_class: "A" | "B" | "C";
}

export interface KpiDashboardResponse {
  total_pallets: number;
  design_capacity_pallets: number;
  total_weight_kg: number;
  total_weight_tons: number;
  occupancy_pct: number;
  total_inventory_value_vnd: number;
  total_shipped_value_vnd: number;
  inventory_turnover_it: number;
  status_counts: Record<string, number>;
  zones_breakdown: {
    CL: { pallets: number; weight_kg: number; temp_range: string };
    ST: { pallets: number; weight_kg: number; temp_range: string };
  };
  abc_pareto: AbcParetoRow[];
  near_expiry_alerts: Array<{
    lot_code: string;
    sku: string;
    product_name: string;
    location_code: string;
    exp_date: string;
    days_left: number;
    qty_units: number;
  }>;
  low_stock_alerts: Array<{
    sku: string;
    name: string;
    current_units: number;
    rop_units: number;
    safety_stock_units: number;
  }>;
}

export interface InboundOrder {
  id: number;
  doc_number: string;
  source_type: string;
  source_name: string;
  deliverer_name: string;
  vehicle_no: string;
  container_no: string;
  seal_no: string;
  seal_intact: boolean;
  arrival_temp_c: number | null;
  status: string;
  discrepancy_note: string;
  has_discrepancy: boolean;
  evidence_image_path: string | null;
  total_amount_vnd: number;
  total_amount_words: string;
  created_at: string;
  completed_at: string | null;
  items: Array<{
    id: number;
    product_id: number;
    sku: string;
    product_name: string;
    unit: string;
    storage_zone_type: string;
    lot_code: string;
    mfg_date: string;
    exp_date: string;
    doc_qty: number;
    actual_qty: number;
    variance_qty: number;
    unit_price_vnd: number;
    line_total_vnd: number;
    target_location_id: number | null;
  }>;
}

export interface OutboundOrder {
  id: number;
  doc_number: string;
  customer_name: string;
  customer_address: string;
  reason: string;
  strategy: string;
  valuation_method: string;
  status: string;
  total_amount_vnd: number;
  total_amount_words: string;
  created_at: string;
  shipped_at: string | null;
  items: Array<{
    id: number;
    product_id: number;
    sku: string;
    product_name: string;
    unit: string;
    lot_id: number | null;
    lot_code: string;
    pallet_code: string;
    location_code: string;
    exp_date: string | null;
    requested_qty: number;
    actual_qty: number;
    unit_price_vnd: number;
    line_total_vnd: number;
    fefo_verified: boolean;
  }>;
}

export interface AuditSession {
  id: number;
  audit_code: string;
  scope_type: string;
  scope_value: string;
  status: string;
  ira_percent: number;
  total_variance_value_vnd: number;
  created_by: string;
  created_at: string;
  approved_at: string | null;
  items: Array<{
    id: number;
    location_id: number;
    location_code: string;
    lot_id: number | null;
    lot_code: string;
    pallet_code: string;
    product_id: number | null;
    sku: string;
    product_name: string;
    unit_cost_vnd: number;
    book_qty: number;
    actual_qty: number;
    variance_qty: number;
    variance_type: string;
    variance_value_vnd: number;
    evidence_image_path: string | null;
    note: string;
  }>;
}

export interface ContainerPlacement {
  step: number;
  sku: string;
  name: string;
  lot_code: string;
  pallet_code: string;
  x_cm: number;
  y_cm: number;
  z_cm: number;
  dx_cm: number;
  dy_cm: number;
  dz_cm: number;
  weight_kg: number;
  rotated: boolean;
  stackable: boolean;
  color: string;
}

export interface ContainerPlan {
  id: number;
  plan_code: string;
  outbound_order_id: number | null;
  container_type: string;
  container_name?: string;
  inner_l_cm: number;
  inner_w_cm: number;
  inner_h_cm: number;
  max_payload_kg: number;
  total_cargo_weight_kg: number;
  volume_utilization_pct: number;
  weight_utilization_pct: number;
  cog_x_cm: number;
  cog_y_cm: number;
  cog_z_cm: number;
  cog_x_offset_pct?: number;
  cog_y_offset_pct?: number;
  is_balanced: boolean;
  placed_count?: number;
  unplaced_count?: number;
  placements: ContainerPlacement[];
  unplaced: Array<Record<string, unknown>>;
  created_at: string;
}

export interface StockCardResponse {
  product_id: number;
  sku: string;
  product_name: string;
  unit: string;
  rows: Array<{
    id: number;
    tx_date: string;
    doc_number: string;
    tx_type: string;
    description: string;
    qty_in: number;
    qty_out: number;
    balance_after: number;
    unit_cost_vnd: number;
  }>;
}

export interface EoqResult {
  model: string;
  optimal_order_qty: number;
  ordering_cost?: number;
  holding_cost?: number;
  total_inventory_cost?: number;
  purchase_cost?: number;
  total_cost_with_purchase?: number;
  orders_per_year?: number;
  cycle_days?: number;
  daily_demand?: number;
  reorder_point?: number;
  max_inventory?: number;
  optimal_unit_price?: number;
  min_total_cost?: number;
  evaluations?: Array<{
    min_qty: number;
    max_qty: number | null;
    unit_price: number;
    holding_cost_per_unit: number;
    raw_eoq: number;
    evaluated_qty: number;
    is_raw_eoq_feasible: boolean;
    total_cost: number;
  }>;
}
