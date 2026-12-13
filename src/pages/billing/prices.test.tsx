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
  ADD_VERSION_URL,
  LIST_TARGETS_URL,
  LIST_VERSIONS_URL,
  SET_METERING_URL,
} from "@/domains/billing/lib/billing-rpc";
import {
  makePricedTarget,
  makeTarget,
  makeVersion,
} from "@/domains/billing/testing/billing-builders";
import {
  billingApi as api,
  callsTo,
  resetBillingApi,
} from "@/domains/billing/testing/fake-billing-api";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";
import { BillingPricesList } from "./prices";

vi.mock("@refinedev/core", async () => {
  const { billingRefineCore } = await import(
    "@/domains/billing/testing/fake-billing-api"
  );
  return billingRefineCore;
});

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasWorkspacePermission: vi.fn(),
}));

const allowManage = (allowed: boolean) =>
  vi
    .mocked(useHasWorkspacePermission)
    .mockReturnValue({ allowed, isLoading: false });

beforeEach(() => {
  resetBillingApi();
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

// The test `t` appends interpolation values, here the empty server hint.
const PERMISSION_MESSAGE = "billing_prices.errors.permission:";

const rowOf = (text: string) =>
  screen.getByText(text).closest("tr") as HTMLElement;
const findRow = async (text: string) => {
  await screen.findByText(text);
  return rowOf(text);
};
const switchOf = (text: string) => within(rowOf(text)).getByRole("switch");

it("a not-metered row says no cost is counted and cannot be priced", async () => {
  api.targets = [makeTarget({ enabled: false, status: "not_metered" })];
  renderPage();

  const row = await findRow("qwen-ep");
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

  const row = await findRow("qwen-ep");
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

it("groups an endpoint's models under a collapsible header", async () => {
  api.targets = [
    makePricedTarget({ endpoint_name: "multi", model: "m1" }),
    makeTarget({ endpoint_name: "multi", model: "m2" }),
    makeTarget({ endpoint_name: "single", model: "m3" }),
  ];
  renderPage();

  const header = await findRow("multi");
  within(header).getByText(
    "billing_prices.group.models:2 · billing_prices.group.unpriced:1",
  );
  // The model rows of a group do not repeat the endpoint.
  expect(within(await findRow("m1")).queryByText("multi")).toBeNull();
  // A one-model endpoint is a plain row with its own actions.
  within(await findRow("single")).getByText("m3");

  const toggleGroup = within(header).getByRole("button", {
    name: "billing_prices.group.collapse:multi",
  });
  expect(toggleGroup).toHaveProperty("ariaExpanded", "true");
  fireEvent.click(toggleGroup);
  expect(screen.queryByText("m1")).toBeNull();
  expect(toggleGroup).toHaveProperty("ariaExpanded", "false");
  screen.getByText("m3");
});

it("filters rows from the URL and from the filter controls", async () => {
  api.targets = [
    makeTarget({ endpoint_name: "a", model: "qwen-a" }),
    makePricedTarget({ endpoint_name: "b", model: "qwen-b" }),
    makePricedTarget({ endpoint_name: "c", model: "glm" }),
  ];
  renderPage("?q=qwen");

  await screen.findByText("qwen-a");
  expect(screen.queryByText("glm")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.status.priced 1" }),
  );
  expect(screen.queryByText("qwen-a")).toBeNull();
  screen.getByText("qwen-b");

  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
  await screen.findByText("glm");
});

it("switching metering on shows the switch on after the list reloads", async () => {
  api.targets = [makeTarget({ enabled: false, status: "not_metered" })];
  renderPage();

  await findRow("qwen-ep");
  fireEvent.click(switchOf("qwen-ep"));

  await waitFor(() =>
    expect(switchOf("qwen-ep")).toHaveProperty("ariaChecked", "true"),
  );
  expect(callsTo(SET_METERING_URL)[0].values).toMatchObject({
    p_endpoint_name: "qwen-ep",
    p_model: "qwen3",
    p_enabled: true,
  });
});

it("a refused metering switch says why and keeps the reloaded state", async () => {
  api.targets = [makeTarget()];
  api.writeError = { code: "10350", message: "permission denied" };
  renderPage();

  await findRow("qwen-ep");
  fireEvent.click(switchOf("qwen-ep"));

  await waitFor(() =>
    expect(api.notify).toHaveBeenCalledWith({
      type: "error",
      message: PERMISSION_MESSAGE,
    }),
  );
  expect(callsTo(LIST_TARGETS_URL)).toHaveLength(2);
  expect(switchOf("qwen-ep")).toHaveProperty("ariaChecked", "true");
});

it("disabling from the history adds a disabled version and reloads the history", async () => {
  api.targets = [makePricedTarget()];
  api.versions = [
    makeVersion({ version: 2, enabled: false, current: false, mode: null }),
    makeVersion({ version: 1, current: true }),
  ];
  renderPage();

  fireEvent.click(
    within(await findRow("qwen-ep")).getByRole("button", {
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

  await waitFor(() => expect(callsTo(LIST_VERSIONS_URL)).toHaveLength(2));
  expect(callsTo(ADD_VERSION_URL)[0].values).toMatchObject({
    p_endpoint_name: "qwen-ep",
    p_enabled: false,
  });
});

it("shows a refused read as the mapped message", async () => {
  api.listError = { code: "10350", message: "permission denied" };
  renderPage();

  await screen.findByText(PERMISSION_MESSAGE);
});
