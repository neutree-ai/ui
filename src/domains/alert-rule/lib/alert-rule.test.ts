import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import type { AlertRuleAlert } from "@/domains/alert-rule/types";
import { alertScopeText, ruleIntervalText } from "./alert-rule";

const t = ((key: string, values?: object) =>
  values ? `${key}:${JSON.stringify(values)}` : key) as TFunction;

const makeAlert = (
  overrides: Partial<AlertRuleAlert> = {},
): AlertRuleAlert => ({
  alertname: "EndpointUnavailable",
  severity: "critical",
  labels: ["workspace", "endpoint"],
  fire_condition: "3 consecutive probes fail.",
  resolve_condition: "One probe succeeds.",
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
