import { createInstance } from "i18next";
import { expect, it } from "vitest";
import enUS from "@/locales/en-US.json";
import { billingErrorMessage } from "./billing-errors";

const i18n = createInstance();
await i18n.init({
  lng: "en-US",
  resources: { "en-US": { translation: enUS } },
});
const t = (key: string, options?: Record<string, unknown>) =>
  i18n.t(key, options);

it.each([
  {
    name: "a billing code shows its copy, never the server hint",
    error: { code: "10351", message: "raw", hint: "Pass p_enabled" },
    message: enUS.billing_prices.errors.notMetered,
  },
  {
    name: "a cost route code shows its copy, never the server hint",
    error: { code: "10357", message: "raw", hint: "Pass from=YYYY-MM-DD" },
    message: enUS.billing_cost.errors.badQuery,
  },
  {
    name: "another code keeps the server text",
    error: { code: "42501", message: "denied" },
    message: "denied",
  },
  {
    name: "no text falls back",
    error: {},
    message: enUS.billing_prices.loadFailed,
  },
])("$name", ({ error, message }) => {
  expect(billingErrorMessage(t, error, "billing_prices.loadFailed")).toBe(
    message,
  );
});
