import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import {
  alertEndpoint,
  alertSource,
  alertText,
  formatAlertCount,
  formatAlertDuration,
  isStaleAlert,
} from "./alert-display";

const HOUR = 3_600_000;
const t = ((key: string, values?: object) => ({
  key,
  values,
})) as unknown as TFunction;

describe("alert facts", () => {
  it.each([
    { state: "firing", stale: false },
    { state: "stale", stale: true },
    { state: "resolved", stale: false },
  ] as const)("$state is stale: $stale", ({ state, stale }) => {
    expect(isStaleAlert({ state })).toBe(stale);
  });

  it("links an endpoint only when the alert has both its label and a workspace", () => {
    expect(
      alertEndpoint({ workspace: "ws", labels: { endpoint: "chat" } }),
    ).toEqual({ workspace: "ws", name: "chat" });
    expect(
      alertEndpoint({ workspace: null, labels: { endpoint: "chat" } }),
    ).toBeUndefined();
    expect(alertEndpoint({ workspace: "ws", labels: {} })).toBeUndefined();
  });

  it.each([
    { state: "firing", hours: 3 },
    { state: "stale", hours: 3 },
    { state: "resolved", hours: 1 },
  ] as const)("$state lasts $hours h", ({ state, hours }) => {
    const alert = {
      state,
      starts_at: "2026-12-14T00:00:00Z",
      ends_at: "2026-12-14T01:00:00Z",
    };
    expect(
      formatAlertDuration(alert, t, Date.parse("2026-12-14T03:00:00Z")),
    ).toEqual({ key: "alerts.duration.hours", values: { hours, minutes: 0 } });
  });

  it.each([
    { ms: 30_000, key: "alerts.duration.lessThanMinute", values: undefined },
    { ms: 5 * 60_000, key: "alerts.duration.minutes", values: { minutes: 5 } },
    {
      ms: 2 * HOUR + 60_000,
      key: "alerts.duration.hours",
      values: { hours: 2, minutes: 1 },
    },
    {
      ms: 26 * HOUR,
      key: "alerts.duration.days",
      values: { days: 1, hours: 2 },
    },
  ])("$ms ms reads as $key", ({ ms, key, values }) => {
    const alert = {
      state: "resolved",
      starts_at: new Date(0).toISOString(),
      ends_at: new Date(ms).toISOString(),
    } as const;
    expect(formatAlertDuration(alert, t)).toEqual({ key, values });
  });

  it.each([
    {
      source: "core:endpoint-unavailable",
      key: "alerts.sources.core",
      values: { rule: "endpoint-unavailable" },
    },
    {
      source: "vmalert",
      key: "alerts.sources.other",
      values: { source: "vmalert" },
    },
  ])("source $source", ({ source, key, values }) => {
    expect(alertSource(source, t)).toEqual({ key, values });
  });
});

describe("alert text", () => {
  const known: Record<string, string> = {
    "server:alert.reason.probe_failed.summary":
      "Endpoint {{workspace}}/{{endpoint}} is unavailable",
    "server:alert.reason.probe_failed.description":
      "{{failures}} failed: {{last_error}}",
    "alerts.names.EndpointUnavailable": "Endpoint unavailable",
  };
  const loaded = ((key: string, options: Record<string, unknown> = {}) => {
    const found = known[options.ns ? `${options.ns}:${key}` : key];
    return found
      ? found.replace(/\{\{(\w+)\}\}/g, (_, name) => String(options[name]))
      : String(options.defaultValue);
  }) as TFunction;
  // The server's text has not arrived (or failed to).
  const notLoaded = ((key: string, options: Record<string, unknown> = {}) =>
    options.ns
      ? String(options.defaultValue)
      : (loaded as (key: string, options: object) => string)(
          key,
          options,
        )) as TFunction;

  const probeFailed = {
    alertname: "EndpointUnavailable",
    workspace: "team-a",
    labels: { endpoint: "chat" },
    annotations: { reason: "probe_failed", failures: "3", last_error: "502" },
  };

  it("writes a built-in alert's text from the server's text for its reason", () => {
    expect(alertText(probeFailed, "summary", loaded)).toBe(
      "Endpoint team-a/chat is unavailable",
    );
    expect(alertText(probeFailed, "description", loaded)).toBe("3 failed: 502");
  });

  it("shows the alert name as summary and no description until that text is at hand", () => {
    expect(alertText(probeFailed, "summary", notLoaded)).toBe(
      "Endpoint unavailable",
    );
    expect(alertText(probeFailed, "description", notLoaded)).toBe("");
  });

  it("falls back to attached text, then to the name for a summary", () => {
    const attached = {
      alertname: "DiskFull",
      workspace: null,
      labels: {},
      annotations: { reason: "disk_full", summary: "Disk is full" },
    };
    expect(alertText(attached, "summary", loaded)).toBe("Disk is full");
    expect(alertText(attached, "description", loaded)).toBe("");
    expect(
      alertText(
        { ...attached, annotations: { reason: "disk_full" } },
        "summary",
        loaded,
      ),
    ).toBe("DiskFull");
    expect(
      alertText(
        { ...attached, annotations: { summary: "Plain" } },
        "summary",
        loaded,
      ),
    ).toBe("Plain");
  });
});

describe("formatAlertCount", () => {
  it.each([
    [1, "1"],
    [99, "99"],
    [100, "99+"],
  ])("%i reads %s", (count, text) => {
    expect(formatAlertCount(count)).toBe(text);
  });
});
