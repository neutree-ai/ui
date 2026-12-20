import { useOne } from "@refinedev/core";
import { useLocation, useSearchParams } from "react-router-dom";
import { ALERTS_QUERY_META } from "@/domains/alert/lib/alert-filters";
import { readAlertView, writeAlertView } from "@/domains/alert/lib/alert-view";
import type { Alert } from "@/domains/alert/types";

/**
 * The alert whose drawer is open, kept in the URL (`?alert=<id>`) so the link
 * can be shared; neutree-core's webhook generatorURL points here. A clicked
 * row travels in the navigation state and shows at once; a link alone is
 * fetched by id, so the list's filters never hide it.
 */
export const useAlertDeepLink = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = useLocation();
  const id = readAlertView(searchParams).alert;
  const clicked = (state as { alert?: Alert } | null)?.alert;
  const row = id !== undefined && clicked?.id === id ? clicked : undefined;

  const { data } = useOne<Alert>({
    resource: "alerts",
    id,
    meta: ALERTS_QUERY_META,
    queryOptions: { enabled: id !== undefined && !row, retry: false },
    errorNotification: false,
  });

  return {
    alert: id === undefined ? null : (row ?? data?.data ?? null),
    open: (alert: Alert) =>
      setSearchParams((params) => writeAlertView(params, { alert: alert.id }), {
        replace: true,
        state: { alert },
      }),
    close: () =>
      setSearchParams(
        (params) => writeAlertView(params, { alert: undefined }),
        { replace: true },
      ),
  };
};
