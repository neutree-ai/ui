import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { makeTarget } from "@/domains/billing/testing/billing-builders";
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

beforeEach(() => {
  rpc.mutateAsync.mockReset().mockResolvedValue({ data: { seq: 7 } });
  rpc.notify.mockReset();
  rpc.serverToday = undefined;
});

afterEach(() => {
  vi.useRealTimers();
});

const renderDrawer = () => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PriceDrawer target={makeTarget()} onClose={onClose} onSaved={onSaved} />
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
  const date = screen.getByLabelText("billing_prices.drawer.effectiveFrom");
  expect(date).toHaveProperty("value", "2026-11-30");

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
  ).toHaveProperty("value", "2026-12-01");
});
