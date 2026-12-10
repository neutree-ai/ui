export type BillingEndpointType = "endpoint" | "external-endpoint";

export type PriceMode = "unified" | "split";

export type BillingTargetStatus = "not_metered" | "unpriced" | "priced";

/** What is priced: one model behind one endpoint in a workspace. */
export interface BillingTargetKey {
  workspace: string;
  endpoint_type: BillingEndpointType;
  endpoint_name: string;
  model: string;
}

/** A row of api.list_billing_targets; price_* is the version in force today. */
export interface BillingTarget extends BillingTargetKey {
  in_ledger: boolean;
  endpoint_exists: boolean;
  enabled: boolean;
  updated_at: string | null;
  updated_by: string | null;
  status: BillingTargetStatus;
  price_version: number | null;
  currency: string | null;
  mode: PriceMode | null;
  unified: number | null;
  input: number | null;
  output: number | null;
  cache_read: number | null;
  effective_from: string | null;
  /** Whether the target has any version, enabled or disabled. */
  has_versions: boolean;
  /** The target's first day in the usage ledger; null without usage. */
  first_usage_date: string | null;
}

/** A row of api.list_price_versions; a disabled version carries no price. */
export interface PriceVersion extends BillingTargetKey {
  version: number;
  currency: string | null;
  mode: PriceMode | null;
  unified: number | null;
  input: number | null;
  output: number | null;
  cache_read: number | null;
  effective_from: string;
  enabled: boolean;
  created_at: string;
  created_by: string | null;
  current: boolean;
}
