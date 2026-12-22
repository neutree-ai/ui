import type { TFunction } from "i18next";
import type { Alert, AlertState } from "@/domains/alert/types";
import { alertNameText } from "@/foundation/alert/alert-labels";
import { SERVER_NAMESPACE } from "@/foundation/server-locale/server-locales";

/** The states that still need attention. */
export const ACTIVE_ALERT_STATES: AlertState[] = ["firing", "stale"];

const isActiveAlert = (alert: Pick<Alert, "state">) =>
  ACTIVE_ALERT_STATES.includes(alert.state);

/** Stale: the sender stopped reporting, so whether the problem lasts is unknown. */
export const isStaleAlert = (alert: Pick<Alert, "state">) =>
  alert.state === "stale";

/** The endpoint an alert is about, when its labels name one in a workspace. */
export const alertEndpoint = (
  alert: Pick<Alert, "labels" | "workspace">,
): { workspace: string; name: string } | undefined => {
  const name = alert.labels?.endpoint;
  return name && alert.workspace
    ? { workspace: alert.workspace, name }
    : undefined;
};

/** The alert's workspace as people read it: a global alert has none. */
export const alertWorkspaceLabel = (
  workspace: string | null | undefined,
  t: TFunction,
): string => workspace || t("alerts.values.global");

/**
 * The alert's summary or description. Built-in rules store a `reason` and
 * its facts, not text; the server's own text for it (the same its webhooks
 * send) writes it. Other senders may attach the text itself. Until that text
 * is at hand the summary is the alert name, so the list keeps its shape. A
 * resolved alert keeps only its `reason`, so it has no description.
 */
export const alertText = (
  alert: Pick<
    Alert,
    "alertname" | "annotations" | "labels" | "state" | "workspace"
  >,
  part: "summary" | "description",
  t: TFunction,
): string => {
  if (part === "description" && alert.state === "resolved") return "";
  const annotations = alert.annotations ?? {};
  const attached = annotations[part] ?? "";
  if (!annotations.reason) return attached;
  const placeholder =
    attached || (part === "summary" ? alertNameText(alert.alertname, t) : "");
  return t(`alert.reason.${annotations.reason}.${part}`, {
    ns: SERVER_NAMESPACE,
    endpoint: alert.labels?.endpoint ?? "",
    workspace: alert.workspace ?? "",
    failures: annotations.failures ?? "",
    last_error: annotations.last_error ?? "",
    defaultValue: placeholder,
  });
};

export const alertSeverity = (alert: Pick<Alert, "labels">) =>
  alert.labels?.severity ?? "";

/**
 * How long the alert has lasted: until now while active, until the reported
 * end once resolved.
 */
const alertDurationMs = (
  alert: Pick<Alert, "state" | "starts_at" | "ends_at">,
  now: number,
): number => {
  const start = Date.parse(alert.starts_at);
  const end = isActiveAlert(alert) ? now : Date.parse(alert.ends_at);
  return Math.max(0, end - start);
};

/** How long the alert has lasted, in its two largest units. */
export const formatAlertDuration = (
  alert: Pick<Alert, "state" | "starts_at" | "ends_at">,
  t: TFunction,
  now = Date.now(),
): string => {
  const minutes = Math.floor(alertDurationMs(alert, now) / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return t("alerts.duration.days", { days, hours: hours % 24 });
  if (hours > 0) {
    return t("alerts.duration.hours", { hours, minutes: minutes % 60 });
  }
  if (minutes > 0) return t("alerts.duration.minutes", { minutes });
  return t("alerts.duration.lessThanMinute");
};

const CORE_SOURCE_PREFIX = "core:";

/** Who reported the alert: a built-in rule (with its name), else the raw source. */
export const alertSource = (source: string, t: TFunction): string =>
  source.startsWith(CORE_SOURCE_PREFIX)
    ? t("alerts.sources.core", {
        rule: source.slice(CORE_SOURCE_PREFIX.length),
      })
    : t("alerts.sources.other", { source });

/** The most a count badge spells out; larger counts read `99+`. */
const MAX_BADGE_COUNT = 99;

/** An alert count as a badge shows it. */
export const formatAlertCount = (count: number): string =>
  count > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : String(count);
