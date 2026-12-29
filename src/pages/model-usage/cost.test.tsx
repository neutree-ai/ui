import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import {
  makeCostRow,
  makeCostSummary,
  makeCostTotals,
} from "@/domains/billing/testing/billing-builders";
import type { OrgUnit, Team } from "@/domains/organization/types";
import { BillingCostList } from "./cost";

// Page wiring: which cost the page asks for in each scope, and the way down to
// a user. The mapping of rows is covered in lib/cost-scope.test.ts.
const api = vi.hoisted(() => ({
  urls: [] as string[],
  empty: false,
  error: null as unknown,
  canReadAll: true,
  canReadSubtree: false,
}));

const orgUnits = vi.hoisted(() =>
  [
    { id: 1, path: "/1/", metadata: { name: "rnd", display_name: "R&D" } },
    { id: 2, path: "/1/2/", metadata: { name: "ml", display_name: "ML" } },
  ].map((u) => ({ ...u, spec: { identity_source: "ldap" } })),
);

const summary = (url: string) => {
  const query = new URLSearchParams(url.split("?")[1]);
  if (api.empty) {
    return makeCostSummary({ last_usage_date: "2026-09-12" });
  }
  const dimension = query.get("dimension");
  const row = (key: string, label: string) =>
    makeCostRow(key, {
      label,
      amounts: { CNY: "10.00000000", USD: "1.00000000" },
      tokens: 1000,
    });
  const rows =
    dimension === "model"
      ? [row("qwen3", "qwen3")]
      : dimension === "breakdown"
        ? query.get("org_unit") === "rnd"
          ? [row("unit:ml", "ML")]
          : query.get("org_unit") === "ml"
            ? [row("user:u1", "Ann")]
            : query.get("direct") === "true"
              ? [row("user:u2", "Bo")]
              : [row("unit:rnd", "R&D"), row("_none", ""), row("_app", "")]
        : dimension === "team"
          ? [row("infra", "Infra"), row("_none", "")]
          : [];
  // 20 Teams outrank the usage in no Team, so the server folds it.
  const trendKeys = dimension === "team" ? ["infra", "_other"] : ["unit:rnd"];
  return makeCostSummary({
    total: makeCostTotals({
      amounts: { CNY: "10.00000000", USD: "1.00000000" },
      tokens: 1000,
      unpriced_tokens: 500,
      ledger_rows: 3,
    }),
    rows,
    trend: query.has("top")
      ? [
          {
            currency: "CNY",
            series: trendKeys.map((key) => ({
              key,
              label: key,
              amount: "10",
              days: { "2026-11-02": "10" },
            })),
          },
        ]
      : [],
  });
};

vi.mock("@refinedev/core", () => ({
  useCustom: () => ({ data: { data: "2026-11-30" }, isLoading: false }),
  useDataProvider: () => () => ({
    custom: async ({ url }: { url: string }) => {
      api.urls.push(url);
      if (api.error) throw api.error;
      return {
        data: url.startsWith("/billing/cost/detail")
          ? { rows: [] }
          : summary(url),
      };
    },
  }),
  useNavigation: () => ({
    listUrl: (resource: string, meta: { workspace: string }) =>
      `${resource}@${meta.workspace}`,
  }),
  useParsed: () => ({ params: { workspace: "default" } }),
}));

vi.mock("recharts", () => {
  const passthrough = ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  );
  return {
    Bar: passthrough,
    BarChart: passthrough,
    CartesianGrid: passthrough,
    Cell: passthrough,
    Legend: () => null,
    Line: ({ name, dataKey }: { name?: string; dataKey?: string }) => (
      <span data-testid="trend-line" data-key={dataKey}>
        {name}
      </span>
    ),
    LineChart: passthrough,
    ResponsiveContainer: passthrough,
    Tooltip: () => null,
    XAxis: () => null,
    YAxis: () => null,
  };
});

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({
    children,
    extra,
    title,
  }: {
    children?: ReactNode;
    extra?: ReactNode;
    title?: ReactNode;
  }) => (
    <main>
      <h1>{title}</h1>
      {extra}
      {children}
    </main>
  ),
}));

