/** One alertname a built-in rule emits. */
export type AlertRuleAlert = {
  alertname: string;
  severity: string;
  /** Labels that tell one alert of this name from another; empty means global. */
  labels: string[];
};

/**
 * A rule built into neutree-core, from `GET /alert-rules`. Read-only, and
 * identifiers and numbers only: the UI writes the text.
 */
export type AlertRule = {
  name: string;
  interval_seconds: number;
  /** The rule's numbers the sentences use, e.g. failure_threshold. */
  params: Record<string, number>;
  alerts: AlertRuleAlert[];
};
