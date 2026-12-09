import type { PriceView } from "@/domains/billing/lib/billing-display";
import { APPLICATION_KEY, NONE_KEY } from "@/domains/billing/lib/cost-query";
import type {
  CostDetailRow,
  CostDimension,
  CostPrice,
  CostSummary,
  CostTotals,
} from "@/domains/billing/types";

type Translate = (key: string, options?: Record<string, unknown>) => string;

// A consumer key names its kind before the ':'.
const consumerKinds = { user: "user", app: "application" } as const;

/**
 * Who a consumer key ("user:<id>" or "app:<id>") reads as. The server labels
 * users and applications that exist; deleted ones are named here.
 */
export const costKeyLabel = (
  t: Translate,
  dim: CostDimension,
  key: string,
  label?: string,
): string => {
  if (key === NONE_KEY) return t("billing_cost.keys.none");
  if (key === APPLICATION_KEY) {
    return t("model_usage.scope.applicationsNoDepartment");
  }
  if (label) return label;
  if (dim !== "consumer" && dim !== "breakdown") {
    return t("billing_cost.keys.deleted", { key: key.slice(0, 8) });
  }
  const at = key.indexOf(":");
  const kind = key.slice(0, at);
  const name = key.slice(at + 1);
  return t(
    kind in consumerKinds
      ? `billing_cost.keys.deletedKind.${consumerKinds[kind as keyof typeof consumerKinds]}`
      : "billing_cost.keys.deleted",
    { key: name.slice(0, 8) },
  );
};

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

/**
 * Whether the range has no usage at all (as opposed to usage that is not
 * priced), and the ledger's last day with usage for the empty state.
 */
export const emptyRange = (summary: CostSummary | undefined) => ({
  empty: summary?.total.ledger_rows === 0,
  lastUsageDate: summary?.last_usage_date ?? null,
});

/** Whether some metered usage has no price in force. */
export const hasUnpriced = (total: CostTotals) => total.unpriced_tokens > 0;

/** Counts in full, grouped as en-US: costs are read to the token. */
export const formatCount = (n: number) => n.toLocaleString("en-US");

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
    priceVersion: row.price?.version ?? null,
    priceFrom: row.price?.effective_from ?? null,
    currency: row.price?.currency,
    inputAmount: parts ? row.input_amount : undefined,
    cacheAmount: parts ? row.cache_amount : undefined,
    outputAmount: parts ? row.output_amount : undefined,
    amount: row.amount,
    status: row.status,
    /** Requests priced without the cache price, or null when none. */
    degraded: row.degraded_rows > 0 ? formatCount(row.degraded_rows) : null,
  };
};
