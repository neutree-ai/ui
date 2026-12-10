import type { BillingTarget, PriceVersion } from "@/domains/billing/types";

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
  updated_at: null,
  updated_by: null,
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
