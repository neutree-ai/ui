import {
  DEFAULT_STATE_FILTER,
  type StateFilter,
  toStateFilter,
} from "@/domains/alert/lib/alert-filters";

/**
 * The Alerts page's view as URL query parameters, so the endpoint page can
 * link to one endpoint's alerts and a webhook can link to one alert:
 * `?state=` (left out for the default), `?endpoint=` and `?alert=<id>`
 * (`api.alerts.id`).
 */
type AlertView = {
  state: StateFilter;
  endpoint?: string;
  /** The alert whose drawer is open; a value that is not a whole number opens none. */
  alert?: number;
};

const STATE = "state";
const ENDPOINT = "endpoint";
const ALERT = "alert";

export const readAlertView = (params: URLSearchParams): AlertView => {
  const alert = params.get(ALERT);
  return {
    state: toStateFilter(params.get(STATE)),
    endpoint: params.get(ENDPOINT) || undefined,
    alert: alert && /^\d+$/.test(alert) ? Number(alert) : undefined,
  };
};

/** `params` with the changed parts of the view; an empty or default part is removed. */
export const writeAlertView = (
  params: URLSearchParams,
  change: Partial<AlertView>,
): URLSearchParams => {
  const next = new URLSearchParams(params);
  const set = (name: string, value: string | undefined) => {
    if (value) next.set(name, value);
    else next.delete(name);
  };
  if ("state" in change) {
    set(
      STATE,
      change.state === DEFAULT_STATE_FILTER ? undefined : change.state,
    );
  }
  if ("endpoint" in change) set(ENDPOINT, change.endpoint);
  if ("alert" in change) set(ALERT, change.alert?.toString());
  return next;
};
