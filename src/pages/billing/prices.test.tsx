import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import {
  makePricedTarget,
  makeTarget,
  makeVersion,
} from "@/domains/billing/testing/billing-builders";
import type { BillingTarget, PriceVersion } from "@/domains/billing/types";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";
import { BillingPricesList } from "./prices";

const api = vi.hoisted(() => ({
  targets: [] as BillingTarget[],
  versions: [] as PriceVersion[],
  listError: null as unknown,
  writeError: null as unknown,
  calls: [] as { url: string; values: Record<string, unknown> }[],
}));

vi.mock("@refinedev/core", () => ({
  useCustom: () => ({ data: { data: "2026-11-30" } }),
  useCustomMutation: () => ({
    mutateAsync: async ({
      url,
      values,
    }: {
      url: string;
      values: Record<string, unknown>;
    }) => {
      api.calls.push({ url, values });
      if (url === "/rpc/list_billing_targets") {
        if (api.listError) throw api.listError;
        return { data: api.targets };
      }
      if (url === "/rpc/list_price_versions") return { data: api.versions };
      if (api.writeError) throw api.writeError;
      return { data: { version: 9 } };
    },
  }),
  useNotification: () => ({ open: vi.fn() }),
  useParsed: () => ({ params: { workspace: "default" } }),
  useResource: () => ({ identifier: "billing_prices" }),
  useUserFriendlyName: () => (name: string) => name,
}));

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasWorkspacePermission: vi.fn(),
}));

const allowManage = (allowed: boolean) =>
  vi
    .mocked(useHasWorkspacePermission)
    .mockReturnValue({ allowed, isLoading: false });

beforeEach(() => {
  api.targets = [];
  api.versions = [];
  api.listError = null;
  api.writeError = null;
  api.calls = [];
  allowManage(true);
});

const renderPage = (search = "") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/default/billing/prices${search}`]}>
        <BillingPricesList />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const rowOf = async (text: string) =>
  (await screen.findByText(text)).closest("tr") as HTMLElement;

const callsTo = (url: string) => api.calls.filter((c) => c.url === url);

it("a not-metered row says no cost is counted and cannot be priced", async () => {
  api.targets = [makeTarget({ enabled: false, status: "not_metered" })];
  renderPage();

  const row = await rowOf("qwen-ep");
  within(row).getByText("billing_prices.notMeteredHint");
  expect(
    within(row).getByRole("button", {
      name: "billing_prices.actions.configure",
    }),
  ).toHaveProperty("disabled", true);
});

it("read-only users see prices and history but cannot change them", async () => {
  allowManage(false);
  api.targets = [makePricedTarget()];
  api.versions = [makeVersion()];
  renderPage();

  const row = await rowOf("qwen-ep");
  expect(within(row).getByRole("switch")).toHaveProperty("disabled", true);
  expect(
    within(row).getByRole("button", { name: "billing_prices.actions.adjust" }),
  ).toHaveProperty("disabled", true);

  fireEvent.click(
    within(row).getByRole("button", { name: "billing_prices.actions.history" }),
  );
  await screen.findByText("v1");
  expect(
    screen.getByRole("button", { name: "billing_prices.actions.disable" }),
  ).toHaveProperty("disabled", true);
});

it("opens with unpriced only from the URL", async () => {
  api.targets = [
    makeTarget({ endpoint_name: "needs-price" }),
    makePricedTarget({ endpoint_name: "has-price" }),
  ];
  renderPage("?unpriced=1");

  await screen.findByText("needs-price");
  expect(screen.queryByText("has-price")).toBeNull();
  expect(
    screen.getByRole("checkbox", { name: "billing_prices.unpricedOnly" }),
  ).toHaveProperty("ariaChecked", "true");
});

it("switching metering writes it and reloads the list", async () => {
  api.targets = [makeTarget({ enabled: false, status: "not_metered" })];
  renderPage();

  fireEvent.click(within(await rowOf("qwen-ep")).getByRole("switch"));

  await waitFor(() =>
    expect(callsTo("/rpc/list_billing_targets")).toHaveLength(2),
  );
  expect(callsTo("/rpc/set_target_metering")[0].values).toMatchObject({
    p_workspace: "default",
    p_endpoint_name: "qwen-ep",
    p_model: "qwen3",
    p_enabled: true,
  });
});

it("a refused metering switch still reloads the list", async () => {
  api.targets = [makeTarget()];
  api.writeError = { code: "10350", message: "permission denied" };
  renderPage();

  fireEvent.click(within(await rowOf("qwen-ep")).getByRole("switch"));

  await waitFor(() =>
    expect(callsTo("/rpc/list_billing_targets")).toHaveLength(2),
  );
});

it("disabling from the history sends only a date and reloads the history", async () => {
  api.targets = [makePricedTarget()];
  api.versions = [
    makeVersion({ version: 2, enabled: false, current: false, mode: null }),
    makeVersion({ version: 1, current: true }),
  ];
  renderPage();

  fireEvent.click(
    within(await rowOf("qwen-ep")).getByRole("button", {
      name: "billing_prices.actions.history",
    }),
  );
  const disabled = (await screen.findByText("v2")).closest("tr") as HTMLElement;
  within(disabled).getByText("billing_prices.history.disabled");

  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.actions.disable" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.disable.confirm" }),
  );

  await waitFor(() =>
    expect(callsTo("/rpc/list_price_versions")).toHaveLength(2),
  );
  const { values } = callsTo("/rpc/add_price_version")[0];
  expect(Object.keys(values).sort()).toEqual([
    "p_effective_from",
    "p_enabled",
    "p_endpoint_name",
    "p_endpoint_type",
    "p_model",
    "p_workspace",
  ]);
  expect(values.p_enabled).toBe(false);
});

it("shows a refused read as the mapped message", async () => {
  api.listError = { code: "10350", message: "permission denied" };
  renderPage();

  await screen.findByText("billing_prices.errors.permission");
});
