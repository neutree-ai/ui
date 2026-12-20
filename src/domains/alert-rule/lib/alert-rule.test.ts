import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import type { AlertRule, AlertRuleAlert } from "@/domains/alert-rule/types";
import {
  alertScopeText,
  ruleAlertFields,
  ruleDescription,
  ruleIntervalText,
  ruleTitle,
} from "./alert-rule";

const t = ((key: string, values?: object) =>
  values ? `${key}:${JSON.stringify(values)}` : key) as TFunction;

const makeAlert = (
  overrides: Partial<AlertRuleAlert> = {},
): AlertRuleAlert => ({
  alertname: "EndpointUnavailable",
  severity: "critical",
  labels: ["workspace", "endpoint"],
  ...overrides,
});

describe("ruleIntervalText", () => {
  it.each([
    { seconds: 60, text: 'alert_rules.interval.minutes:{"count":1}' },
    { seconds: 300, text: 'alert_rules.interval.minutes:{"count":5}' },
    { seconds: 90, text: 'alert_rules.interval.seconds:{"count":90}' },
    { seconds: 0, text: 'alert_rules.interval.seconds:{"count":0}' },
  ])("$seconds s -> $text", ({ seconds, text }) => {
    expect(ruleIntervalText(seconds, t)).toBe(text);
  });
});

describe("alertScopeText", () => {
  it.each([
    { labels: [], text: "alert_rules.scope.global" },
    {
      labels: ["workspace", "endpoint"],
      text: 'alert_rules.scope.perOne:{"label":"endpoint"}',
    },
    {
      labels: ["workspace"],
      text: 'alert_rules.scope.perOne:{"label":"workspace"}',
    },
    {
      labels: ["workspace", "cluster"],
      text: 'alert_rules.scope.perTwo:{"first":"workspace","second":"cluster"}',
    },
    {
      labels: ["workspace", "endpoint", "replica"],
      text: 'alert_rules.scope.perTwo:{"first":"endpoint","second":"replica"}',
    },
    {
      labels: ["a", "b", "c"],
      text: 'alert_rules.scope.perMany:{"head":"a, b","last":"c"}',
    },
  ])("$labels -> $text", ({ labels, text }) => {
    expect(alertScopeText(makeAlert({ labels }), t)).toBe(text);
  });
});

describe("rule text", () => {
  // A real-looking t: known keys interpolate, missing ones take defaultValue.
  const known: Record<string, string> = {
    "alert_rules.rules.endpoint-unavailable.title": "Endpoint Unavailable",
    "alert_rules.rules.endpoint-unavailable.alerts.EndpointUnavailable.fire":
      "{{failure_threshold}} consecutive probes fail.",
  };
  const translate = ((key: string, options: Record<string, unknown>) =>
    key in known
      ? known[key].replace(/\{\{(\w+)\}\}/g, (_, name) => String(options[name]))
      : options.defaultValue) as TFunction;

  const rule: AlertRule = {
    name: "endpoint-unavailable",
    interval_seconds: 60,
    params: {
      failure_threshold: 3,
      timeout_seconds: 30,
      recheck_interval_seconds: 15,
    },
    alerts: [makeAlert()],
  };

  it("fills the conditions with the rule's params", () => {
    const [fire, resolve] = ruleAlertFields.map((f) =>
      (f.source as (r: unknown, t: TFunction) => unknown)(
        { rule, alert: rule.alerts[0] },
        translate,
      ),
    );
    expect(fire).toBe("3 consecutive probes fail.");
    expect(resolve).toBe("");
  });

  it("shows the identifier of a rule it has no text for", () => {
    expect(ruleTitle(rule, translate)).toBe("Endpoint Unavailable");
    expect(ruleTitle({ name: "gpu-lost" }, translate)).toBe("gpu-lost");
    expect(ruleDescription({ ...rule, name: "gpu-lost" }, translate)).toBe("");
  });
});
