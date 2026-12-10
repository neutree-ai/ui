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
  makePricedTarget,
  makeTarget,
} from "@/domains/billing/testing/billing-builders";
import type { BillingTarget } from "@/domains/billing/types";
import { PriceDrawer } from "./PriceDrawer";

const rpc = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  notify: vi.fn(),
  serverToday: undefined as string | undefined,
}));

vi.mock("@refinedev/core", () => ({
  useCustom: () => ({
    data: rpc.serverToday ? { data: rpc.serverToday } : undefined,
  }),
  useCustomMutation: () => ({ mutateAsync: rpc.mutateAsync }),
  useNotification: () => ({ open: rpc.notify }),
}));

const storage = vi.hoisted(() => ({ data: new Map<string, string>() }));

beforeEach(() => {
  // Node 26 has no usable localStorage under jsdom; an in-memory one keeps
  // the remembered currency testable.
  storage.data.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.data.get(key) ?? null,
    setItem: (key: string, value: string) => storage.data.set(key, value),
    removeItem: (key: string) => storage.data.delete(key),
  });
  rpc.mutateAsync.mockReset().mockResolvedValue({ data: { version: 7 } });
  rpc.notify.mockReset();
  rpc.serverToday = undefined;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pickCurrency = (code: string) => {
  fireEvent.click(screen.getByRole("combobox"));
  fireEvent.click(
    screen.getByText(`${code} · billing_prices.currencies.${code}`),
  );
};

const renderDrawer = (target: BillingTarget = makeTarget()) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PriceDrawer target={target} onClose={onClose} onSaved={onSaved} />
    </QueryClientProvider>,
  );
  return { onClose, onSaved };
};

const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "buttons.save" }));

it("shows a field error only after a save attempt, and clears it on input", () => {
  renderDrawer();
  expect(screen.queryByText("billing_prices.validation.required")).toBeNull();

  save();
  screen.getByText("billing_prices.validation.required");
  expect(rpc.mutateAsync).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "2" },
  });
  expect(screen.queryByText("billing_prices.validation.required")).toBeNull();
});

it("split mode with kv-cache saves input, output and cache prices", async () => {
  const { onSaved, onClose } = renderDrawer();
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.drawer.splitMode" }),
  );
  expect(screen.queryByLabelText("billing_prices.drawer.unified")).toBeNull();
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.input"), {
    target: { value: "1" },
  });
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.output"), {
    target: { value: "4" },
  });
  pickCurrency("CNY");
  fireEvent.click(screen.getByLabelText("billing_prices.drawer.cacheToggle"));
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.cacheRead"), {
    target: { value: "0.2" },
  });

  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(rpc.mutateAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      url: "/rpc/add_price_version",
      values: expect.objectContaining({
        p_mode: "split",
        p_input: "1",
        p_output: "4",
        p_cache_read: "0.2",
        p_currency: "CNY",
      }),
    }),
  );
  expect(rpc.notify).toHaveBeenCalledWith(
    expect.objectContaining({ message: "billing_prices.drawer.saved:7" }),
  );
  expect(onSaved).toHaveBeenCalled();
});

it("shows a refused save as the mapped message and stays open", async () => {
  rpc.mutateAsync.mockRejectedValue({ code: "10351", message: "not metered" });
  const { onClose } = renderDrawer();
  pickCurrency("CNY");
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "2" },
  });

  save();

  await screen.findByText("billing_prices.errors.notMetered");
  expect(onClose).not.toHaveBeenCalled();
});

// Browser in Asia/Shanghai at 01:00 on 12-01, server in UTC still on 11-30:
// "today" must be the server's day, or the price starts a day late.
it("dates follow the server's today, not the browser's", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 1, 1, 0));
  rpc.serverToday = "2026-11-30";
  const { onClose } = renderDrawer();
  pickCurrency("CNY");
  const date = screen.getByLabelText("billing_prices.drawer.effectiveFrom");
  expect(date).toHaveProperty("value", "2026-12-01");

  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.date.tomorrow" }),
  );
  expect(date).toHaveProperty("value", "2026-12-01");
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.date.today" }),
  );
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "2" },
  });
  save();

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(rpc.mutateAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      values: expect.objectContaining({ p_effective_from: "2026-11-30" }),
    }),
  );
});