vi.mock("@/foundation/role/DateRangePicker", async () => {
  const actual = await vi.importActual<
    typeof import("@/foundation/role/DateRangePicker")
  >("@/foundation/role/DateRangePicker");
  return { ...actual, DateRangePicker: () => null };
});

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasGlobalPermission: (permission: string) => ({
    allowed: permission === "team:create" ? false : api.canReadAll,
    isLoading: false,
  }),
  useHasPermission: () => ({ allowed: api.canReadSubtree, isLoading: false }),
}));

vi.mock("@/domains/organization/hooks/use-organization", async () => {
  const { orgTreeIndex, teamIndex } = await import(
    "@/domains/organization/lib/org-tree"
  );
  const tree = orgTreeIndex(orgUnits as OrgUnit[]);
  const none = orgTreeIndex([]);
  const teams = teamIndex([] as Team[]);
  const members = { members: [] };
  return {
    useReadableUsageOrgTree: (enabled: boolean) => (enabled ? tree : none),
    useReadableUsageTeams: () => teams,
    useOrgUnitMembers: () => members,
    useTeamMembers: () => members,
  };
});

vi.mock("@/pages/model-usage/lib/use-application-teams", () => {
  const none = new Map();
  return { useApplicationTeams: () => none };
});

beforeEach(() => {
  api.urls = [];
  api.empty = false;
  api.error = null;
  api.canReadAll = true;
  api.canReadSubtree = false;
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

const asked = (url: string) => waitFor(() => expect(api.urls).toContain(url));

// The entry in the table, not its namesake in the scope tree.
const openRow = async (name: RegExp) => {
  const table = await screen.findByRole("table");
  fireEvent.click(await within(table).findByRole("button", { name }));
};

const BASE = "/billing/cost?workspace=default&from=2026-11-01&to=2026-11-30";

it("opens on the platform for the last 30 days and the period before", async () => {
  renderPage("?tab=breakdown");
  await asked(`${BASE}&dimension=breakdown&top=8`);
  await asked(`${BASE}&dimension=model`);
  await asked("/billing/cost?workspace=default&from=2026-10-02&to=2026-10-31");
  const link = await screen.findByRole("link", {
    name: "billing_cost.summary.setPrices",
  });
  expect(link.getAttribute("href")).toBe(
    "/default/billing/prices?status=unpriced",
  );
});

it("leaves the applications out of the platform's departments", async () => {
  renderPage("?tab=breakdown");
  const table = await screen.findByRole("table");
  await within(table).findByRole("button", { name: /R&D/ });
  within(table).getByRole("button", { name: /model_usage.scope.unassigned/ });
  expect(
    within(table).queryByText(/model_usage.scope.applications/),
  ).toBeNull();
});

it("leaves the applications out of the overview's departments", async () => {
  renderPage();
  const card = await screen.findByTestId("usage-overview-departments");
  await within(card).findByRole("button", { name: /R&D/ });
  expect(within(card).queryByText(/model_usage.scope.applications/)).toBeNull();
});

it("drills from a department down to one user and their daily detail", async () => {
  renderPage("?tab=breakdown&from=2026-11-01&to=2026-11-30");
  await openRow(/R&D/);
  await asked(`${BASE}&org_unit=rnd&dimension=breakdown&top=8`);
  await openRow(/^ML/);
  await asked(`${BASE}&org_unit=ml&dimension=breakdown&top=8`);
  await openRow(/Ann/);

  const user = "org_unit=ml&direct=true&user_id=u1";
  await asked(`${BASE}&${user}&dimension=model&top=8`);
  await asked(
    `/billing/cost/detail?workspace=default&from=2026-11-01&to=2026-11-30&${user}&limit=100`,
  );
  expect(screen.getByTestId("search").textContent).toContain("user=u1");
});

it("opens the users under no department, then one of them", async () => {
  renderPage("?tab=breakdown&from=2026-11-01&to=2026-11-30");
  await openRow(/model_usage.scope.unassigned/);
  await asked(`${BASE}&direct=true&dimension=breakdown&top=8`);
  expect(screen.getByTestId("search").textContent).toContain(
    "scope=unassigned",
  );
  await openRow(/Bo/);

  const user = "direct=true&user_id=u2";
  await asked(`${BASE}&${user}&dimension=model&top=8`);
  await asked(
    `/billing/cost/detail?workspace=default&from=2026-11-01&to=2026-11-30&${user}&limit=100`,
  );
});

it("keeps the users under no department from a reader of their own keys", async () => {
  api.canReadAll = false;
  renderPage("?scope=unassigned");
  await asked(`${BASE}&dimension=model&top=8`);
  expect(api.urls.some((u) => u.includes("direct=true"))).toBe(false);
});

it("carries the scope and range to Model Usage", async () => {
  renderPage("?department=ml&from=2026-11-02&to=2026-11-03");
  const link = await screen.findByRole("link", {
    name: "billing_cost.viewUsage",
  });
  expect(link.getAttribute("href")).toBe(
    "/default/model-usage?department=ml&from=2026-11-02&to=2026-11-03",
  );
});

it("opens a department admin on their department, whatever the URL asks", async () => {
  api.canReadAll = false;
  api.canReadSubtree = true;
  renderPage();
  await asked(`${BASE}&org_unit=rnd&dimension=breakdown&top=8`);
  expect(api.urls.some((u) => u.includes("dimension=team"))).toBe(false);
});

it("asks a reader of their own keys for no scope", async () => {
  api.canReadAll = false;
  renderPage("?scope=platform");
  await asked(`${BASE}&dimension=model&top=8`);
  await asked(
    "/billing/cost/detail?workspace=default&from=2026-11-01&to=2026-11-30&limit=100",
  );
});

it.each([true, false])("leads to Model Prices, with no usage: %s", (empty) => {
  api.empty = empty;
  renderPage();
  const link = screen.getByRole("link", { name: "billing_prices.title" });
  expect(link.getAttribute("href")).toBe("/billing_prices@default");
});

it("names the last day with usage when the range has none", async () => {
  api.empty = true;
  renderPage();
  fireEvent.click(
    await screen.findByRole("button", {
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
  await screen.findByText("billing_cost.errors.queryFailed:");
  expect(screen.queryByText(/Retry later/)).toBeNull();
});

it("opens on the line chart, with the Teams at the platform", async () => {
  renderPage("?tab=breakdown");
  await asked(`${BASE}&dimension=team&top=20`);
  await asked(`${BASE}&dimension=date&within_dim=team&within_key=_none`);
  screen.getByText("billing_cost.chart.titleMixed:CNY");
  await waitFor(() =>
    expect(
      screen
        .getAllByTestId("trend-line")
        .map((line) => [line.dataset.key, line.textContent]),
    ).toEqual([
      ["unit:rnd", "R&D"],
      ["team:infra", "Infra"],
    ]),
  );

  fireEvent.click(
    screen.getByRole("button", { name: "model_usage.chart.bar" }),
  );
  screen.getByText("model_usage.trend.barHint");
});

it("shares one Team query between the overview and the line chart", async () => {
  renderPage();
  await asked(`${BASE}&dimension=team&top=20`);
  await screen.findByText("Infra", { selector: "[data-testid=trend-line]" });
  expect(api.urls.filter((u) => u.includes("dimension=team"))).toHaveLength(1);
});

it("keeps a department's line chart to its own series", async () => {
  renderPage("?department=rnd");
  await screen.findByTestId("trend-line");
  screen.getByText(/^billing_cost.chart.title:/);
  expect(api.urls.some((u) => u.includes("dimension=team"))).toBe(false);
});
