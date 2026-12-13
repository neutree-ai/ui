import { useList, useNavigation } from "@refinedev/core";
import { BellRing } from "lucide-react";
import {
  ALERTS_QUERY_META,
  ENDPOINT_QUERY_PARAM,
  type EndpointMetadata,
  endpointAlertQuery,
} from "@/domains/alert/lib/alert-display";
import type { Alert } from "@/domains/alert/types";
import { Link } from "@/foundation/components/Link";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { STATUS_TONE } from "@/foundation/role/status-tone";

// Built-in rules re-evaluate within a minute; a slower poll than lists is enough.
const POLL_MS = 15_000;

/** How many alerts are active for one endpoint, linking to them; nothing when none. */
export function EndpointActiveAlerts({
  endpoint,
}: {
  endpoint: EndpointMetadata;
}) {
  const { t } = useTranslation();
  const { listUrl } = useNavigation();
  const { filters, workspace, name } = endpointAlertQuery(endpoint);
  const { data } = useList<Alert>({
    resource: "alerts",
    pagination: { pageSize: 1 },
    filters,
    meta: ALERTS_QUERY_META,
    queryOptions: {
      enabled: Boolean(workspace),
      refetchInterval: POLL_MS,
      retry: false,
    },
    errorNotification: false,
  });

  const count = data?.total ?? 0;
  if (!workspace || !count) return null;

  const to = `${listUrl("alerts", { workspace })}?${ENDPOINT_QUERY_PARAM}=${encodeURIComponent(name)}`;
  return (
    <Link
      href={to}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold",
        STATUS_TONE.serious,
      )}
    >
      <BellRing className="h-3 w-3" />
      {t("alerts.activeCount", { count })}
    </Link>
  );
}
