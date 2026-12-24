import type { AlertRule, AlertRuleAlert } from "@/domains/alert-rule/types";

/** The critical alert the endpoint rule emits, one per endpoint. */
export const makeAlertRuleAlert = (
  overrides: Partial<AlertRuleAlert> = {},
): AlertRuleAlert => ({
  alertname: "EndpointUnavailable",
  severity: "critical",
  labels: ["workspace", "endpoint"],
  ...overrides,
});

/** The built-in endpoint-unavailable rule, emitting that one alert every minute. */
export const makeAlertRule = (
  overrides: Partial<AlertRule> = {},
): AlertRule => ({
  name: "endpoint-unavailable",
  interval_seconds: 60,
  params: {
    failure_threshold: 3,
    timeout_seconds: 30,
    recheck_interval_seconds: 15,
  },
  alerts: [makeAlertRuleAlert()],
  ...overrides,
});
