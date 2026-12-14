/** One alertname a built-in rule emits. */
export type AlertRuleAlert = {
  alertname: string;
  severity: string;
  /** Labels that tell one alert of this name from another; empty means global. */
  labels: string[];
  fire_condition: string;
  resolve_condition: string;
};

/** A rule built into neutree-core, from `GET /alert-rules`. Read-only. */
export type AlertRule = {
  name: string;
  /** "core:<name>", the `source` of the alerts it writes. */
  source: string;
  description: string;
  interval_seconds: number;
  alerts: AlertRuleAlert[];
};
