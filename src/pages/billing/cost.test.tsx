import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import {
  makeCostRow,
  makeCostSummary,
  makeCostTotals,
} from "@/domains/billing/testing/billing-builders";
import type { CostSummary } from "@/domains/billing/types";
import { useHasGlobalPermission } from "@/foundation/hooks/use-has-permission";
import { BillingCostList } from "./cost";

const api = vi.hoisted(() => ({
  summary: null as unknown,
  error: null as unknown,
  urls: [] as string[],
}));

vi.mock("@refinedev/core", () => ({
  useCustom: () => ({ data: { data: "2026-11-30" }, isLoading: false }),
  useDataProvider: () => () => ({
    custom: async ({ url }: { url: string }) => {
      api.urls.push(url);
      if (api.error) throw api.error;
      return { data: api.summary };
    },
  }),
  useParsed: () => ({ params: { workspace: "default" } }),
  useResource: () => ({ identifier: "billing_cost" }),
  useUserFriendlyName: () => (name: string) => name,
}));

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasGlobalPermission: vi.fn(),
  useHasPermission: () => ({ allowed: false, isLoading: false }),
}));

vi.mock("@/domains/organization/hooks/use-organization", () => ({
  useReadableUsageTeams: () => ({ list: [], isLoading: false }),
}));

const readGroups = (allowed: boolean) =>
  vi
    .mocked(useHasGlobalPermission)
    .mockReturnValue({ allowed, isLoading: false });

const summaryOf = (overrides: Partial<CostSummary> = {}) =>
  makeCostSummary({
    total: makeCostTotals({
      amounts: { CNY: "10.00000000", USD: "0.00300000" },
      unpriced_tokens: 500,
      ledger_rows: 3,
    }),
    rows: [
      makeCostRow("qwen3", {
        label: "qwen3",
        amounts: { CNY: "10.00000000" },
        ledger_rows: 2,
      }),
      makeCostRow("gpt-4o-mini", {
        label: "gpt-4o-mini",
        amounts: { USD: "0.00300000" },
        ledger_rows: 1,
      }),
    ],
    ...overrides,
  });

beforeEach(() => {
  api.summary = summaryOf();
  api.error = null;
  api.urls = [];
  readGroups(true);
});

const Location = () => {
  const { search } = useLocation();
  return <output data-testid="search">{search}</output>;
};

const renderPage = (search = "") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/default/billing/cost${search}`]}>
        <BillingCostList />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );

it("asks for the last 30 days to the server's today and shows each currency apart", async () => {
  renderPage();
  await screen.findByText("qwen3");
  expect(api.urls[0]).toBe(
    "/billing/cost?workspace=default&from=2026-11-01&to=2026-11-30&dimension=model",
  );
  screen.getByText("billing_cost.table.amountIn:CNY");
  screen.getByText("billing_cost.table.amountIn:USD");
  expect(screen.getAllByText("<0.01")).not.toHaveLength(0);
  for (const link of screen.getAllByRole("link", {
    name: "billing_cost.summary.setPrices",
  })) {
    expect(link.getAttribute("href")).toBe(
      "/default/billing/prices?unpriced=1",
    );
  }
});

it("drills into a key, split by endpoint, and back", async () => {
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: /qwen3/ }));

  await waitFor(() =>
    expect(api.urls.at(-1)).toBe(
      "/billing/cost?workspace=default&from=2026-11-01&to=2026-11-30&dimension=endpoint&within_dim=model&within_key=qwen3",
    ),
  );
  screen.getByText(
    "billing_cost.drill.current:billing_cost.dimensions.model,qwen3",
  );

  fireEvent.click(
    screen.getByRole("button", {
      name: "billing_cost.drill.back:billing_cost.dimensions.model",
    }),
  );
  await waitFor(() =>
    expect(screen.getByTestId("search").textContent).toBe("?dim=model"),
  );
});

it("names the last day with usage when the range has none", async () => {
  api.summary = summaryOf({
    total: makeCostTotals(),
    rows: [],
    last_usage_date: "2026-09-12",
  });
  renderPage();
  await screen.findByText("billing_cost.empty.lastUsage:2026-09-12");

  fireEvent.click(
    screen.getByRole("button", {
      name: "billing_cost.empty.showLast:2026-09-12",
    }),
  );
  await waitFor(() =>
    expect(screen.getByTestId("search").textContent).toBe(
      "?from=2026-08-14&to=2026-09-12",
    ),
  );
});

it("shows a readable message for a failed query, not the server hint", async () => {
  api.error = Object.assign(new Error("cost query failed: Retry later"), {
    code: "10358",
  });
  renderPage();
  await screen.findByText("billing_cost.errors.queryFailed");
  expect(screen.queryByText(/Retry later/)).toBeNull();
});

it("offers only model, endpoint and date to a reader of their own keys", async () => {
  readGroups(false);
  renderPage("?dim=department");
  const dims = screen.getByRole("group", { name: "billing_cost.dimension" });
  expect(
    within(dims)
      .getAllByRole("button")
      .map((b) => b.textContent),
  ).toEqual([
    "billing_cost.dimensions.model",
    "billing_cost.dimensions.endpoint",
    "billing_cost.dimensions.date",
  ]);
  await waitFor(() => expect(api.urls[0]).toContain("dimension=model"));
});
