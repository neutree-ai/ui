import { describe, expect, it } from "vitest";
import {
  alertEndpoint,
  alertNameText,
  alertSource,
  alertText,
  formatAlertDuration,
  stateCrudFilters,
  toStateFilter,
  workspaceCrudFilters,
} from "./alert-display";

const HOUR = 3_600_000;
const t = (key: string, values?: object) => ({ key, values }) as never;

describe("alert list filters", () => {
  it.each([
    {
      filter: "active",
      expected: [
        { field: "state", operator: "in", value: ["firing", "stale"] },
      ],
    },
    {
      filter: "stale",
      expected: [{ field: "state", operator: "eq", value: "stale" }],
    },
    { filter: "all", expected: [] },
  ] as const)("state $filter", ({ filter, expected }) => {
    expect(stateCrudFilters(filter)).toEqual(expected);
  });

  it("opens on active alerts when the URL names no known state", () => {
    expect(toStateFilter(null)).toBe("active");
    expect(toStateFilter("bogus")).toBe("active");
    expect(toStateFilter("resolved")).toBe("resolved");
  });

  it("shows a workspace's own alerts and the global ones, and no filter for all workspaces", () => {
    expect(workspaceCrudFilters("team-a")).toMatchObject([
      {
        operator: "or",
        value: [
          { field: "workspace", operator: "eq", value: "team-a" },
          { field: "workspace", operator: "null" },
        ],
      },
    ]);
    expect(workspaceCrudFilters(undefined)).toEqual([]);
  });
});

describe("alert facts", () => {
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
    "alerts.reason.probe_failed.summary":
      "Endpoint {{workspace}}/{{endpoint}} is unavailable",
    "alerts.reason.probe_failed.description":
      "{{failures}} failed: {{last_error}}",
    "alerts.names.EndpointUnavailable": "Endpoint Unavailable",
  };
  const translate = (key: string, options: Record<string, unknown> = {}) =>
    key in known
      ? known[key].replace(/\{\{(\w+)\}\}/g, (_, name) => String(options[name]))
      : String(options.defaultValue);

  const probeFailed = {
    workspace: "team-a",
    labels: { endpoint: "chat" },
    annotations: { reason: "probe_failed", failures: "3", last_error: "502" },
  };

  it("writes a built-in alert's text from its reason and facts", () => {
    expect(alertText(probeFailed, "summary", translate)).toBe(
      "Endpoint team-a/chat is unavailable",
    );
    expect(alertText(probeFailed, "description", translate)).toBe(
      "3 failed: 502",
    );
  });

  it("falls back to attached text, then to nothing", () => {
    const attached = {
      workspace: null,
      labels: {},
      annotations: { reason: "disk_full", summary: "Disk is full" },
    };
    expect(alertText(attached, "summary", translate)).toBe("Disk is full");
    expect(alertText(attached, "description", translate)).toBe("");
    expect(
      alertText(
        { workspace: null, labels: {}, annotations: { summary: "Plain" } },
        "summary",
        translate,
      ),
    ).toBe("Plain");
  });

  it("keeps an alertname it has no name for", () => {
    expect(alertNameText("EndpointUnavailable", translate)).toBe(
      "Endpoint Unavailable",
    );
    expect(alertNameText("HighLatency", translate)).toBe("HighLatency");
  });
});
