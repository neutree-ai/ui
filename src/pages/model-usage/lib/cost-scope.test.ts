import { describe, expect, it } from "vitest";
import {
  makeCostRow,
  makeCostSummary,
} from "@/domains/billing/testing/billing-builders";
import type { OrgTreeNode } from "@/domains/organization/lib/org-tree";
import {
  type CostNames,
  costChart,
  costEntries,
  costScopeFilter,
  costTabs,
  coveredAmounts,
  foldsNoTeam,
  pickCurrency,
  rankEntries,
  teamCostPoints,
  withIdleMembers,
} from "./cost-scope";
import type { GroupScope, UsageScope } from "./usage-scope";
import { OTHER_SERIES_KEY, type UsageSeries } from "./usage-series";

const unit: GroupScope = { type: "orgUnit", name: "rd" };
const unassigned: GroupScope = { type: "unassigned" };
const team: GroupScope = { type: "team", name: "infra", label: "Infra" };

const names: CostNames = {
  nodesByName: new Map([["ml", { label: "ML" } as OrgTreeNode]]),
  applicationTeams: new Map(),
  labels: {
    unassigned: "No department",
    applications: "Applications",
    application: "Application",
  },
  deleted: (key, label) => label || `deleted ${key}`,
  noModel: "(no model)",
};

describe("costScopeFilter", () => {
  // The same narrowing the usage page asks the usage RPCs for.
  it.each<[string, UsageScope | null, object]>([
    ["every readable key", null, {}],
    ["the platform", { type: "platform" }, {}],
    [
      "every application",
      { type: "applications" },
      { within_dim: "department", within_key: "_app" },
    ],
    ["a department", unit, { org_unit: "rd" }],
    ["a Team", team, { team: "infra" }],
    [
      "a user in a department: their usage recorded directly under it",
      { type: "user", id: "u1", label: "Ann", from: unit },
      { org_unit: "rd", direct: true, user_id: "u1" },
    ],
    [
      "a user in a Team",
      { type: "user", id: "u1", label: "Ann", from: team },
      { team: "infra", user_id: "u1" },
    ],
    ["the users under no department", unassigned, { direct: true }],
    [
      "a user under no department",
      { type: "user", id: "u1", label: "Ann", from: unassigned },
      { direct: true, user_id: "u1" },
    ],
    [
      "an application",
      { type: "application", id: "a1", label: "Bot", from: null },
      { service_account_id: "a1" },
    ],
  ])("narrows to %s", (_, scope, filter) => {
    expect(costScopeFilter(scope)).toEqual(filter);
  });
});

it("lists the users under no department by user, without Teams or applications", () => {
  expect(costTabs(unassigned, true)).toEqual(["breakdown", "detail"]);
  const [entry] = costEntries(
    [makeCostRow("user:u1", { label: "Ann" })],
    "breakdown",
    unassigned,
    names,
  );
  expect(entry.target).toEqual({
    type: "user",
    id: "u1",
    label: "Ann",
    from: unassigned,
  });
});

it("offers the Team tab to global readers only", () => {
  expect(costTabs(unit, false)).toEqual(["breakdown", "detail"]);
  expect(costTabs(unit, true)).toEqual(["breakdown", "team", "detail"]);
  expect(costTabs(null, false)).toEqual(["detail"]);
});

it("opens each breakdown entry as the usage page does", () => {
  const entries = costEntries(
    [
      makeCostRow("unit:ml", { label: "ML team" }),
      makeCostRow("user:u1", { label: "Ann" }),
      makeCostRow("app:a1", { label: "Bot" }),
      makeCostRow("_none"),
      makeCostRow("_app"),
    ],
    "breakdown",
    unit,
    names,
  );
  expect(entries.map((e) => [e.name, e.target])).toEqual([
    ["ML", { type: "orgUnit", name: "ml" }],
    ["Ann", { type: "user", id: "u1", label: "Ann", from: unit }],
    ["Bot", { type: "application", id: "a1", label: "Bot", from: unit }],
    ["No department", { type: "unassigned" }],
    ["Applications", { type: "applications" }],
  ]);
});

it("drops the usage without an application or Team from those tables", () => {
  const rows = [makeCostRow("_none"), makeCostRow("a1", { label: "Bot" })];
  expect(costEntries(rows, "application", team, names)).toHaveLength(1);
  expect(costEntries(rows, "team", null, names)).toHaveLength(1);
});

