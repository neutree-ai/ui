import { expect, it } from "vitest";
import { makeCostDetailRow } from "@/domains/billing/testing/billing-builders";
import { costDetailRowView, costKeyLabel } from "./cost-display";

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key} ${JSON.stringify(options)}` : key;

it("names keys the server cannot label", () => {
  expect(costKeyLabel(t, "consumer", "user:0123456789", "Ann")).toBe("Ann");
  expect(costKeyLabel(t, "consumer", "user:0123456789")).toBe(
    'billing_cost.keys.deletedKind.user {"key":"01234567"}',
  );
  expect(costKeyLabel(t, "breakdown", "app:abc")).toBe(
    'billing_cost.keys.deletedKind.application {"key":"abc"}',
  );
  expect(costKeyLabel(t, "consumer", "_none")).toBe("billing_cost.keys.none");
});

it("shows amount parts for split prices only, and flags degraded rows", () => {
  const unified = costDetailRowView(
    t,
    undefined,
    makeCostDetailRow({ input_amount: "1" }),
  );
  expect(unified.inputAmount).toBeUndefined();
  expect(unified.degraded).toBeNull();
  const split = costDetailRowView(
    t,
    "consumer",
    makeCostDetailRow({
      dim_key: "user:u1",
      dim_label: "Ann",
      degraded_rows: 2,
      input_amount: "1",
      price: {
        version: 1,
        mode: "split",
        currency: "CNY",
        input: "1",
        output: "2",
        effective_from: "2026-11-01",
      },
    }),
  );
  expect(split.inputAmount).toBe("1");
  expect(split.dimKey).toBe("Ann");
  expect(split.degraded).toBe("2");
});
