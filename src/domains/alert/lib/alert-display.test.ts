import i18next, { type TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { makeAlert } from "@/domains/alert/testing/builders";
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

  it("names the built-in rule of a core source, and shows any other as is", () => {
    expect(alertSource("core:endpoint-unavailable", t)).toEqual({
      key: "alerts.sources.core",
      values: { rule: "endpoint-unavailable" },
    });
    expect(alertSource("vmalert", t)).toBe("vmalert");
  });
});

describe("alert text", () => {
  // The real i18next, set up like the app's, so interpolation is the real one.
  const translate = (server: object): TFunction => {
    const i18n = i18next.createInstance();
    void i18n.init({
      lng: "en-US",
      initAsync: false,
      interpolation: { escapeValue: false },
      resources: {
        "en-US": {
          translation: {
            alerts: { names: { EndpointUnavailable: "Endpoint unavailable" } },
          },
          server,
        },
      },
    });
    return i18n.t;
  };
  const loaded = translate({
    alert: {
      reason: {
        probe_failed: {
          summary: "Endpoint {{workspace}}/{{endpoint}} is unavailable",
          description: "{{failures}} failed: {{last_error}}",
        },
      },
    },
  });
  // The server's text has not arrived (or failed to).
  const notLoaded = translate({});

  const probeFailed = makeAlert({
    annotations: { reason: "probe_failed", failures: "3", last_error: "502" },
  });

  it("writes a built-in alert's text from the server's text for its reason", () => {
    expect(alertText(probeFailed, "summary", loaded)).toBe(
      "Endpoint team-a/chat is unavailable",
    );
    expect(alertText(probeFailed, "description", loaded)).toBe("3 failed: 502");
  });

  it("reads a label named like an i18next option as a value only", () => {
    const labels = { ...probeFailed.labels, ns: "kube-system", count: "2" };
    expect(alertText({ ...probeFailed, labels }, "summary", loaded)).toBe(
      "Endpoint team-a/chat is unavailable",
    );
  });

  it("shows the alert name as summary and no description until that text is at hand", () => {
    expect(alertText(probeFailed, "summary", notLoaded)).toBe(
      "Endpoint unavailable",
    );
    expect(alertText(probeFailed, "description", notLoaded)).toBe("");
  });

  it("has a summary but no description once resolved, when only the reason is kept", () => {
    const resolved = makeAlert({
      state: "resolved",
      annotations: { reason: "probe_failed" },
    });
    expect(alertText(resolved, "summary", loaded)).toBe(
      "Endpoint team-a/chat is unavailable",
    );
    expect(alertText(resolved, "description", loaded)).toBe("");
  });

  it("falls back to attached text, then to the name for a summary", () => {
    const attached = makeAlert({
      alertname: "DiskFull",
      annotations: { reason: "disk_full", summary: "Disk is full" },
    });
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