it("ranks by the shown currency, never a sum of currencies", () => {
  const entries = costEntries(
    [
      makeCostRow("user:a", { label: "a", amounts: { CNY: "1", USD: "100" } }),
      makeCostRow("user:b", { label: "b", amounts: { CNY: "2" } }),
    ],
    "breakdown",
    unit,
    names,
  );
  const ranked = rankEntries(
    withIdleMembers(
      entries,
      [
        { id: "c", label: "c" },
        { id: "a", label: "a" },
      ],
      unit,
    ),
    "CNY",
  );
  expect(ranked.map((e) => [e.name, e.total])).toEqual([
    ["b", 2],
    ["a", 1],
    ["c", 0],
  ]);
});

it("keeps the picked currency while it has cost, else the first by code", () => {
  expect(pickCurrency({ USD: "1", CNY: "1" }, undefined)).toBe("CNY");
  expect(pickCurrency({ USD: "1", EUR: "1" }, undefined)).toBe("EUR");
  expect(pickCurrency({ USD: "1", JPY: "1", AUD: "1" }, undefined)).toBe("AUD");
  expect(pickCurrency({ USD: "1", CNY: "1" }, "USD")).toBe("USD");
  expect(pickCurrency({ EUR: "1", USD: "1" }, "CNY")).toBe("EUR");
  expect(pickCurrency({}, undefined)).toBeUndefined();
});

it("never reads a cost in another currency as zero", () => {
  const [usd, none] = costEntries(
    [
      makeCostRow("user:a", { amounts: { USD: "3" } }),
      makeCostRow("user:b", { amounts: {} }),
    ],
    "breakdown",
    unit,
    names,
  );
  expect(coveredAmounts([usd, none], "CNY")).toEqual([
    { currency: "USD", value: 3 },
  ]);
  expect(coveredAmounts([none], "CNY")).toEqual([]);
});

it("charts one currency, a point per day and series", () => {
  const { series, points } = costChart(
    [
      {
        currency: "CNY",
        series: [
          { key: "unit:ml", amount: "3", days: { "2026-11-02": "3" } },
          { key: "_other", amount: "1", other_keys: 4, days: {} },
        ],
      },
    ],
    "CNY",
    ["2026-11-01", "2026-11-02"],
    (key) => key,
    (n) => `other ${n}`,
  );
  expect(series.map((s) => [s.key, s.name, s.total])).toEqual([
    ["unit:ml", "unit:ml", 3],
    [OTHER_SERIES_KEY, "other 4", 1],
  ]);
  expect(points).toEqual([
    { date: "2026-11-01", "unit:ml": 0, [OTHER_SERIES_KEY]: 0 },
    { date: "2026-11-02", "unit:ml": 3, [OTHER_SERIES_KEY]: 0 },
  ]);
});

describe("the Teams' daily cost", () => {
  const DAY = "2026-11-01";
  const summary = (amounts: Record<string, string>) =>
    makeCostSummary({
      dimension: "team",
      rows: ["a", "b", "c", "_none"].map((key) =>
        makeCostRow(key, { amounts: { CNY: "1" } }),
      ),
      trend: [
        {
          currency: "CNY",
          series: Object.entries(amounts).map(([key, amount]) => ({
            key,
            amount,
            days: { [DAY]: amount },
          })),
        },
      ],
    });
  const folded = ["a", OTHER_SERIES_KEY].map((key) => ({ key }) as UsageSeries);
  const noTeam = [makeCostRow(DAY, { amounts: { CNY: "0.1", USD: "9" } })];

  it.each<{
    name: string;
    amounts: Record<string, string>;
    folds: boolean;
    other: number;
  }>([
    {
      name: "ranked among the Teams: dropped",
      amounts: { a: "5", _none: "4", b: "3", _other: "2" },
      folds: false,
      other: 5,
    },
    {
      name: "folded by the server: taken out of the rest",
      amounts: { a: "5", b: "0.2", _other: "0.2" },
      folds: true,
      other: 0.3,
    },
    {
      name: "with nothing folded by the server",
      amounts: { a: "5", b: "3", c: "2", _none: "1" },
      folds: false,
      other: 5,
    },
  ])("usage in no Team $name", ({ amounts, folds, other }) => {
    const teams = summary(amounts);
    expect(foldsNoTeam(teams)).toBe(folds);
    expect(
      teamCostPoints(teams, folds ? noTeam : [], "CNY", [DAY], folded),
    ).toEqual([{ date: DAY, a: 5, [OTHER_SERIES_KEY]: other }]);
  });

  it("has nothing to take out when every usage is in a Team", () => {
    const teams = summary({ a: "5", _other: "2" });
    expect(
      foldsNoTeam({
        ...teams,
        rows: teams.rows.filter((r) => r.key !== "_none"),
      }),
    ).toBe(false);
  });
});
