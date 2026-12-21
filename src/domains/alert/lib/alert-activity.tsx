import type { TFunction } from "i18next";
import {
  alertSeverity,
  alertText,
  alertWorkspaceLabel,
  formatAlertDuration,
} from "@/domains/alert/lib/alert-display";
import { writeAlertView } from "@/domains/alert/lib/alert-view";
import type { Alert } from "@/domains/alert/types";
import { AlertSeverityBadge } from "@/foundation/alert/AlertSeverityBadge";
import type { ActivityFeed } from "@/foundation/lib/activity";

/** How many active alerts the activity center lists. */
export const ACTIVITY_ALERT_LIMIT = 5;

/** The fields the activity center's rows read. */
export const ACTIVITY_ALERT_FIELDS =
  "id,alertname,labels,annotations,workspace,state,starts_at,ends_at";

export type ActivityAlert = Pick<
  Alert,
  | "id"
  | "alertname"
  | "labels"
  | "annotations"
  | "workspace"
  | "state"
  | "starts_at"
  | "ends_at"
>;

/**
 * The activity center's feed of active alerts: the newest ones, each linking
 * to its drawer on the list page `listHref`, and a link to the whole list.
 */
export const activeAlertsFeed = (
  alerts: ActivityAlert[],
  total: number,
  listHref: string,
  t: TFunction,
  now = Date.now(),
): ActivityFeed => ({
  title: t("alerts.activeAlerts"),
  total,
  label: t("alerts.activeCount", { count: total }),
  items: alerts.map((alert) => ({
    id: String(alert.id),
    title: alertText(alert, "summary", t),
    detail: [
      alertWorkspaceLabel(alert.workspace, t),
      formatAlertDuration(alert, t, now),
    ].join(" · "),
    href: `${listHref}?${writeAlertView(new URLSearchParams(), { alert: alert.id })}`,
    tag: <AlertSeverityBadge severity={alertSeverity(alert)} />,
  })),
  more: { label: t("alerts.viewAll"), href: listHref },
});
