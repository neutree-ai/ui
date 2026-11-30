import { addDays, isValidDate } from "@/domains/billing/lib/billing-date";
import { UNPRICED_PARAM } from "@/domains/billing/lib/billing-display";
import type { CostDetailPage, CostDimension } from "@/domains/billing/types";

export const COST_URL = "/billing/cost";
export const COST_DETAIL_URL = "/billing/cost/detail";
export const COST_EXPORT_URL = "/billing/cost/export";

/** Rows per detail page. */
export const COST_DETAIL_PAGE_SIZE = 100;

/** The range the page opens on, like the usage center. */
const DEFAULT_RANGE_DAYS = 30;

/** In display order. */
export const COST_DIMENSIONS: readonly CostDimension[] = [
  "model",
  "endpoint",
  "user",
  "application",
  "team",
  "department",
  "date",
];

const isDimension = (value: string | null): value is CostDimension =>
  !!value && (COST_DIMENSIONS as readonly string[]).includes(value);

// Keys grouped by who used them; the others are filters of their own.
const SUBJECT_DIMENSIONS: readonly CostDimension[] = [
  "user",
  "application",
  "team",
  "department",
];

/** Keys of the usage with no member, application, Team or department. */
export const NONE_KEY = "_none";
/** The department key of application usage. */
export const APPLICATION_KEY = "_app";

/** What the caller reads usage by, which decides the dimensions shown. */
type CostReadScope = {
  /** workspace:usage-read anywhere or org_unit:usage-read. */
  groups: boolean;
  /** Some Team's usage. */
  teams: boolean;
};

/**
 * The dimensions a caller sees. Reading only one's own API keys, a split by
 * member, application, Team or department says nothing, as in the usage
 * center, so only model, endpoint and date are offered.
 */
export const visibleDimensions = (scope: CostReadScope): CostDimension[] =>
  COST_DIMENSIONS.filter((dim) => {
    if (dim === "department") return scope.groups;
    if (SUBJECT_DIMENSIONS.includes(dim)) return scope.groups || scope.teams;
    return true;
  });

export type CostRange = { start: string; end: string };

/** The last `days` days up to the server's today, inclusive. */
export const trailingCostRange = (
  today: string,
  days = DEFAULT_RANGE_DAYS,
): CostRange => ({ start: addDays(today, -(days - 1)), end: today });

/** One key the usage is narrowed to. */
export type CostKey = { dim: CostDimension; key: string };

export type CostDrill = CostKey & { label: string };

/** The page state kept in the URL. */
export type CostView = {
  /** Null: the default range. */
  range: CostRange | null;
  dimension: CostDimension;
  drill: CostDrill | null;
};

/** The split shown first inside a key: by model, or by endpoint inside a model. */
const defaultSubDimension = (dim: CostDimension): CostDimension =>
  dim === "model" ? "endpoint" : "model";

const PARAM = {
  from: "from",
  to: "to",
  dimension: "dim",
  withinDim: "within_dim",
  withinKey: "within_key",
  withinLabel: "within_label",
} as const;

/** The view in `params`; anything missing or not visible falls back to a default. */
export const readCostView = (
  params: URLSearchParams,
  visible: readonly CostDimension[],
): CostView => {
  const from = params.get(PARAM.from) ?? "";
  const to = params.get(PARAM.to) ?? "";
  const range =
    isValidDate(from) && isValidDate(to) && from <= to
      ? { start: from, end: to }
      : null;

  const withinDim = params.get(PARAM.withinDim);
  const withinKey = params.get(PARAM.withinKey);
  const drill =
    isDimension(withinDim) && visible.includes(withinDim) && withinKey !== null
      ? {
          dim: withinDim,
          key: withinKey,
          label: params.get(PARAM.withinLabel) ?? withinKey,
        }
      : null;

  const picked = params.get(PARAM.dimension);
  const fallback = drill ? defaultSubDimension(drill.dim) : "model";
  const dimension =
    isDimension(picked) && visible.includes(picked) && picked !== drill?.dim
      ? picked
      : fallback;
  return { range, dimension, drill };
};

