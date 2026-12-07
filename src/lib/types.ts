export type UserRole = "admin" | "staff";
export type EntityStatus = "active" | "inactive";
export type ClaimType = "Pertukaran" | "Dummy" | "BER";
export type ClaimStatus = "active" | "cancelled";

export const CLAIM_TYPES: ClaimType[] = ["Pertukaran", "Dummy", "BER"];

export interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  description: string | null;
  status: EntityStatus;
  created_at: string;
}

export interface EquipmentModel {
  id: number;
  model_name: string;
  category_id: number;
  category_name?: string;
  is_ber_model: boolean;
  status: EntityStatus;
  created_at: string;
}

export interface ComponentRecord {
  id: number;
  code: string;
  name: string;
  category_id: number;
  category_name?: string;
  default_unit_price: number;
  status: EntityStatus;
  created_at: string;
  updated_at: string;
}

export interface YearlyAllocationRecord {
  id: number;
  component_id: number;
  component_code?: string;
  component_name?: string;
  category_id?: number;
  category_name?: string;
  default_unit_price?: number;
  component_status?: EntityStatus;
  year: number;
  yearly_quantity: number;
  source_balance: number;
  notes: string | null;
  yearly_claimable: number;
  pertukaran_claimed: number;
  dummy_claimed: number;
  ber_claimed: number;
  total_claimed: number;
  remaining_claimable: number;
  utilization_pct: number | null;
  created_at: string;
  updated_at: string;
}

export interface ClaimRecord {
  id: number;
  reference: string;
  claim_date: string;
  claim_year: number;
  status: ClaimStatus;
  notes: string | null;
  created_by: number;
  created_by_name: string;
  cancelled_by: number | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  items: ClaimItemRecord[];
}

export interface ClaimItemRecord {
  id: number;
  claim_id: number;
  component_id: number;
  component_code: string;
  component_name: string;
  category_id: number;
  category_name: string;
  claim_type: ClaimType;
  quantity: number;
  unit_price_snapshot: number;
  total_amount: number;
}

export interface ClaimHistoryRow {
  item_id: number;
  claim_id: number;
  reference: string;
  claim_date: string;
  claim_year: number;
  status: ClaimStatus;
  category_id: number;
  category_name: string;
  component_id: number;
  component_code: string;
  component_name: string;
  claim_type: ClaimType;
  quantity: number;
  unit_price_snapshot: number;
  total_amount: number;
  created_by: number;
  created_by_name: string;
  notes: string | null;
  cancellation_reason: string | null;
  created_at: string;
}

export interface MonthlyComponentSummary {
  component_id: number;
  component_code: string;
  component_name: string;
  category_name: string;
  pertukaran_qty: number;
  dummy_qty: number;
  ber_qty: number;
  total_qty: number;
  total_amount: number;
}

export interface ImportBatchRecord {
  id: number;
  file_name: string;
  import_type: "yearly_allocation" | "historical_claims";
  total_rows: number;
  valid_rows: number;
  skipped_rows: number;
  status: "completed" | "partial" | "failed";
  summary_json: string | null;
  uploaded_by: number;
  uploaded_by_name: string;
  created_at: string;
}

export interface AuditLogRecord {
  id: number;
  user_id: number | null;
  user_name: string;
  action: string;
  record_type: string;
  record_id: string;
  details_json: string | null;
  created_at: string;
}

export interface SystemSettingsMap {
  staff_claim_visibility: "all" | "own";
  allow_staff_cancel_own: "true" | "false";
  claim_reference_prefix: string;
  currency_code: string;
  low_balance_threshold_pct: string;
}
