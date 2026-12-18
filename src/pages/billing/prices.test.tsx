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
import { pickOption } from "@/foundation/testing/interactions";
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

it("a not-metered row shows its state and opens the combined editor", async () => {
  api.targets = [makeTarget({ enabled: false, status: "not_metered" })];
  renderPage();

  const row = await findRow("qwen-ep");
  within(row).getByText("billing_prices.metering.off");
  within(row).getByRole("button", { name: "billing_prices.metering.edit" });
});

it("read-only users see prices and history but cannot change them", async () => {
  allowManage(false);
  api.targets = [makePricedTarget()];
  api.versions = [makeVersion()];
  renderPage();

  const row = await findRow("qwen-ep");
  expect(within(row).queryByRole("checkbox")).toBeNull();
  expect(
    within(row).getByRole("button", { name: "billing_prices.metering.edit" }),
  ).toHaveProperty("disabled", true);

  fireEvent.click(
    within(row).getByRole("button", { name: "billing_prices.actions.history" }),
  );
  screen.getByRole("dialog");
  screen.getByText("billing_prices.history.title");
  await screen.findByText("v1");
  expect(
    screen.queryByRole("button", { name: "billing_prices.actions.disable" }),
  ).toBeNull();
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

it("selects every model from an endpoint group and reports a partial selection", async () => {
  api.targets = [
    makePricedTarget({ endpoint_name: "multi", model: "m1" }),
    makeTarget({ endpoint_name: "multi", model: "m2" }),
    makeTarget({ endpoint_name: "other", model: "m3" }),
  ];
  renderPage();

  const header = await findRow("multi");
  const groupCheckbox = within(header).getByRole("checkbox", {
    name: "billing_prices.selection.group:multi",
  });
  expect(groupCheckbox.getAttribute("aria-checked")).toBe("false");

  fireEvent.click(groupCheckbox);
  await screen.findByRole("button", {
    name: "billing_prices.bulk.editSelected:2",
  });
  expect(groupCheckbox.getAttribute("aria-checked")).toBe("true");

  fireEvent.click(within(await findRow("m1")).getByRole("checkbox"));
  await screen.findByRole("button", {
    name: "billing_prices.bulk.editSelected:1",
  });
  expect(groupCheckbox.getAttribute("aria-checked")).toBe("mixed");
});

it("select-all covers collapsed groups without clearing their selection", async () => {
  api.targets = [
    makePricedTarget({ endpoint_name: "multi", model: "m1" }),
    makeTarget({ endpoint_name: "multi", model: "m2" }),
  ];
  renderPage();

  const header = await findRow("multi");
  fireEvent.click(
    within(header).getByRole("button", {
      name: "billing_prices.group.collapse:multi",
    }),
  );
  expect(screen.queryByText("m1")).toBeNull();

  fireEvent.click(
    screen.getByRole("checkbox", { name: "billing_prices.selection.all" }),
  );
  await screen.findByRole("button", {
    name: "billing_prices.bulk.editSelected:2",
  });
  expect(screen.queryByText("m1")).toBeNull();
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

it("editing metering in the combined dialog reloads the list", async () => {
  api.targets = [makeTarget({ enabled: false, status: "not_metered" })];
  renderPage();

  const row = await findRow("qwen-ep");
  fireEvent.click(
    within(row).getByRole("button", {
      name: "billing_prices.metering.edit",
    }),
  );
  fireEvent.click(
    screen.getByRole("switch", {
      name: "billing_prices.columns.metering",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "buttons.save" }));

  await waitFor(() => expect(callsTo(SET_METERING_URL)).toHaveLength(1));
  expect(callsTo(SET_METERING_URL)[0].values).toMatchObject({
    p_endpoint_name: "qwen-ep",
    p_model: "qwen3",
    p_enabled: true,
  });
});

it("bulk edits metering for selected targets without touching prices", async () => {
  api.targets = [
    makeTarget({ endpoint_name: "a", model: "m-a" }),
    makeTarget({ endpoint_name: "b", model: "m-b" }),
  ];
  renderPage();

  fireEvent.click(within(await findRow("m-a")).getByRole("checkbox"));
  fireEvent.click(within(await findRow("m-b")).getByRole("checkbox"));
  fireEvent.click(
    screen.getByRole("button", {
      name: "billing_prices.bulk.editSelected:2",
    }),
  );
  fireEvent.click(
    screen.getByRole("switch", { name: "billing_prices.columns.metering" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.bulk.apply" }),
  );

  await waitFor(() => expect(callsTo(SET_METERING_URL)).toHaveLength(2));
  expect(
    callsTo(SET_METERING_URL).every((call) => call.values.p_enabled === false),
  ).toBe(true);
  expect(callsTo(ADD_VERSION_URL)).toHaveLength(0);
  await waitFor(() =>
    expect(screen.queryByText("billing_prices.bulk.title:2")).toBeNull(),
  );
});

it("bulk appends one common price version to every selected target", async () => {
  api.targets = [
    makePricedTarget({ endpoint_name: "a", model: "m-a" }),
    makePricedTarget({ endpoint_name: "b", model: "m-b" }),
  ];
  renderPage();

  fireEvent.click(within(await findRow("m-a")).getByRole("checkbox"));
  fireEvent.click(within(await findRow("m-b")).getByRole("checkbox"));
  fireEvent.click(
    screen.getByRole("button", {
      name: "billing_prices.bulk.editSelected:2",
    }),
  );
  pickOption(
    screen.getByRole("combobox"),
    "CNY · billing_prices.currencies.CNY",
  );
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "3.5" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.bulk.apply" }),
  );

  await waitFor(() => expect(callsTo(ADD_VERSION_URL)).toHaveLength(2));
  expect(callsTo(SET_METERING_URL)).toHaveLength(0);
  expect(
    callsTo(ADD_VERSION_URL).every(
      (call) =>
        call.values.p_currency === "CNY" && call.values.p_unified === "3.5",
    ),
  ).toBe(true);
});

it("a partially failed bulk edit keeps the dialog open and names the failures", async () => {
  api.targets = [
    makeTarget({ endpoint_name: "a", model: "m-a" }),
    makeTarget({ endpoint_name: "b", model: "m-b" }),
  ];
  api.writeErrorFor = (url, values) =>
    url === SET_METERING_URL && values.p_endpoint_name === "b"
      ? { code: "10350", message: "permission denied" }
      : undefined;
  renderPage();

  fireEvent.click(within(await findRow("m-a")).getByRole("checkbox"));
  fireEvent.click(within(await findRow("m-b")).getByRole("checkbox"));
  fireEvent.click(
    screen.getByRole("button", {
      name: "billing_prices.bulk.editSelected:2",
    }),
  );
  fireEvent.click(
    screen.getByRole("switch", { name: "billing_prices.columns.metering" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.bulk.apply" }),
  );

  const partial = await screen.findByText("billing_prices.bulk.partial:1,1");
  screen.getByRole("dialog");
  expect(partial.closest('[role="alert"]')?.textContent).toContain(
    "billing_prices.errors.permission:",
  );
});

it("bulk pricing reports metering that succeeded when the version failed", async () => {
  api.targets = [
    makeTarget({
      endpoint_name: "a",
      model: "m-a",
      enabled: false,
      status: "not_metered",
    }),
  ];
  api.writeErrorFor = (url) =>
    url === ADD_VERSION_URL
      ? { code: "10351", message: "price failed" }
      : undefined;
  renderPage();

  fireEvent.click(within(await findRow("m-a")).getByRole("checkbox"));
  fireEvent.click(
    screen.getByRole("button", {
      name: "billing_prices.bulk.editSelected:1",
    }),
  );
  fireEvent.click(
    screen.getByRole("switch", { name: "billing_prices.columns.metering" }),
  );
  fireEvent.click(
    screen.getByRole("switch", { name: "billing_prices.metering.pricing" }),
  );
  pickOption(
    screen.getByRole("combobox"),
    "CNY · billing_prices.currencies.CNY",
  );
  fireEvent.change(screen.getByLabelText("billing_prices.drawer.unified"), {
    target: { value: "2" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "billing_prices.bulk.apply" }),
  );

  await screen.findByText(/billing_prices\.bulk\.priceFailedAfterMetering/);
  expect(callsTo(SET_METERING_URL)).toHaveLength(1);
  expect(callsTo(ADD_VERSION_URL)).toHaveLength(1);
  screen.getByRole("dialog");
});

it("history is read-only and offers no disable price action", async () => {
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

  expect(
    screen.queryByRole("button", { name: "billing_prices.actions.disable" }),
  ).toBeNull();
  expect(callsTo(ADD_VERSION_URL)).toHaveLength(0);
});

it("shows a refused read as the mapped message", async () => {
  api.listError = { code: "10350", message: "permission denied" };
  renderPage();

  await screen.findByText(PERMISSION_MESSAGE);
});
