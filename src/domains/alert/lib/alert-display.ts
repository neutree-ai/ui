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

const ACTIVE_STATES: AlertState[] = ["firing", "stale"];

const isActiveAlert = (alert: Pick<Alert, "state">) =>
  ACTIVE_STATES.includes(alert.state);

/** Stale: the sender stopped reporting, so whether the problem lasts is unknown. */
export const isStaleAlert = (alert: Pick<Alert, "state">) =>
  alert.state === "stale";

export const toStateFilter = (value: string | null): StateFilter =>
  STATE_FILTERS.find((filter) => filter === value) ?? "active";

/** The server filter of a state choice; "all" has none. */
export const stateCrudFilter = (
  filter: StateFilter,
): CrudFilter | undefined => {
  switch (filter) {
    case "all":
      return undefined;
    case "active":
      return { field: "state", operator: "in", value: ACTIVE_STATES };
    default:
      return { field: "state", operator: "eq", value: filter };
  }
};

/**
 * The alerts shown in one workspace: its own and the global ones, which
 * concern every workspace. RLS still hides what the user may not read.
 */
export const workspaceCrudFilter = (
  workspace: string | undefined,
): CrudFilter | undefined =>
  workspace
    ? {
        operator: "or",
        key: "workspace",
        value: [
          { field: "workspace", operator: "eq", value: workspace },
          { field: "workspace", operator: "null", value: true },
        ],
      }
    : undefined;

/** Only the alerts that carry this endpoint label. */
export const endpointCrudFilter = (
  endpoint: string | undefined,
): CrudFilter | undefined =>
  endpoint
    ? { field: "labels->>endpoint", operator: "eq", value: endpoint }
    : undefined;

/** The endpoint an alert is about, when its labels name one in a workspace. */
export const alertEndpoint = (
  alert: Pick<Alert, "labels" | "workspace">,
): { workspace: string; name: string } | undefined => {
  const name = alert.labels?.endpoint;
  return name && alert.workspace
    ? { workspace: alert.workspace, name }
    : undefined;
};

/** The one-line explanation a sender attached, if any. */
export const alertSummary = (alert: Pick<Alert, "annotations">) =>
  alert.annotations?.summary || alert.annotations?.description || "";

export const alertSeverity = (alert: Pick<Alert, "labels">) =>
  alert.labels?.severity ?? "";

/** The state as a status, for the shared phase chip. */
export const alertStatus = (alert: Pick<Alert, "state">) => ({
  phase: alert.state,
});

/**
 * How long the alert has lasted: until now while active, until the reported
 * end once resolved.
 */
export const alertDurationMs = (
  alert: Pick<Alert, "state" | "starts_at" | "ends_at">,
  now: number,
): number => {
  const start = Date.parse(alert.starts_at);
  const end = isActiveAlert(alert) ? now : Date.parse(alert.ends_at);
  return Math.max(0, end - start);
};

type Duration = { key: string; values: Record<string, number> };

/** How long the alert has lasted, as text: counted to `now` while active. */
export const formatAlertDuration = (
  alert: Pick<Alert, "state" | "starts_at" | "ends_at">,
  t: (key: string, values: Record<string, number>) => string,
  now = Date.now(),
): string => {
  const { key, values } = durationParts(alertDurationMs(alert, now));
  return t(key, values);
};

/** A duration in its two largest units, as an i18n key and its values. */
export const durationParts = (ms: number): Duration => {
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) {
    return { key: "alerts.duration.days", values: { days, hours: hours % 24 } };
  }
  if (hours > 0) {
    return {
      key: "alerts.duration.hours",
      values: { hours, minutes: minutes % 60 },
    };
  }
  if (minutes > 0) {
    return { key: "alerts.duration.minutes", values: { minutes } };
  }
  return { key: "alerts.duration.lessThanMinute", values: {} };
};

const CORE_SOURCE_PREFIX = "core:";

/** Who reported the alert: a built-in rule (with its name) or the ingest API. */
export const alertSource = (
  source: string,
): { key: string; values: Record<string, string> } =>
  source.startsWith(CORE_SOURCE_PREFIX)
    ? {
        key: "alerts.sources.core",
        values: { rule: source.slice(CORE_SOURCE_PREFIX.length) },
      }
    : source === "external"
      ? { key: "alerts.sources.external", values: {} }
      : { key: "alerts.sources.other", values: { source } };

export type EndpointMetadata = { name: string; workspace: string | null };

/** The query for an endpoint's active alerts; an endpoint always has a workspace. */
export const endpointAlertQuery = ({ name, workspace }: EndpointMetadata) => ({
  name,
  workspace: workspace ?? "",
  filters: [
    { field: "workspace", operator: "eq", value: workspace ?? "" },
    endpointCrudFilter(name),
    stateCrudFilter("active"),
  ].filter((filter): filter is CrudFilter => filter !== undefined),
});