it("falls back to the browser's day until the server's today loads", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 1, 1, 0));
  renderDrawer();
  expect(
    screen.getByLabelText("billing_prices.drawer.effectiveFrom"),
  ).toHaveProperty("value", "2026-12-02");
});

const todayNotice = "billing_prices.drawer.todayNotice";

it("defaults to tomorrow and warns only while today is the chosen date", () => {
  rpc.serverToday = "2026-11-30";
  renderDrawer();
  expect(
    screen.getByLabelText("billing_prices.drawer.effectiveFrom"),
  ).toHaveProperty("value", "2026-12-01");
  expect(screen.queryByText(todayNotice)).toBeNull();

  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.date.today" }),
  );
  screen.getByText(todayNotice);

  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.date.tomorrow" }),
  );
  expect(screen.queryByText(todayNotice)).toBeNull();

  fireEvent.change(
    screen.getByLabelText("billing_prices.drawer.effectiveFrom"),
    { target: { value: "2026-11-01" } },
  );
  expect(screen.queryByText(todayNotice)).toBeNull();
  screen.getByText("billing_prices.drawer.effectiveHint");
});

const typeDate = (value: string) =>
  fireEvent.change(
    screen.getByLabelText("billing_prices.drawer.effectiveFrom"),
    { target: { value } },
  );

it("lets the first price start on the first day of usage and says what it prices", async () => {
  rpc.serverToday = "2026-11-30";
  const { onClose } = renderDrawer(
    makeTarget({ first_usage_date: "2026-11-10" }),
  );
  expect(
    screen.getByLabelText("billing_prices.drawer.effectiveFrom"),
  ).toHaveProperty("value", "2026-12-01");
  screen.getByText("billing_prices.drawer.firstPriceHint:2026-11-10");
  pickCurrency("CNY");
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "2" },
  });

  typeDate("2026-11-09");
  save();
  screen.getByText("billing_prices.validation.beforeFirstUsage");
  expect(rpc.mutateAsync).not.toHaveBeenCalled();

  typeDate("2026-11-10");
  screen.getByText("billing_prices.drawer.pastNotice:2026-11-10");
  save();
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(rpc.mutateAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      values: expect.objectContaining({ p_effective_from: "2026-11-10" }),
    }),
  );
});

it("blocks a past date for a later version before calling the server", () => {
  rpc.serverToday = "2026-11-30";
  renderDrawer(makePricedTarget());
  screen.getByText("billing_prices.drawer.effectiveHint");
  typeDate("2026-11-29");
  save();
  screen.getByText("billing_prices.validation.beforeToday");
  expect(screen.queryByText(/billing_prices\.drawer\.pastNotice/)).toBeNull();
  expect(rpc.mutateAsync).not.toHaveBeenCalled();
});

it("has no default currency and refuses to save without one", () => {
  renderDrawer();
  expect(screen.getByRole("combobox").textContent).toContain(
    "billing_prices.drawer.currencyPlaceholder",
  );
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "2" },
  });

  save();

  screen.getByText("billing_prices.validation.currency");
  expect(rpc.mutateAsync).not.toHaveBeenCalled();
});

it("remembers the saved currency for the workspace and offers it next time", async () => {
  const first = renderDrawer();
  pickCurrency("USD");
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "2" },
  });
  save();
  await waitFor(() => expect(first.onClose).toHaveBeenCalled());
  expect(rpc.mutateAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      values: expect.objectContaining({ p_currency: "USD" }),
    }),
  );

  cleanup();
  renderDrawer();
  expect(screen.getByRole("combobox").textContent).toContain(
    "USD · billing_prices.currencies.USD",
  );
});

it("does not remember a currency when the save is refused", async () => {
  rpc.mutateAsync.mockRejectedValue({ code: "10351", message: "off" });
  renderDrawer();
  pickCurrency("EUR");
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "2" },
  });
  save();
  await screen.findByText("billing_prices.errors.notMetered");
  expect(storage.data.size).toBe(0);
});
