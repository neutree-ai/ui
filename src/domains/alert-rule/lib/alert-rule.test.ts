import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import type { AlertRule, AlertRuleAlert } from "@/domains/alert-rule/types";
import { alertRuleRows, alertScopeText, ruleIntervalText } from "./alert-rule";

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

const makeRule = (name: string, alerts: AlertRuleAlert[]): AlertRule => ({
  name,
  source: `core:${name}`,
  description: "",
  interval_seconds: 60,
  alerts,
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
  it("names the labels that split the alert, or says it is global", () => {
    expect(alertScopeText(makeAlert(), t)).toBe(
      'alert_rules.scope.perLabels:{"labels":"workspace, endpoint"}',
    );
    expect(alertScopeText(makeAlert({ labels: [] }), t)).toBe(
      "alert_rules.scope.global",
    );
  });
});

describe("alertRuleRows", () => {
  it("gives each emitted alert a row and the rule cells to its first row", () => {
    const rows = alertRuleRows([
      makeRule("a", [
        makeAlert(),
        makeAlert({ alertname: "GatewayUnreachable" }),
      ]),
      makeRule("b", [makeAlert()]),
    ]);

    expect(rows.map((r) => [r.key, r.ruleRowSpan])).toEqual([
      ["a/EndpointUnavailable", 2],
      ["a/GatewayUnreachable", 0],
      ["b/EndpointUnavailable", 1],
    ]);
  });
});
