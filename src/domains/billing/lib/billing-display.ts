import type {
  BillingTarget,
  BillingTargetKey,
  BillingTargetStatus,
  PriceMode,
  PriceVersion,
} from "@/domains/billing/types";
import type { StatusTone } from "@/foundation/role/status-tone";

type PriceFields = Pick<
  BillingTarget,
  "currency" | "mode" | "unified" | "input" | "output" | "cache_read"
>;

/** A price ready to show; values keep every digit the server sent. */
export type PriceView = {
  mode: PriceMode;
  currency: string;
  unified: string | null;
  input: string | null;
  output: string | null;
  cacheRead: string | null;
};

/** Plain decimal text, never exponent notation such as 1e-7. */
export const formatPrice = (value: number | null): string | null =>
  value == null
    ? null
    : value.toLocaleString("en-US", {
        useGrouping: false,
        maximumFractionDigits: 20,
      });

const priceView = (price: PriceFields): PriceView | null =>
  price.mode && price.currency
    ? {
        mode: price.mode,
        currency: price.currency,
        unified: formatPrice(price.unified),
        input: formatPrice(price.input),
        output: formatPrice(price.output),
        cacheRead: formatPrice(price.cache_read),
      }
    : null;

/** The i18n key and values of a price line such as "In 1 · Out 2 CNY / 1M". */
export const priceText = (
  view: PriceView,
): { key: string; values: Record<string, string> } => {
  if (view.mode === "unified") {
    return {
      key: "billing_prices.price.unified",
      values: { price: view.unified ?? "", currency: view.currency },
    };
  }
  const values = {
    input: view.input ?? "",
    output: view.output ?? "",
    currency: view.currency,
  };
  return view.cacheRead == null
    ? { key: "billing_prices.price.split", values }
    : {
        key: "billing_prices.price.splitCache",
        values: { ...values, cacheRead: view.cacheRead },
      };
};

export const targetId = (key: BillingTargetKey) =>
  [key.endpoint_type, key.endpoint_name, key.model].join("\u0000");

type TargetRowView = {
  id: string;
  endpointKind: "internal" | "external";
  endpoint: string;
  /** Null when the ledger recorded no model name. */
  model: string | null;
  metered: boolean;
  status: BillingTargetStatus;
  price: PriceView | null;
  effectiveFrom: string | null;
};

export const targetRowView = (target: BillingTarget): TargetRowView => ({
  id: targetId(target),
  endpointKind:
    target.endpoint_type === "external-endpoint" ? "external" : "internal",
  endpoint: target.endpoint_name,
  model: target.model || null,
  metered: target.enabled,
  status: target.status,
  price: target.status === "priced" ? priceView(target) : null,
  effectiveFrom: target.status === "priced" ? target.effective_from : null,
});

/**
 * Rows whose model or endpoint contains the query (case-insensitive); with
 * `unpricedOnly`, only metered rows without a price in force.
 */
export const filterTargets = (
  targets: readonly BillingTarget[],
  query: string,
  unpricedOnly: boolean,
): BillingTarget[] => {
  const q = query.trim().toLowerCase();
  return targets.filter(
    (target) =>
      (!q ||
        `${target.model} ${target.endpoint_name}`.toLowerCase().includes(q)) &&
      (!unpricedOnly || target.status === "unpriced"),
  );
};

type VersionRowView = {
  version: number;
  current: boolean;
  disabled: boolean;
  effectiveFrom: string;
  createdAt: string;
  price: PriceView | null;
};

export const versionRowView = (version: PriceVersion): VersionRowView => ({
  version: version.version,
  current: version.current,
  disabled: !version.enabled,
  effectiveFrom: version.effective_from,
  createdAt: version.created_at,
  price: version.enabled ? priceView(version) : null,
});

/** The URL flag the cost page links with to open on unpriced rows. */
export const UNPRICED_PARAM = "unpriced";

export const readUnpricedOnly = (params: URLSearchParams) => {
  const value = params.get(UNPRICED_PARAM);
  return value === "1" || value === "true";
};

export const TARGET_STATUS_TONE: Record<BillingTargetStatus, StatusTone> = {
  not_metered: "neutral",
  unpriced: "notice",
  priced: "positive",
};

/**
 * Why a new version (price or disable) cannot be added now, as an i18n key,
 * or null when it can: it needs billing:manage and metering on.
 */
export const versionBlockedReason = (
  target: BillingTarget,
  canManage: boolean,
): string | null =>
  !canManage
    ? "billing_prices.readOnly"
    : !target.enabled
      ? "billing_prices.configureDisabled"
      : null;
