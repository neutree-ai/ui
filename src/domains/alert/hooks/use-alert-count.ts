import { type CrudFilter, useList } from "@refinedev/core";
import { ALERTS_QUERY_META } from "@/domains/alert/lib/alert-filters";
import type { Alert } from "@/domains/alert/types";
import { SUMMARY_POLL_QUERY_OPTIONS } from "@/foundation/lib/constant";

/** How many alerts match, polled; 0 while loading, on an error (silent) and when not enabled. */
export const useAlertCount = (
  filters: CrudFilter[],
  enabled: boolean,
): number => {
  const { data } = useList<Alert>({
    resource: "alerts",
    pagination: { pageSize: 1 },
    filters,
    // Only the total is read.
    meta: { ...ALERTS_QUERY_META, select: "id" },
    queryOptions: { ...SUMMARY_POLL_QUERY_OPTIONS, enabled, retry: false },
    errorNotification: false,
  });
  return enabled ? (data?.total ?? 0) : 0;
};
