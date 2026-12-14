import { expect, it } from "vitest";
import {
  costSearch,
  trailingCostRange,
  unpricedPricesPath,
} from "./cost-query";

it("defaults to the 30 days to the server's today", () => {
  expect(trailingCostRange("2026-03-01")).toEqual({
    start: "2026-01-31",
    end: "2026-03-01",
  });
});

it("writes the scope, keeps an empty within_key and drops other empties", () => {
  expect(
    costSearch(
      {
        from: "2026-11-01",
        to: "2026-11-30",
        model: "",
        org_unit: "rd",
        direct: true,
        user_id: "u1",
        within_dim: "model",
        within_key: "",
        top: 8,
      },
      { limit: 100, cursor: "c" },
    ),
  ).toBe(
    "from=2026-11-01&to=2026-11-30&org_unit=rd&direct=true&user_id=u1&within_dim=model&within_key=&top=8&limit=100&cursor=c",
  );
});

it("links the prices page on its unpriced targets", () => {
  expect(unpricedPricesPath("_all_")).toBe(
    "/_all_/billing/prices?status=unpriced",
  );
});
