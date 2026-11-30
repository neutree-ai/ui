import type { PriceView } from "@/domains/billing/lib/billing-display";
import {
  APPLICATION_KEY,
  NONE_KEY,
  splitEndpointKey,
} from "@/domains/billing/lib/cost-query";
import type {
  CostDetailRow,
  CostDimension,
  CostPrice,
  CostSummary,
  CostSummaryRow,
  CostTotals,
} from "@/domains/billing/types";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * How a dimension key reads. The server labels members, applications, Teams
 * and departments that exist; the groups without one, and deleted ones, are
 * named here.
 */
export const costKeyLabel = (
  t: Translate,
  dim: CostDimension,
  key: string,
  label?: string,
): string => {
  switch (dim) {
    case "endpoint":
      return splitEndpointKey(key).name;
    case "model":
      return key || t("billing_cost.keys.noModel");
    case "date":
      return key;
    default:
      if (key === NONE_KEY) return t(`billing_cost.keys.none.${dim}`);
      if (key === APPLICATION_KEY) return t("billing_cost.keys.applications");
      return label || t("billing_cost.keys.deleted", { key });
  }
};

/** An endpoint key's kind, for the external-endpoint badge. */
const endpointKeyKind = (key: string): "internal" | "external" =>
  splitEndpointKey(key).type === "external-endpoint" ? "external" : "internal";

/** Days in order; the other dimensions keep the server's order, most tokens first. */
export const sortCostRows = (
  dim: CostDimension,
  rows: readonly CostSummaryRow[],
): CostSummaryRow[] =>
  dim === "date"
    ? [...rows].sort((a, b) => a.key.localeCompare(b.key))
    : [...rows];

/** Team keys overlap: their shares would not add up to the total. */
export const showsShare = (dim: CostDimension) => dim !== "team";

/**
 * Whether the range has no usage at all (as opposed to usage that is not
 * priced), and the ledger's last day with usage for the empty state.
 */
export const emptyRange = (summary: CostSummary) => ({
  empty: summary.total.ledger_rows === 0 || summary.rows.length === 0,
  lastUsageDate: summary.last_usage_date ?? null,
});

const costPriceView = (price: CostPrice): PriceView => ({
  mode: price.mode,
  currency: price.currency,
  unified: price.unified ?? null,
  input: price.input ?? null,
  output: price.output ?? null,
  cacheRead: price.cache_read ?? null,
});

/** Amount parts exist for split prices only; a unified price has a sum. */
const hasAmountParts = (row: CostDetailRow) =>
  row.price?.mode === "split" && row.input_amount !== undefined;

/** A stable id of a detail row within one query. */
const detailRowId = (row: CostDetailRow) =>
  [
    row.date,
    row.workspace,
    row.endpoint_type,
    row.endpoint_name,
    row.model,
    row.dim_key,
  ].join("\u0000");

/** Counts in full, grouped as en-US: costs are read to the token. */
export const formatCount = (n: number) => n.toLocaleString("en-US");

/** A positive count, or null when there is nothing to flag. */
const flagCount = (n: number) => (n > 0 ? formatCount(n) : null);

export const costTotalsView = (total: CostTotals) => ({
  amounts: total.amounts,
  pricedTokens: formatCount(total.priced_tokens),
  unpricedTokens: formatCount(total.unpriced_tokens),
  notMeteredTokens: formatCount(total.not_metered_tokens),
  degradedRows: formatCount(total.degraded_rows),
  /** Flags of the banner; null when there is none. */
  unpricedFlag: flagCount(total.unpriced_tokens),
  degradedFlag: flagCount(total.degraded_rows),
});

export const costSummaryRowView = (
  t: Translate,
  dim: CostDimension,
  row: CostSummaryRow,
) => ({
  key: row.key,
  label: costKeyLabel(t, dim, row.key, row.label),
  external: dim === "endpoint" && endpointKeyKind(row.key) === "external",
  amounts: row.amounts,
  tokens: formatCount(row.tokens),
  ledgerRows: formatCount(row.ledger_rows),
  unpricedFlag: flagCount(row.unpriced_tokens),
  degradedFlag: flagCount(row.degraded_rows),
  notMetered: row.not_metered_tokens > 0,
});

export const costDetailRowView = (
  t: Translate,
  dim: CostDimension | undefined,
  row: CostDetailRow,
) => {
  const parts = hasAmountParts(row);
  return {
    id: detailRowId(row),
    date: row.date,
    workspace: row.workspace,
    dimKey: dim ? costKeyLabel(t, dim, row.dim_key, row.dim_label) : null,
    external: row.endpoint_type === "external-endpoint",
    endpoint: row.endpoint_name,
    /** Null when the ledger recorded no model name. */
    model: row.model || null,
    tokens: formatCount(row.total_tokens),
    inputTokens: formatCount(row.input_tokens),
    cacheTokens: formatCount(row.cache_tokens),
    outputTokens: formatCount(row.output_tokens),
    price: row.price ? costPriceView(row.price) : null,
    priceSeq: row.price?.seq ?? null,
    priceFrom: row.price?.effective_from ?? null,
    currency: row.price?.currency,
    inputAmount: parts ? row.input_amount : undefined,
    cacheAmount: parts ? row.cache_amount : undefined,
    outputAmount: parts ? row.output_amount : undefined,
    amount: row.amount,
    status: row.status,
    degradedFlag: flagCount(row.degraded_rows),
  };
};
