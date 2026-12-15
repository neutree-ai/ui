import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ADD_VERSION_URL } from "@/domains/billing/lib/billing-rpc";
import { makeTarget } from "@/domains/billing/testing/billing-builders";
import {
  billingApi as api,
  callsTo,
  resetBillingApi,
} from "@/domains/billing/testing/fake-billing-api";
import type { BillingTarget } from "@/domains/billing/types";
import { pickOption } from "@/foundation/testing/interactions";
import { PriceDrawer } from "./PriceDrawer";

vi.mock("@refinedev/core", async () => {
  const { billingRefineCore } = await import(
    "@/domains/billing/testing/fake-billing-api"
  );
  return billingRefineCore;
});

beforeEach(() => {
  resetBillingApi();
});

afterEach(() => {
  vi.useRealTimers();
});

const renderDrawer = (
  target: BillingTarget = makeTarget(),
  fallbackCurrency: string | null = null,
) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PriceDrawer
        target={target}
        fallbackCurrency={fallbackCurrency}
        onClose={onClose}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
  return { onClose, onSaved };
};

const pickCurrency = (code: string) =>
  pickOption(
    screen.getByRole("combobox"),
    `${code} · billing_prices.currencies.${code}`,
  );

const fillPrice = (value: string, field = "unified") =>
  fireEvent.change(screen.getByLabelText(`billing_prices.drawer.${field}`), {
    target: { value },
  });

const dateField = () =>
  screen.getByLabelText("billing_prices.drawer.effectiveFrom");

const typeDate = (value: string) =>
  fireEvent.change(dateField(), { target: { value } });

const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "buttons.save" }));

const savedValues = () => callsTo(ADD_VERSION_URL)[0]?.values;

it("shows a field error only after a save attempt, and clears it on input", () => {
  renderDrawer();
  expect(screen.queryByText("billing_prices.validation.required")).toBeNull();

  save();
  screen.getByText("billing_prices.validation.required");
  expect(savedValues()).toBeUndefined();

  fillPrice("2");
  expect(screen.queryByText("billing_prices.validation.required")).toBeNull();
});

it("split mode with kv-cache saves input, output and cache prices", async () => {
  const { onSaved, onClose } = renderDrawer();
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.drawer.splitMode" }),
  );
  expect(screen.queryByLabelText("billing_prices.drawer.unified")).toBeNull();
  fillPrice("1", "input");
  fillPrice("4", "output");
  pickCurrency("CNY");
  fireEvent.click(screen.getByLabelText("billing_prices.drawer.cacheToggle"));
  fillPrice("0.2", "cacheRead");

  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(savedValues()).toMatchObject({
    p_mode: "split",
    p_input: "1",
    p_output: "4",
    p_cache_read: "0.2",
    p_currency: "CNY",
  });
  expect(api.notify).toHaveBeenCalledWith(
    expect.objectContaining({ message: "billing_prices.drawer.saved:7" }),
  );
  expect(onSaved).toHaveBeenCalled();
});

it("shows a refused save as the mapped message and stays open", async () => {
  api.writeError = { code: "10351", message: "not metered" };
  const { onClose } = renderDrawer();
  pickCurrency("CNY");
  fillPrice("2");

  save();

  // The test `t` appends interpolation values, here the empty server hint.
  await screen.findByText("billing_prices.errors.notMetered:");
  expect(onClose).not.toHaveBeenCalled();
});

// Browser in Asia/Shanghai at 01:00 on 12-01, server in UTC still on 11-30:
// "today" must be the server's day, or the price starts a day late.
it("dates follow the server's today, not the browser's", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 1, 1, 0));
  api.today = "2026-11-30";
  const { onClose } = renderDrawer();
  pickCurrency("CNY");
  fillPrice("2");
  expect(dateField()).toHaveProperty("value", "2026-12-01");

  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.date.today" }),
  );
  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(savedValues()).toMatchObject({ p_effective_from: "2026-11-30" });
});

it("blocks a date before the target's bound with its message", () => {
  api.today = "2026-11-30";
  renderDrawer(makeTarget({ first_usage_date: "2026-11-10" }));
  pickCurrency("CNY");
  fillPrice("2");

  typeDate("2026-11-09");
  save();

  expect(
    screen.getByText("billing_prices.validation.beforeFirstUsage").id,
  ).toBe(dateField().getAttribute("aria-describedby"));
  expect(savedValues()).toBeUndefined();
});

it("has no default currency and refuses to save without one", () => {
  renderDrawer();
  expect(screen.getByRole("combobox").textContent).toContain(
    "billing_prices.drawer.currencyPlaceholder",
  );
  fillPrice("2");

  save();

  screen.getByText("billing_prices.validation.currency");
  expect(savedValues()).toBeUndefined();
});

it("pre-fills the fallback currency for a target without a price", () => {
  renderDrawer(makeTarget(), "USD");
  expect(screen.getByRole("combobox").textContent).toContain(
    "USD · billing_prices.currencies.USD",
  );
});

it("pre-fills no currency when there is no fallback", () => {
  renderDrawer();
  expect(screen.getByRole("combobox").textContent).toContain(
    "billing_prices.drawer.currencyPlaceholder",
  );
  fillPrice("2");
  save();
  screen.getByText("billing_prices.validation.currency");
  expect(savedValues()).toBeUndefined();
});
