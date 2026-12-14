import { useDataProvider } from "@refinedev/core";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  COST_DETAIL_PAGE_SIZE,
  COST_DETAIL_URL,
  COST_URL,
  type CostQuery,
  costSearch,
  nextCursor,
} from "@/domains/billing/lib/cost-query";
import type {
  CostDetailPage,
  CostDetailRow,
  CostSummary,
  CostTotals,
} from "@/domains/billing/types";

// The data provider's GET: the session token, and errors with their code.
const useCostGet = () => {
  const dataProvider = useDataProvider();
  return async <T>(url: string) => {
    // biome-ignore lint/style/noNonNullAssertion: the data provider defines custom
    const { data } = await dataProvider().custom!({ url, method: "get" });
    return data as unknown as T;
  };
};

const costKey = (kind: string, query: CostQuery | null) => [
  "billing-cost",
  kind,
  query,
];

/** The totals and one row per key of the query's dimension. */
export const useCostSummary = (query: CostQuery | null) => {
  const get = useCostGet();
  return useQuery({
    queryKey: costKey("summary", query),
    queryFn: () =>
      get<CostSummary>(`${COST_URL}?${costSearch(query as CostQuery)}`),
    enabled: !!query,
    retry: false,
  });
};

/** The detail of a query, a page at a time; rows of later pages append. */
export const useCostDetail = (query: CostQuery | null) => {
  const get = useCostGet();
  const result = useInfiniteQuery({
    queryKey: costKey("detail", query),
    queryFn: ({ pageParam }) =>
      get<CostDetailPage>(
        `${COST_DETAIL_URL}?${costSearch(query as CostQuery, {
          limit: COST_DETAIL_PAGE_SIZE,
          cursor: pageParam as string | undefined,
        })}`,
      ),
    getNextPageParam: nextCursor,
    enabled: !!query,
    retry: false,
  });
  const pages = result.data?.pages ?? [];
  const rows: CostDetailRow[] = pages.flatMap((page) => page.rows);
  // Only the first page carries the total.
  const total: CostTotals | undefined = pages[0]?.total;
  return { ...result, rows, total };
};
