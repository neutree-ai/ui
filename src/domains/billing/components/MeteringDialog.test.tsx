import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  ADD_VERSION_URL,
  SET_METERING_URL,
} from "@/domains/billing/lib/billing-rpc";
import {
  makePricedTarget,
  makeTarget,
} from "@/domains/billing/testing/billing-builders";
import {
  billingApi as api,
  callsTo,
  resetBillingApi,
} from "@/domains/billing/testing/fake-billing-api";
import type { BillingTarget } from "@/domains/billing/types";
import { pickOption } from "@/foundation/testing/interactions";
import { MeteringDialog } from "./MeteringDialog";

vi.mock("@refinedev/core", async () => {
  const { billingRefineCore } = await import(
    "@/domains/billing/testing/fake-billing-api"
  );
  return billingRefineCore;
});

const storage = vi.hoisted(() => ({ data: new Map<string, string>() }));

beforeEach(() => {
  resetBillingApi();
  // Node 26 has no usable localStorage under jsdom; an in-memory one keeps
  // the remembered currency testable.
  storage.data.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.data.get(key) ?? null,
    setItem: (key: string, value: string) => storage.data.set(key, value),
    removeItem: (key: string) => storage.data.delete(key),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const renderDrawer = (target: BillingTarget = makeTarget()) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MeteringDialog
        target={target}
        canManage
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

const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "buttons.save" }));

const meteringSwitch = () =>
  screen.getByRole("switch", { name: "billing_prices.columns.metering" });

const pricingSwitch = () =>
  screen.getByRole("switch", { name: "billing_prices.metering.pricing" });

const savedValues = () => callsTo(ADD_VERSION_URL)[0]?.values;

it("shows a field error only after a save attempt, and clears it on input", () => {
  renderDrawer(makePricedTarget());
  expect(screen.queryByText("billing_prices.validation.required")).toBeNull();

  fillPrice("");
  save();
  screen.getByText("billing_prices.validation.required");
  expect(savedValues()).toBeUndefined();

  fillPrice("2");
  expect(screen.queryByText("billing_prices.validation.required")).toBeNull();
});

it("split mode with kv-cache saves input, output and cache prices", async () => {
  const { onSaved, onClose } = renderDrawer();
  fireEvent.click(pricingSwitch());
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

it("disabling metering does not create a price version", async () => {
  const { onClose } = renderDrawer(makePricedTarget());
  fireEvent.click(meteringSwitch());
  expect(
    screen.queryByRole("switch", { name: "billing_prices.metering.pricing" }),
  ).toBeNull();
  expect(screen.queryByLabelText("billing_prices.drawer.unified")).toBeNull();
  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(callsTo(SET_METERING_URL)[0].values).toMatchObject({
    p_enabled: false,
  });
  expect(callsTo(ADD_VERSION_URL)).toHaveLength(0);
  expect(api.notify).toHaveBeenCalledWith({
    type: "success",
    message: "billing_prices.metering.updated",
  });
});

it("restores the pricing draft when metering is turned back on", () => {
  renderDrawer(makePricedTarget());
  fireEvent.click(meteringSwitch());
  expect(
    screen.queryByRole("switch", { name: "billing_prices.metering.pricing" }),
  ).toBeNull();
  fireEvent.click(meteringSwitch());
  screen.getByRole("switch", { name: "billing_prices.metering.pricing" });
  expect(screen.getByLabelText("billing_prices.drawer.unified")).toHaveProperty(
    "value",
    "2",
  );
});

it("turning pricing off appends a disabled version without changing metering", async () => {
  const { onClose } = renderDrawer(makePricedTarget());
  fireEvent.click(pricingSwitch());
  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(callsTo(ADD_VERSION_URL)[0].values).toMatchObject({
    p_enabled: false,
  });
  expect(callsTo(SET_METERING_URL)).toHaveLength(0);
});

it("enabling an unpriced target needs no price version", async () => {
  const { onClose } = renderDrawer(
    makeTarget({ enabled: false, status: "not_metered" }),
  );
  fireEvent.click(meteringSwitch());
  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(callsTo(SET_METERING_URL)[0].values).toMatchObject({
    p_enabled: true,
  });
  expect(callsTo(ADD_VERSION_URL)).toHaveLength(0);
});

it("enabling metering and entering a price writes metering before the version", async () => {
  const { onClose } = renderDrawer(
    makeTarget({ enabled: false, status: "not_metered" }),
  );
  fireEvent.click(meteringSwitch());
  fireEvent.click(pricingSwitch());
  pickCurrency("CNY");
  fillPrice("2");
  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(callsTo(SET_METERING_URL)).toHaveLength(1);
  expect(callsTo(ADD_VERSION_URL)).toHaveLength(1);
  expect(
    api.calls.findIndex((call) => call.url === SET_METERING_URL),
  ).toBeLessThan(api.calls.findIndex((call) => call.url === ADD_VERSION_URL));
});

it("says when metering changed but the following price version failed", async () => {
  api.writeErrorFor = (url) =>
    url === ADD_VERSION_URL
      ? { code: "10351", message: "not metered" }
      : undefined;
  const { onClose } = renderDrawer(
    makeTarget({ enabled: false, status: "not_metered" }),
  );
  fireEvent.click(meteringSwitch());
  fireEvent.click(pricingSwitch());
  pickCurrency("CNY");
  fillPrice("2");
  save();

  await screen.findByText("billing_prices.metering.partialSave");
  expect(callsTo(SET_METERING_URL)).toHaveLength(1);
  expect(callsTo(ADD_VERSION_URL)).toHaveLength(1);
  expect(onClose).not.toHaveBeenCalled();
});

it("shows a refused save as the mapped message and stays open", async () => {
  api.writeError = { code: "10351", message: "not metered" };
  const { onClose } = renderDrawer();
  fireEvent.click(pricingSwitch());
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
  fireEvent.click(pricingSwitch());
  pickCurrency("CNY");
  fillPrice("2");
  expect(dateField().textContent).toContain("2026-12-01");

  fireEvent.click(dateField());
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.date.today" }),
  );
  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(savedValues()).toMatchObject({ p_effective_from: "2026-11-30" });
});

it("has no default currency and refuses to save without one", () => {
  renderDrawer();
  fireEvent.click(pricingSwitch());
  expect(screen.getByRole("combobox").textContent).toContain(
    "billing_prices.drawer.currencyPlaceholder",
  );
  fillPrice("2");

  save();

  screen.getByText("billing_prices.validation.currency");
  expect(savedValues()).toBeUndefined();
});

it("remembers the saved currency for the workspace and offers it next time", async () => {
  const first = renderDrawer();
  fireEvent.click(pricingSwitch());
  pickCurrency("USD");
  fillPrice("2");
  save();
  await waitFor(() => expect(first.onClose).toHaveBeenCalled());
  expect(savedValues()).toMatchObject({ p_currency: "USD" });

  cleanup();
  renderDrawer();
  fireEvent.click(pricingSwitch());
  expect(screen.getByRole("combobox").textContent).toContain(
    "USD · billing_prices.currencies.USD",
  );
});

it("does not remember a currency when the save is refused", async () => {
  api.writeError = { code: "10351", message: "off" };
  renderDrawer();
  fireEvent.click(pricingSwitch());
  pickCurrency("EUR");
  fillPrice("2");
  save();
  await screen.findByText("billing_prices.errors.notMetered:");
  expect(storage.data.size).toBe(0);
});
