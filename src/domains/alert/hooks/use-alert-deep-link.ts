import { useOne } from "@refinedev/core";
import { useLocation, useSearchParams } from "react-router-dom";
import { ALERTS_QUERY_META } from "@/domains/alert/lib/alert-filters";
import { readAlertView, writeAlertView } from "@/domains/alert/lib/alert-view";
import type { Alert } from "@/domains/alert/types";
import { SUMMARY_POLL_QUERY_OPTIONS } from "@/foundation/lib/constant";

/**
 * The alert whose drawer is open, kept in the URL (`?alert=<id>`) so the link
 * can be shared; neutree-core's webhook generatorURL points here. It is always
 * fetched by id, so the list's filters never hide it, and polled like the
 * list. A clicked row travels in the navigation state and shows until the
 * first answer arrives.
 */
export const useAlertDeepLink = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = useLocation();
  const id = readAlertView(searchParams).alert;
  const clicked = (state as { alert?: Alert } | null)?.alert;
  const row = id !== undefined && clicked?.id === id ? clicked : undefined;

  const { data, status } = useOne<Alert>({
    resource: "alerts",
    id,
    meta: ALERTS_QUERY_META,
    queryOptions: {
      ...SUMMARY_POLL_QUERY_OPTIONS,
      enabled: id !== undefined,
      retry: false,
    },
    errorNotification: false,
  });
  // A missing or unreadable alert answers with no row: the drawer closes. A
  // failed fetch says nothing, so it keeps what is shown.
  const alert = status === "success" ? data.data : (data?.data ?? row);

  return {
    alert: id === undefined ? null : (alert ?? null),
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
