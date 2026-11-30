import { expect, it } from "vitest";
import { makeCostRow } from "../testing/billing-builders";
import { costKeyLabel, sortCostRows } from "./cost-display";

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}:${Object.values(options).join(",")}` : key;

it.each([
  ["endpoint", "external-endpoint/openai-proxy", undefined, "openai-proxy"],
  ["model", "", undefined, "billing_cost.keys.noModel"],
  ["user", "_none", undefined, "billing_cost.keys.none.user"],
  ["department", "_none", undefined, "billing_cost.keys.none.department"],
  ["department", "_app", undefined, "billing_cost.keys.applications"],
  ["team", "_none", undefined, "billing_cost.keys.none.team"],
  ["user", "u-1", "Alice", "Alice"],
  ["application", "a-1", undefined, "billing_cost.keys.deleted:a-1"],
] as const)("%s %s reads %s", (dim, key, label, text) => {
  expect(costKeyLabel(t, dim, key, label)).toBe(text);
});

it("orders days by date and keeps the server's order elsewhere", () => {
  const rows = [makeCostRow("2026-11-02"), makeCostRow("2026-11-01")];
  expect(sortCostRows("date", rows).map((r) => r.key)).toEqual([
    "2026-11-01",
    "2026-11-02",
  ]);
  expect(sortCostRows("model", rows).map((r) => r.key)).toEqual([
    "2026-11-02",
    "2026-11-01",
  ]);
});
