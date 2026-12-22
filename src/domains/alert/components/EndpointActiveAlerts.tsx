import { useNavigation } from "@refinedev/core";
import { BellRing } from "lucide-react";
import { useAlertCount } from "@/domains/alert/hooks/use-alert-count";
import { endpointAlertFilters } from "@/domains/alert/lib/alert-filters";
import { writeAlertView } from "@/domains/alert/lib/alert-view";
import { Link } from "@/foundation/components/Link";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { STATUS_TONE } from "@/foundation/role/status-tone";
import type { Metadata } from "@/foundation/types/basic-types";

/** How many alerts are active for one endpoint, linking to them; nothing when none. */
export function EndpointActiveAlerts({
  endpoint: { name, workspace },
}: {
  endpoint: Pick<Metadata, "name" | "workspace">;
}) {
  const { t } = useTranslation();
  const { listUrl } = useNavigation();
  const count = useAlertCount(
    workspace ? endpointAlertFilters(name, workspace) : [],
    Boolean(workspace),
  );
  if (!workspace || !count) return null;

  const query = writeAlertView(new URLSearchParams(), { endpoint: name });
  const to = `${listUrl("alerts", { workspace })}?${query}`;
  return (
    <Link
      href={to}
      data-testid="endpoint-active-alerts"
      data-count={count}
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