/** `params` with `change` applied; other parameters are kept. */
export const writeCostView = (
  params: URLSearchParams,
  change: Partial<CostView>,
): URLSearchParams => {
  const next = new URLSearchParams(params);
  if ("range" in change) {
    if (change.range) {
      next.set(PARAM.from, change.range.start);
      next.set(PARAM.to, change.range.end);
    } else {
      next.delete(PARAM.from);
      next.delete(PARAM.to);
    }
  }
  if (change.dimension) next.set(PARAM.dimension, change.dimension);
  if ("drill" in change) {
    if (change.drill) {
      next.set(PARAM.withinDim, change.drill.dim);
      next.set(PARAM.withinKey, change.drill.key);
      next.set(PARAM.withinLabel, change.drill.label);
    } else {
      next.delete(PARAM.withinDim);
      next.delete(PARAM.withinKey);
      next.delete(PARAM.withinLabel);
    }
  }
  return next;
};

/** Into one key of the shown dimension, split by the default sub-dimension. */
export const drillInto = (
  view: CostView,
  key: string,
  label: string,
): Partial<CostView> => ({
  drill: { dim: view.dimension, key, label },
  dimension: defaultSubDimension(view.dimension),
});

/** Back to the split the drill-down started from. */
export const drillOut = (view: CostView): Partial<CostView> =>
  view.drill ? { drill: null, dimension: view.drill.dim } : {};

/** Query parameters of the cost routes. */
export type CostQuery = {
  workspace?: string;
  from: string;
  to: string;
  dimension?: CostDimension;
  within_dim?: CostDimension;
  within_key?: string;
  endpoint_type?: string;
  endpoint_name?: string;
  model?: string;
};

/** An endpoint key is `type/name`; the type has no slash. */
export const splitEndpointKey = (key: string) => {
  const at = key.indexOf("/");
  return at < 0
    ? { type: "", name: key }
    : { type: key.slice(0, at), name: key.slice(at + 1) };
};

// A key that a plain filter parameter can express, besides within_dim.
const asFilter = (
  { dim, key }: CostKey,
  query: CostQuery,
): CostQuery | null => {
  switch (dim) {
    case "model":
      // An empty model name reads as "no filter".
      return key ? { ...query, model: key } : null;
    case "endpoint": {
      const { type, name } = splitEndpointKey(key);
      return type && name
        ? { ...query, endpoint_type: type, endpoint_name: name }
        : null;
    }
    case "date":
      return key >= query.from && key <= query.to
        ? { ...query, from: key, to: key }
        : null;
    default:
      return null;
  }
};

/**
 * The query for the usage in `range` with every key in `keys`, split by
 * `dimension`, or null when the routes cannot express it. One key goes in
 * within_dim; another needs a filter of its own (model, endpoint or date),
 * so two subject keys (such as a Team and a member) do not combine.
 */
export const costQuery = (
  base: { workspace?: string; from: string; to: string },
  dimension: CostDimension | undefined,
  keys: readonly CostKey[],
): CostQuery | null => {
  if (keys.length > 2) return null;
  let query: CostQuery = { ...base };
  if (dimension) query.dimension = dimension;
  if (!keys.length) return query;

  // within_dim takes the key no filter can express, else the first.
  const within = keys.find((k) => !asFilter(k, query)) ?? keys[0];
  query = { ...query, within_dim: within.dim, within_key: within.key };
  for (const k of keys) {
    if (k === within) continue;
    const filtered = asFilter(k, query);
    if (!filtered) return null;
    query = filtered;
  }
  // The routes refuse a split by the dimension the usage is narrowed to.
  if (query.dimension === query.within_dim) delete query.dimension;
  return query;
};

/** URL search string of a query; `page` adds the detail paging. */
export const costSearch = (
  query: CostQuery,
  page?: { limit: number; cursor?: string },
): string => {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value === undefined) continue;
    // within_key may be empty: a key such as an empty model name.
    if (value === "" && name !== "within_key") continue;
    search.set(name, value);
  }
  if (page) {
    search.set("limit", String(page.limit));
    if (page.cursor) search.set("cursor", page.cursor);
  }
  return search.toString();
};

/** The model prices page, on the metered targets without a price. */
export const unpricedPricesPath = (workspace: string) =>
  `/${encodeURIComponent(workspace)}/billing/prices?${UNPRICED_PARAM}=1`;

/** The cursor of the page after `page`; none on the last page. */
export const nextCursor = (page: CostDetailPage): string | undefined =>
  page.next_cursor || undefined;
