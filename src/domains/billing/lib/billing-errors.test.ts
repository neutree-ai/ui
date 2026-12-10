import { expect, it } from "vitest";
import { billingErrorMessage } from "./billing-errors";

const t = (key: string) => key;

it.each([
  ["10350", "permission"],
  ["10351", "notMetered"],
  ["10352", "modeMismatch"],
  ["10353", "negativePrice"],
  ["10354", "currency"],
  ["10355", "target"],
  ["10356", "missingField"],
  ["10359", "effectiveDate"],
])("maps %s to errors.%s without the server hint", (code, key) => {
  const error = { code, message: "raw", hint: "Pass p_effective_from" };
  expect(billingErrorMessage(t, error, "fallback")).toBe(
    `billing_prices.errors.${key}`,
  );
});

it("keeps the server text for another code, then the fallback", () => {
  expect(
    billingErrorMessage(t, { code: "42501", message: "denied" }, "fb"),
  ).toBe("denied");
  expect(billingErrorMessage(t, {}, "fb")).toBe("fb");
});
