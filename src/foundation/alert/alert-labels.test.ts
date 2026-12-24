import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { alertNameText, alertSeverityText } from "./alert-labels";

const known: Record<string, string> = {
  "alerts.names.EndpointUnavailable": "Endpoint Unavailable",
  "alerts.severities.critical": "Critical",
};
const t = ((key: string, options: { defaultValue?: string } = {}) =>
  known[key] ?? options.defaultValue) as TFunction;

describe("alert labels", () => {
  it.each([
    {
      read: alertNameText,
      value: "EndpointUnavailable",
      text: "Endpoint Unavailable",
    },
    { read: alertNameText, value: "HighLatency", text: "HighLatency" },
    { read: alertSeverityText, value: "critical", text: "Critical" },
    { read: alertSeverityText, value: "page", text: "page" },
  ])("$value reads as $text", ({ read, value, text }) => {
    expect(read(value, t)).toBe(text);
  });
});
