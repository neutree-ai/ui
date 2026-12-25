import { useNavigation } from "@refinedev/core";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAlertCount } from "@/domains/alert/hooks/use-alert-count";
import { formatAlertCount } from "@/domains/alert/lib/alert-display";
import { activeAlertFilters } from "@/domains/alert/lib/alert-filters";
import { Link } from "@/foundation/components/Link";
import { useHasWorkspacedPermission } from "@/foundation/hooks/use-has-permission";
import {
  ALL_WORKSPACES,
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";

/** The top bar's alerts button: links to the alert list, with a badge
 * counting the active alerts of the selected workspace. */
export const ActiveAlertsButton = () => {
  const { t } = useTranslation();
  const { listUrl } = useNavigation();
  const { current } = useWorkspace();
  const workspace = isValidWorkspace(current) ? current : undefined;
  // As the route gate: the link opens the list of the selected workspace.
  const { allowed } = useHasWorkspacedPermission("alert:read");
  const count = useAlertCount(activeAlertFilters(workspace), allowed === true);

  if (allowed !== true) return null;

  const label = count ? t("alerts.activeCount", { count }) : t("alerts.title");

  return (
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
  );
};
