import { useList, useNavigation } from "@refinedev/core";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatAlertCount } from "@/domains/alert/lib/alert-display";
import {
  ALERTS_QUERY_META,
  activeAlertFilters,
} from "@/domains/alert/lib/alert-filters";
import type { Alert } from "@/domains/alert/types";
import { Link } from "@/foundation/components/Link";
import { useHasAnyPermission } from "@/foundation/hooks/use-has-permission";
import {
  ALL_WORKSPACES,
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { SUMMARY_POLL_QUERY_OPTIONS } from "@/foundation/lib/constant";
import { useTranslation } from "@/foundation/lib/i18n";

/** The top bar's alerts button: links to the alert list, with a badge
 * counting the active alerts of the selected workspace. */
export const ActiveAlertsButton = () => {
  const { t } = useTranslation();
  const { listUrl } = useNavigation();
  const { current } = useWorkspace();
  const workspace = isValidWorkspace(current) ? current : undefined;
  const { allowed } = useHasAnyPermission("alert:read");
  const { data } = useList<Alert>({
    resource: "alerts",
    pagination: { pageSize: 1 },
    filters: activeAlertFilters(workspace),
    // Only the total is read.
    meta: { ...ALERTS_QUERY_META, select: "id" },
    queryOptions: {
      ...SUMMARY_POLL_QUERY_OPTIONS,
      enabled: allowed === true,
      retry: false,
    },
    errorNotification: false,
  });

  if (allowed !== true) return null;

  const count = data?.total ?? 0;
  const label = count ? t("alerts.activeCount", { count }) : t("alerts.title");

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          asChild
          variant="ghost"
          className="relative h-8 w-8 rounded-full p-0"
        >
          <Link
            href={listUrl("alerts", { workspace: workspace ?? ALL_WORKSPACES })}
            aria-label={label}
            data-testid="active-alerts-button"
          >
            <Bell className="text-[var(--nt-text-neutral-secondary)]" />
            {count ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--nt-fill-serious-base)] px-1 text-[10px] font-semibold tabular-nums leading-none text-[var(--nt-text-neutral-ontint)] ring-2 ring-[var(--nt-pagebackground-primary)]"
                data-testid="active-alerts-count"
                data-count={count}
              >
                {formatAlertCount(count)}
              </span>
            ) : null}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
