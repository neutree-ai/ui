import { addDays } from "@/domains/billing/lib/billing-date";
import { writePriceListFilters } from "@/domains/billing/lib/billing-display";
import type { CostDetailPage, CostDimension } from "@/domains/billing/types";

export const COST_URL = "/billing/cost";
export const COST_DETAIL_URL = "/billing/cost/detail";
export const COST_EXPORT_URL = "/billing/cost/export";

/** Rows per detail page. */
export const COST_DETAIL_PAGE_SIZE = 100;

/** Keys of the usage with no member, application, Team or department. */
export const NONE_KEY = "_none";
/** The key of application usage where usage is split by department. */
export const APPLICATION_KEY = "_app";
/** The trend series of the keys outside the top ones. */
export const OTHER_KEY = "_other";

export type CostRange = { start: string; end: string };

/** The last `days` days up to the server's today, inclusive. */
export const trailingCostRange = (today: string, days = 30): CostRange => ({
  start: addDays(today, -(days - 1)),
  end: today,
});

/** Query parameters of the cost routes. */
export type CostQuery = {
  workspace?: string;
  from: string;
  to: string;
  dimension?: CostDimension;
  within_dim?: CostDimension;
  within_key?: string;
  model?: string;
  /** The scope, as the usage RPCs take it: OrgUnit and Team by name. */
  team?: string;
  org_unit?: string;
  /** Only the usage recorded under `org_unit` itself. */
  direct?: true;
  user_id?: string;
  service_account_id?: string;
  /** Summary only: a daily trend of this many keys per currency. */
  top?: number;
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
    search.set(name, String(value));
  }
  if (page) {
    search.set("limit", String(page.limit));
    if (page.cursor) search.set("cursor", page.cursor);
  }
  return search.toString();
};

/** The model prices page, on the metered targets without a price. */
export const unpricedPricesPath = (workspace: string) =>
  `/${encodeURIComponent(workspace)}/billing/prices?${writePriceListFilters(
    new URLSearchParams(),
    { status: "unpriced" },
  )}`;

/** The cursor of the page after `page`; none on the last page. */
export const nextCursor = (page: CostDetailPage): string | undefined =>
  page.next_cursor || undefined;
