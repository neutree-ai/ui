import { describe, expect, it } from "vitest";
import {
  activeAlertFilters,
  endpointAlertFilters,
  stateCrudFilters,
  toStateFilter,
  workspaceCrudFilters,
} from "./alert-filters";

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

  it("counts an endpoint's active alerts in its own workspace only", () => {
    expect(endpointAlertFilters("chat", "team-a")).toEqual([
      { field: "workspace", operator: "eq", value: "team-a" },
      { field: "labels->>endpoint", operator: "eq", value: "chat" },
      { field: "state", operator: "in", value: ["firing", "stale"] },
    ]);
  });

  it("counts the active alerts the list shows by default", () => {
    expect(activeAlertFilters("team-a")).toEqual([
      ...stateCrudFilters("active"),
      ...workspaceCrudFilters("team-a"),
    ]);
    expect(activeAlertFilters(undefined)).toEqual(stateCrudFilters("active"));
  });
});
