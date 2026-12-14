import type {
  BillingTarget,
  CostDetailRow,
  CostSummary,
  CostSummaryRow,
  CostTotals,
  PriceVersion,
} from "@/domains/billing/types";

export const makeTarget = (
  overrides: Partial<BillingTarget> = {},
): BillingTarget => ({
  workspace: "default",
  endpoint_type: "endpoint",
  endpoint_name: "qwen-ep",
  model: "qwen3",
  in_ledger: true,
  endpoint_exists: true,
  enabled: true,
  status: "unpriced",
  price_version: null,
  currency: null,
  mode: null,
  unified: null,
  input: null,
  output: null,
  cache_read: null,
  effective_from: null,
  has_versions: false,
  first_usage_date: null,
  ...overrides,
});

/** A metered target with a unified 2 CNY price in force. */
export const makePricedTarget = (overrides: Partial<BillingTarget> = {}) =>
  makeTarget({
    status: "priced",
    price_version: 1,
    currency: "CNY",
    mode: "unified",
    unified: 2,
    effective_from: "2026-11-01",
    has_versions: true,
    first_usage_date: "2026-10-20",
    ...overrides,
  });

export const makeVersion = (
  overrides: Partial<PriceVersion> = {},
): PriceVersion => ({
  workspace: "default",
  endpoint_type: "endpoint",
  endpoint_name: "qwen-ep",
  model: "qwen3",
  version: 1,
  currency: "CNY",
  mode: "unified",
  unified: 2,
  input: null,
  output: null,
  cache_read: null,
  effective_from: "2026-11-01",
  enabled: true,
  created_at: "2026-11-01T08:00:00Z",
  created_by: null,
  current: true,
  ...overrides,
});

export const makeCostTotals = (
  overrides: Partial<CostTotals> = {},
): CostTotals => ({
  amounts: {},
  tokens: 0,
  priced_tokens: 0,
  unpriced_tokens: 0,
  not_metered_tokens: 0,
  degraded_rows: 0,
  ledger_rows: 0,
  ...overrides,
});

export const makeCostRow = (
  key: string,
  overrides: Partial<CostSummaryRow> = {},
): CostSummaryRow => ({ key, ...makeCostTotals(), ...overrides });

export const makeCostSummary = (
  overrides: Partial<CostSummary> = {},
): CostSummary => ({
  workspace: "default",
  from: "2026-11-01",
  to: "2026-11-30",
  dimension: "model",
  within_dim: "",
  within_key: "",
  total: makeCostTotals(),
  last_usage_date: null,
  rows: [],
  ...overrides,
});

/** A day of qwen3 on qwen-ep at a unified 2 CNY per 1M tokens. */
export const makeCostDetailRow = (
  overrides: Partial<CostDetailRow> = {},
): CostDetailRow => ({
  date: "2026-11-20",
  workspace: "default",
  endpoint_type: "endpoint",
  endpoint_name: "qwen-ep",
  model: "qwen3",
  dim_key: "",
  status: "priced",
  ledger_rows: 1,
  degraded_rows: 0,
  total_tokens: 1_000_000,
  input_tokens: 600_000,
  cache_tokens: 0,
  output_tokens: 400_000,
  price: {
    version: 1,
    mode: "unified",
    currency: "CNY",
    unified: "2",
    effective_from: "2026-11-01",
  },
  amount: "2.00000000",
  ...overrides,
});
