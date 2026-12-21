import { useList, useNavigation } from "@refinedev/core";
import { useEffect } from "react";
import {
  ACTIVITY_ALERT_FIELDS,
  ACTIVITY_ALERT_LIMIT,
  type ActivityAlert,
  activeAlertsFeed,
} from "@/domains/alert/lib/alert-activity";
import {
  ALERTS_QUERY_META,
  activeAlertFilters,
} from "@/domains/alert/lib/alert-filters";
import { useHasAnyPermission } from "@/foundation/hooks/use-has-permission";
import {
  ALL_WORKSPACES,
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { activity } from "@/foundation/lib/activity";
import { SUMMARY_POLL_QUERY_OPTIONS } from "@/foundation/lib/constant";
import { useTranslation } from "@/foundation/lib/i18n";
import { useServerLocales } from "@/foundation/server-locale/use-server-locales";

const FEED_ID = "alerts";

/** Lists the active alerts of the selected workspace in the activity center;
 * renders nothing. */
export const ActiveAlertsActivity = () => {
  const { t } = useTranslation();
  const { listUrl } = useNavigation();
  const { current } = useWorkspace();
  const workspace = isValidWorkspace(current) ? current : undefined;
  const { allowed } = useHasAnyPermission("alert:read");
  const { isLoaded: textLoaded } = useServerLocales();
  const { data, isError } = useList<ActivityAlert>({
    resource: "alerts",
    pagination: { pageSize: ACTIVITY_ALERT_LIMIT },
    filters: activeAlertFilters(workspace),
    sorters: [{ field: "starts_at", order: "desc" }],
    meta: { ...ALERTS_QUERY_META, select: ACTIVITY_ALERT_FIELDS },
    queryOptions: {
      ...SUMMARY_POLL_QUERY_OPTIONS,
      enabled: allowed === true,
      retry: false,
    },
    errorNotification: false,
  });

  const show = allowed === true && !isError && !!data?.total;
  const listHref = listUrl("alerts", {
    workspace: workspace ?? ALL_WORKSPACES,
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuilt once the server text arrives, so summaries replace the names.
  useEffect(() => {
    activity.setFeed(
      FEED_ID,
      show && data
        ? activeAlertsFeed(data.data, data.total, listHref, t)
        : null,
    );
  }, [show, data, listHref, t, textLoaded]);

  useEffect(() => () => activity.setFeed(FEED_ID, null), []);

  return null;
};
