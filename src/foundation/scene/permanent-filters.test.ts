import type { CrudFilter } from "@refinedev/core";
import { describe, expect, it } from "vitest";
import { userFilters } from "./permanent-filters";

const stateIn: CrudFilter = {
  field: "state",
  operator: "in",
  value: ["firing", "stale"],
};
const workspace: CrudFilter = {
  key: "workspace",
  operator: "or",
  value: [{ field: "workspace", operator: "eq", value: "a" }],
};
const search: CrudFilter = { field: "name", operator: "contains", value: "x" };

describe("userFilters", () => {
  it("leaves out the permanent filters by field or key and operator", () => {
    const changed: CrudFilter = { ...stateIn, value: ["resolved"] };

    expect(
      userFilters([changed, workspace, search], [stateIn, workspace]),
    ).toEqual([search]);
  });

  it("keeps a filter on a permanent field with another operator", () => {
    const stateEq: CrudFilter = { field: "state", operator: "eq", value: "x" };

    expect(userFilters([stateEq], [stateIn])).toEqual([stateEq]);
  });
});
