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

const PRICE_FORMAT = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  maximumFractionDigits: 20,
});

/** Plain decimal text, never exponent notation such as 1e-7. */
export const formatPrice = (value: number | null): string | null =>
  value == null ? null : PRICE_FORMAT.format(value);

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

export type EndpointKind = "internal" | "external";

export const targetId = (key: BillingTargetKey) =>
  [key.endpoint_type, key.endpoint_name, key.model].join("\u0000");

type TargetRowView = {
  id: string;
  endpointKind: EndpointKind;
  endpoint: string;
  deleted: boolean;
  /** Null when the ledger recorded no model name. */
  model: string | null;
  metered: boolean;
  status: BillingTargetStatus;
  price: PriceView | null;
  effectiveFrom: string | null;
  version: number | null;
  pricingEnabled: boolean;
};

export const targetRowView = (target: BillingTarget): TargetRowView => ({
  id: targetId(target),
  endpointKind: endpointKind(target),
  endpoint: target.endpoint_name,
  deleted: !target.endpoint_exists,
  model: target.model || null,
  metered: target.enabled,
  status: target.status,
  price: target.status === "priced" ? priceView(target) : null,
  effectiveFrom: target.status === "priced" ? target.effective_from : null,
  version: target.price_version,
  pricingEnabled:
    target.price_version != null &&
    target.mode != null &&
    target.currency != null,
});

export type StatusFilter = "all" | BillingTargetStatus;
export type EndpointKindFilter = "all" | EndpointKind;

export const STATUS_FILTERS: readonly StatusFilter[] = [
  "all",
  "priced",
  "unpriced",
  "not_metered",
];
export const KIND_FILTERS: readonly EndpointKindFilter[] = [
  "all",
  "internal",
  "external",
];

/** The list filters, kept in the URL query. */
export type PriceListFilters = {
  query: string;
  kind: EndpointKindFilter;
  showDeleted: boolean;
  status: StatusFilter;
};

const endpointKind = (target: BillingTargetKey): EndpointKind =>
  target.endpoint_type === "external-endpoint" ? "external" : "internal";

/**
 * A deleted endpoint is hidden unless asked for, but one still billed stays
 * visible: its usage can still be counted and needs a price.
 */
const visible = (target: BillingTarget, showDeleted: boolean) =>
  showDeleted || target.endpoint_exists || target.enabled;

const matchesOtherThanStatus = (
  target: BillingTarget,
  filters: PriceListFilters,
) => {
  const q = filters.query.trim().toLowerCase();
  return (
    visible(target, filters.showDeleted) &&
    (filters.kind === "all" || endpointKind(target) === filters.kind) &&
    (!q || `${target.model} ${target.endpoint_name}`.toLowerCase().includes(q))
  );
};

/**
 * The rows the filters keep, and the row count per status under every filter
 * except the status one, so the status counts show what picking it gives.
 */
export const filterTargets = (
  targets: readonly BillingTarget[],
  filters: PriceListFilters,
): { rows: BillingTarget[]; counts: Record<StatusFilter, number> } => {
  const base = targets.filter((t) => matchesOtherThanStatus(t, filters));
  const counts: Record<StatusFilter, number> = {
    all: base.length,
    priced: 0,
    unpriced: 0,
    not_metered: 0,
  };
  for (const target of base) counts[target.status] += 1;
  const rows =
    filters.status === "all"
      ? base
      : base.filter((target) => target.status === filters.status);
  return { rows, counts };
};

/** The rows of one endpoint, in the order the server sent them. */
export type EndpointGroup = {
  id: string;
  endpointKind: EndpointKind;
  endpoint: string;
  deleted: boolean;
  targets: BillingTarget[];
  unpriced: number;
};

export const groupByEndpoint = (
  targets: readonly BillingTarget[],
): EndpointGroup[] => {
  const groups = new Map<string, EndpointGroup>();
  for (const target of targets) {
    const id = `${target.endpoint_type}\u0000${target.endpoint_name}`;
    let group = groups.get(id);
    if (!group) {
      group = {
        id,
        endpointKind: endpointKind(target),
        endpoint: target.endpoint_name,
        deleted: !target.endpoint_exists,
        targets: [],
        unpriced: 0,
      };
      groups.set(id, group);
    }
    group.targets.push(target);
    if (target.status === "unpriced") group.unpriced += 1;
  }
  return [...groups.values()];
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

const FILTER_PARAMS = {
  query: "q",
  kind: "type",
  showDeleted: "deleted",
  status: "status",
} as const;

const isOn = (value: string | null) => value === "1" || value === "true";

export const readPriceListFilters = (
  params: URLSearchParams,
): PriceListFilters => {
  const kind = params.get(FILTER_PARAMS.kind) as EndpointKindFilter | null;
  const status = params.get(FILTER_PARAMS.status) as StatusFilter | null;
  return {
    query: params.get(FILTER_PARAMS.query) ?? "",
    kind: kind && KIND_FILTERS.includes(kind) ? kind : "all",
    showDeleted: isOn(params.get(FILTER_PARAMS.showDeleted)),
    status: status && STATUS_FILTERS.includes(status) ? status : "all",
  };
};

/** The query with the changed filters; defaults are left out of the URL. */
export const writePriceListFilters = (
  previous: URLSearchParams,
  change: Partial<PriceListFilters>,
): URLSearchParams => {
  const next = new URLSearchParams(previous);
  const set = (name: string, value: string | null) => {
    if (value) next.set(name, value);
    else next.delete(name);
  };
  if (change.query !== undefined) set(FILTER_PARAMS.query, change.query);
  if (change.kind !== undefined)
    set(FILTER_PARAMS.kind, change.kind === "all" ? null : change.kind);
  if (change.showDeleted !== undefined)
    set(FILTER_PARAMS.showDeleted, change.showDeleted ? "1" : null);
  if (change.status !== undefined)
    set(FILTER_PARAMS.status, change.status === "all" ? null : change.status);
  return next;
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
