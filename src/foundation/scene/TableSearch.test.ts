import { expect, it } from "vitest";
import { searchFilter } from "./TableSearch";

it("searches one field with contains", () => {
  expect(searchFilter("metadata->>name", "chat")).toEqual({
    field: "metadata->>name",
    operator: "contains",
    value: "chat",
  });
});

it("matches any of several fields, with the or syntax kept intact", () => {
  expect(searchFilter(["a", "b"], "x,(y)")).toEqual({
    key: "search",
    operator: "or",
    value: [
      { field: "a", operator: "contains", value: "x__y_" },
      { field: "b", operator: "contains", value: "x__y_" },
    ],
  });
});

it("clears the search with an empty or", () => {
  expect(searchFilter(["a", "b"], "")).toMatchObject({ value: [] });
});
