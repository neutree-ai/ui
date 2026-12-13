import { describe, expect, it } from "vitest";
import type { Alert } from "@/domains/alert/types";
import {
  alertDurationMs,
  alertEndpoint,
  alertSource,
  durationParts,
  stateCrudFilter,
  toStateFilter,
  workspaceCrudFilter,
} from "./alert-display";

const HOUR = 3_600_000;

describe("alert list filters", () => {
  it.each([
    {
      filter: "active",
      expected: { field: "state", operator: "in", value: ["firing", "stale"] },
    },
    {
      filter: "stale",
      expected: { field: "state", operator: "eq", value: "stale" },
    },
    { filter: "all", expected: undefined },
  ] as const)("state $filter", ({ filter, expected }) => {
    expect(stateCrudFilter(filter)).toEqual(expected);
  });

  it("opens on active alerts when the URL names no known state", () => {
    expect(toStateFilter(null)).toBe("active");
    expect(toStateFilter("bogus")).toBe("active");
    expect(toStateFilter("resolved")).toBe("resolved");
  });

  it("shows a workspace's own alerts and the global ones, and no filter for all workspaces", () => {
    expect(workspaceCrudFilter("team-a")).toMatchObject({
      operator: "or",
      value: [
        { field: "workspace", operator: "eq", value: "team-a" },
        { field: "workspace", operator: "null" },
      ],
    });
    expect(workspaceCrudFilter(undefined)).toBeUndefined();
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
    { state: "firing", expected: 3 * HOUR },
    { state: "stale", expected: 3 * HOUR },
    { state: "resolved", expected: HOUR },
  ] as const)("$state lasts until $expected ms", ({ state, expected }) => {
    const alert: Pick<Alert, "state" | "starts_at" | "ends_at"> = {
      state,
      starts_at: "2026-12-14T00:00:00Z",
      ends_at: "2026-12-14T01:00:00Z",
    };
    expect(alertDurationMs(alert, Date.parse("2026-12-14T03:00:00Z"))).toBe(
      expected,
    );
  });

  it.each([
    { ms: 30_000, key: "alerts.duration.lessThanMinute", values: {} },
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
    expect(durationParts(ms)).toEqual({ key, values });
  });

  it.each([
    {
      source: "core:endpoint-unavailable",
      key: "alerts.sources.core",
      values: { rule: "endpoint-unavailable" },
    },
    { source: "external", key: "alerts.sources.external", values: {} },
    {
      source: "vmalert",
      key: "alerts.sources.other",
      values: { source: "vmalert" },
    },
  ])("source $source", ({ source, key, values }) => {
    expect(alertSource(source)).toEqual({ key, values });
  });
});
