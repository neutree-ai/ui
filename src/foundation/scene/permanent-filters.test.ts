import type { CrudFilter } from "@refinedev/core";
import { unionFilters } from "@refinedev/core";
import { describe, expect, it } from "vitest";
import {
  filterIdentity,
  hasUserFilters,
  permanentWithTombstones,
} from "./permanent-filters";

const stateIn: CrudFilter = {
  field: "state",
  operator: "in",
  value: ["firing", "stale"],
};
const stateEq: CrudFilter = { field: "state", operator: "eq", value: "firing" };
const workspace: CrudFilter = {
  key: "workspace",
  operator: "or",
  value: [{ field: "workspace", operator: "eq", value: "a" }],
};

describe("permanentWithTombstones", () => {
  it("overrides every earlier permanent filter that is gone", () => {
    const seen = [stateIn, workspace].map(filterIdentity);
    const permanent = permanentWithTombstones([stateEq], seen);

    // Refine still holds the first permanent filters in its own state.
    expect(unionFilters(permanent, [], [stateIn, workspace])).toEqual([
      stateEq,
    ]);
  });

  it("keeps the current filters as they are", () => {
    const seen = [stateIn, workspace].map(filterIdentity);
    expect(permanentWithTombstones([stateIn, workspace], seen)).toEqual([
      stateIn,
      workspace,
    ]);
  });

  it("reads a field that contains the separator", () => {
    const [tombstone] = permanentWithTombstones([], ["labels->>a/b/eq"]);
    expect(tombstone).toEqual({
      field: "labels->>a/b",
      operator: "eq",
      value: undefined,
    });
  });
});

describe("hasUserFilters", () => {
  it("counts only filters the page did not fix", () => {
    const search: CrudFilter = {
      field: "name",
      operator: "contains",
      value: "x",
    };
    expect(hasUserFilters([stateIn], [stateIn])).toBe(false);
    expect(hasUserFilters([stateIn, search], [stateIn])).toBe(true);
  });
});
