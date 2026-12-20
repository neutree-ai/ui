import type { CrudFilter } from "@refinedev/core";
import type { Alert, AlertState } from "@/domains/alert/types";
import { phases } from "@/foundation/role/phases";

/**
 * Query meta for `alerts`. The resource is workspaced for its routes and the
 * workspace picker, but its rows keep the workspace in a plain column, not in
 * metadata, so the data provider's metadata filter must stay off.
 */
export const ALERTS_QUERY_META = { workspaced: false } as const;

/** The list URL query that narrows the alerts to one endpoint. */
export const ENDPOINT_QUERY_PARAM = "endpoint";

/** The list URL query that opens one alert's drawer, by `api.alerts.id`. */
export const ALERT_QUERY_PARAM = "alert";

export const alertStatePhases = phases("alerts.states", {
  firing: "serious",
  stale: "notice",
  resolved: "neutral",
});

/** The list's state choices; "active" is what still needs attention. */
export const STATE_FILTERS = [
  "active",
  "firing",
  "stale",
  "resolved",
  "all",
] as const;

export type StateFilter = (typeof STATE_FILTERS)[number];

export const DEFAULT_STATE_FILTER: StateFilter = "active";

const ACTIVE_STATES: AlertState[] = ["firing", "stale"];

const isActiveAlert = (alert: Pick<Alert, "state">) =>
  ACTIVE_STATES.includes(alert.state);

/** Stale: the sender stopped reporting, so whether the problem lasts is unknown. */
export const isStaleAlert = (alert: Pick<Alert, "state">) =>
  alert.state === "stale";

export const toStateFilter = (value: string | null): StateFilter =>
  STATE_FILTERS.find((filter) => filter === value) ?? DEFAULT_STATE_FILTER;

/** The server filters of a state choice; "all" has none. */
export const stateCrudFilters = (filter: StateFilter): CrudFilter[] => {
  switch (filter) {
    case "all":
      return [];
    case "active":
      return [{ field: "state", operator: "in", value: ACTIVE_STATES }];
    default:
      return [{ field: "state", operator: "eq", value: filter }];
  }
};

/**
 * The alerts shown in one workspace: its own and the global ones, which
 * concern every workspace. RLS still hides what the user may not read.
 */
export const workspaceCrudFilters = (
  workspace: string | undefined,
): CrudFilter[] =>
  workspace
    ? [
        {
          operator: "or",
          key: "workspace",
          value: [
            { field: "workspace", operator: "eq", value: workspace },
            { field: "workspace", operator: "null", value: true },
          ],
        },
      ]
    : [];

/** Only the alerts that carry this endpoint label. */
export const endpointCrudFilters = (
  endpoint: string | undefined,
): CrudFilter[] =>
  endpoint
    ? [{ field: "labels->>endpoint", operator: "eq", value: endpoint }]
    : [];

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
  t: (key: string) => string,
): string => workspace || t("alerts.values.global");

type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * The alert's summary or description. Built-in rules store a `reason` and
 * its facts, not text, so the UI writes it; other senders may attach the
 * text itself. Empty when there is neither.
 */
export const alertText = (
  alert: Pick<Alert, "annotations" | "labels" | "workspace">,
  part: "summary" | "description",
  t: Translate,
): string => {
  const annotations = alert.annotations ?? {};
  const attached = annotations[part] ?? "";
  if (!annotations.reason) return attached;
  return t(`alerts.reason.${annotations.reason}.${part}`, {
    endpoint: alert.labels?.endpoint ?? "",
    workspace: alert.workspace ?? "",
    failures: annotations.failures ?? "",
    last_error: annotations.last_error ?? "",
    defaultValue: attached,
  });
};

/** The alertname as people read it; one this UI has no name for stays raw. */
export const alertNameText = (alertname: string, t: Translate): string =>
  t(`alerts.names.${alertname}`, { defaultValue: alertname });

/** A severity as people read it; an unknown one stays raw. */
export const alertSeverityText = (severity: string, t: Translate): string =>
  t(`alerts.severities.${severity}`, { defaultValue: severity });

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
  t: (key: string, values?: Record<string, number>) => string,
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
export const alertSource = (
  source: string,
  t: (key: string, values?: Record<string, string>) => string,
): string =>
  source.startsWith(CORE_SOURCE_PREFIX)
    ? t("alerts.sources.core", {
        rule: source.slice(CORE_SOURCE_PREFIX.length),
      })
    : t("alerts.sources.other", { source });

/** The filters of an endpoint's active alerts; an endpoint always has a workspace. */
export const endpointAlertFilters = (
  name: string,
  workspace: string,
): CrudFilter[] => [
  { field: "workspace", operator: "eq", value: workspace },
  ...endpointCrudFilters(name),
  ...stateCrudFilters("active"),
];
