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

/** The cost dimensions, as GET /api/v1/billing/cost names them. */
export type CostDimension =
  | "model"
  | "endpoint"
  | "user"
  | "application"
  | "team"
  | "department"
  | "date"
  /** Who made the usage: "user:<id>" or "app:<id>". */
  | "consumer"
  /** The next level below the queried scope. */
  | "breakdown";

/** Priced usage added up; amounts are decimal strings per currency, never converted. */
export interface CostTotals {
  amounts: Record<string, string>;
  tokens: number;
  priced_tokens: number;
  unpriced_tokens: number;
  not_metered_tokens: number;
  degraded_rows: number;
  ledger_rows: number;
}

interface CostScope {
  workspace: string;
  from: string;
  to: string;
  dimension: string;
  within_dim: string;
  within_key: string;
}

/** One key of the summary dimension; `label` is absent for `_none`, `_app` and deleted keys. */
export interface CostSummaryRow extends CostTotals {
  key: string;
  label?: string;
}

/** One key's cost in a currency; `days` holds the days with a cost only. */
export interface CostTrendSeries {
  key: string;
  label?: string;
  amount: string;
  days: Record<string, string>;
  /** How many keys the `_other` series stands for. */
  other_keys?: number;
}

/** The daily cost in one currency: the top keys, then the rest folded. */
export interface CostTrend {
  currency: string;
  series: CostTrendSeries[];
}

/** GET /api/v1/billing/cost. `last_usage_date` is set only when the range has no usage. */
export interface CostSummary extends CostScope {
  total: CostTotals;
  last_usage_date: string | null;
  rows: CostSummaryRow[];
  /** Present when the query asked for `top`. */
  trend?: CostTrend[];
}

/** The price version a detail row was priced with; prices per 1M tokens. */
export interface CostPrice {
  version: number;
  mode: PriceMode;
  currency: string;
  unified?: string;
  input?: string;
  output?: string;
  cache_read?: string;
  effective_from: string;
}

/** One day of one target (and one dimension key, if asked). Amount parts are set for split prices. */
export interface CostDetailRow {
  date: string;
  workspace: string;
  endpoint_type: BillingEndpointType;
  endpoint_name: string;
  model: string;
  dim_key: string;
  dim_label?: string;
  status: BillingTargetStatus;
  ledger_rows: number;
  degraded_rows: number;
  total_tokens: number;
  input_tokens: number;
  cache_tokens: number;
  output_tokens: number;
  price?: CostPrice;
  input_amount?: string;
  cache_amount?: string;
  output_amount?: string;
  amount?: string;
}

/** One page of GET /api/v1/billing/cost/detail; only the first page has `total`. */
export interface CostDetailPage extends CostScope {
  total?: CostTotals;
  last_usage_date: string | null;
  rows: CostDetailRow[];
  next_cursor?: string;
}
