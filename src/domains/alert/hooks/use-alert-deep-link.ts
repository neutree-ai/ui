import { useList } from "@refinedev/core";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ALERT_QUERY_PARAM,
  ALERTS_QUERY_META,
} from "@/domains/alert/lib/alert-display";
import type { Alert } from "@/domains/alert/types";

/**
 * The alert whose drawer is open, kept in the URL (`?alert=<id>`) so the link
 * can be shared; neutree-core's webhook generatorURL points here. Fetched by id
 * alone, so the list's filters never hide it.
 */
export const useAlertDeepLink = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get(ALERT_QUERY_PARAM);
  const id = raw && /^\d+$/.test(raw) ? Number(raw) : undefined;
  // The clicked row shows at once instead of waiting for the fetch by id.
  const [clicked, setClicked] = useState<Alert | null>(null);

  const { data } = useList<Alert>({
    resource: "alerts",
    pagination: { pageSize: 1 },
    filters: [{ field: "id", operator: "eq", value: id }],
    meta: ALERTS_QUERY_META,
    queryOptions: { enabled: id !== undefined, retry: false },
    errorNotification: false,
  });

  const fetched = data?.data?.find((alert) => alert.id === id);
  const alert =
    id === undefined
      ? null
      : (fetched ?? (clicked?.id === id ? clicked : null));

  const setParam = (value: string | undefined) =>
    setSearchParams(
      (params) => {
        if (value) params.set(ALERT_QUERY_PARAM, value);
        else params.delete(ALERT_QUERY_PARAM);
        return params;
      },
      { replace: true },
    );

  return {
    alert,
    open: (next: Alert) => {
      setClicked(next);
      setParam(String(next.id));
    },
    close: () => {
      setClicked(null);
      setParam(undefined);
    },
  };
};
