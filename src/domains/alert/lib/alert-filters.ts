import type { CrudFilter } from "@refinedev/core";
import { ACTIVE_ALERT_STATES } from "@/domains/alert/lib/alert-display";

/**
 * Query meta for `alerts`. The resource is workspaced for its routes and the
 * workspace picker, but its rows keep the workspace in a plain column, not in
 * metadata, so the data provider's metadata filter must stay off.
 */
export const ALERTS_QUERY_META = { workspaced: false } as const;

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

export const toStateFilter = (value: string | null): StateFilter =>
  STATE_FILTERS.find((filter) => filter === value) ?? DEFAULT_STATE_FILTER;

/** The server filters of a state choice; "all" has none. */
export const stateCrudFilters = (filter: StateFilter): CrudFilter[] => {
  switch (filter) {
    case "all":
      return [];
    case "active":
      return [{ field: "state", operator: "in", value: ACTIVE_ALERT_STATES }];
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

/** The filters of an endpoint's active alerts; an endpoint always has a workspace. */
export const endpointAlertFilters = (
  name: string,
  workspace: string,
): CrudFilter[] => [
  { field: "workspace", operator: "eq", value: workspace },
  ...endpointCrudFilters(name),
  ...stateCrudFilters("active"),
];

/** The active alerts the list shows by default in this workspace. */
export const activeAlertFilters = (
  workspace: string | undefined,
): CrudFilter[] => [
  ...stateCrudFilters("active"),
  ...workspaceCrudFilters(workspace),
];
