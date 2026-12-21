import { currenciesOf } from "@/domains/billing/lib/cost-amount";
import {
  APPLICATION_KEY,
  type CostQuery,
  NONE_KEY,
  OTHER_KEY,
} from "@/domains/billing/lib/cost-query";
import type {
  CostDimension,
  CostSummary,
  CostSummaryRow,
  CostTrend,
} from "@/domains/billing/types";
import type { OrgTreeNode } from "@/domains/organization/lib/org-tree";
import {
  APPLICATIONS_KEY,
  type BreakdownLabels,
  type GroupScope,
  groupOf,
  isOwnerScope,
  type ScopeMember,
  scopeQueries,
  UNASSIGNED_KEY,
  type UsageScope,
} from "@/pages/model-usage/lib/usage-scope";
import {
  OTHER_SERIES_KEY,
  type UsageSeries,
} from "@/pages/model-usage/lib/usage-series";
import type { UsageTab } from "@/pages/model-usage/lib/usage-view";

/** Series with their own line in the trend, before the rest fold into one. */
export const COST_TREND_TOP = 8;
/** The most the server gives: it ranks the usage in no Team among the Teams. */
export const TEAM_TREND_TOP = 20;

type ScopeFilter = Pick<
  CostQuery,
  | "team"
  | "org_unit"
  | "direct"
  | "user_id"
  | "service_account_id"
  | "within_dim"
  | "within_key"
>;

/**
 * The cost query parameters of a scope: what the usage page asks the usage
 * RPCs for, so both pages count the same usage. `direct` without a department
 * is the users under no department.
 */
export function costScopeFilter(scope: UsageScope | null): ScopeFilter {
  // Every application: the usage no department holds because it is theirs.
  if (scope?.type === "applications") {
    return { within_dim: "department", within_key: APPLICATION_KEY };
  }
  const keys = scopeQueries(scope).keys ?? {};
  return {
    ...(keys.team ? { team: keys.team } : {}),
    ...(keys.orgUnit ? { org_unit: keys.orgUnit } : {}),
    ...(keys.direct ? { direct: true as const } : {}),
    ...(keys.user ? { user_id: keys.user } : {}),
    ...(keys.serviceAccount ? { service_account_id: keys.serviceAccount } : {}),
  };
}

/** What the trend and the first table split a scope's cost by. */
export const costSplit = (
  scope: UsageScope | null,
): "breakdown" | "application" | "model" => {
  if (!scope || isOwnerScope(scope)) return "model";
  return scope.type === "applications" ? "application" : "breakdown";
};

/**
 * The tabs of a scope, as the usage page offers them: usage by Team is read
 * by global readers only, and applications belong to no department.
 */
export function costTabs(
  scope: UsageScope | null,
  canReadAllGroups: boolean,
): UsageTab[] {
  const teams: UsageTab[] = canReadAllGroups ? ["team"] : [];
  switch (scope?.type) {
    case "platform":
      return ["overview", "breakdown", ...teams, "applications", "detail"];
    case "orgUnit":
      return ["breakdown", ...teams, "detail"];
    case "team":
      return ["breakdown", "applications", "detail"];
    case "unassigned":
      return ["breakdown", "detail"];
    case "applications":
      return ["applications", "detail"];
    default:
      return ["detail"];
  }
}

/** The daily detail of a group says who used each row. */
export const costDetailDimension = (
  scope: UsageScope | null,
): CostDimension | undefined =>
  scope && !isOwnerScope(scope) ? "consumer" : undefined;

/** A row of a cost table. `total` is the amount in the shown currency. */
export type CostEntry = UsageSeries & {
  amounts: Record<string, string>;
  tokens: number;
  unpricedTokens: number;
  notMeteredTokens: number;
  target: UsageScope | null;
};

export type CostNames = {
  nodesByName: ReadonlyMap<string, OrgTreeNode>;
  applicationTeams: ReadonlyMap<string, string>;
  labels: BreakdownLabels;
  /** Names a key the server has no label for. */
  deleted: (key: string, label?: string) => string;
  noModel: string;
};

type Named = Pick<CostEntry, "key" | "name" | "description" | "target">;

const applicationEntry = (
  id: string,
  label: string | undefined,
  key: string,
  from: GroupScope | null,
  names: CostNames,
): Named => {
  const name = names.deleted(key, label);
  return {
    key: `app:${id}`,
    name,
    description: names.applicationTeams.get(id) ?? names.labels.application,
    target: { type: "application", id, label: name, from },
  };
};

const userEntry = (id: string, name: string, from: GroupScope): Named => ({
  key: `user:${id}`,
  name,
  description: null,
  target: { type: "user", id, label: name, from },
});

// A breakdown key names its kind before the ':'.
function breakdownEntry(
  row: NamedRow,
  group: GroupScope | null,
  names: CostNames,
): Named {
  if (row.key === NONE_KEY) {
    return {
      key: UNASSIGNED_KEY,
      name: names.labels.unassigned,
      description: null,
      target: { type: "unassigned" },
    };
  }
  if (row.key === APPLICATION_KEY) {
    return {
      key: APPLICATIONS_KEY,
      name: names.labels.applications,
      description: null,
      target: { type: "applications" },
    };
  }
  const at = row.key.indexOf(":");
  const kind = row.key.slice(0, at);
  const id = row.key.slice(at + 1);
  if (kind === "app") {
    return applicationEntry(id, row.label, row.key, group, names);
  }
  if (kind === "user" && group) {
    return userEntry(id, names.deleted(row.key, row.label), group);
  }
  const node = names.nodesByName.get(id);
  return {
    key: id,
    name: node?.label ?? names.deleted(row.key, row.label),
    description: null,
    target: node ? { type: "orgUnit", name: id } : null,
  };
}

type NamedRow = Pick<CostSummaryRow, "key" | "label">;

function namedEntry(
  row: NamedRow,
  dimension: CostDimension,
  group: GroupScope | null,
  names: CostNames,
): Named | null {
  switch (dimension) {
    case "breakdown":
      return breakdownEntry(row, group, names);
    case "application":
      // Usage of users has no application.
      return row.key === NONE_KEY
        ? null
        : applicationEntry(row.key, row.label, row.key, group, names);
    case "team": {
      if (row.key === NONE_KEY) return null;
      const name = names.deleted(row.key, row.label);
      return {
        key: row.key,
        name,
        description: null,
        target: { type: "team", name: row.key, label: name },
      };
    }
    default:
      return {
        key: row.key,
        name: row.key || names.noModel,
        description: null,
        target: null,
      };
  }
}

/** How a key of a split reads, as its row in the table does. */
export const costEntryName = (
  row: NamedRow,
  dimension: CostDimension,
  scope: UsageScope | null,
  names: CostNames,
): string =>
  namedEntry(row, dimension, scope ? groupOf(scope) : null, names)?.name ??
  names.deleted(row.key, row.label);

/** The rows of a summary split by `dimension`, within `scope`. */
export function costEntries(
  rows: readonly CostSummaryRow[],
  dimension: CostDimension,
  scope: UsageScope | null,
  names: CostNames,
): CostEntry[] {
  const group = scope ? groupOf(scope) : null;
  return rows.flatMap((row) => {
    const named = namedEntry(row, dimension, group, names);
    if (!named) return [];
    return [
      {
        ...named,
        amounts: row.amounts,
        tokens: row.tokens,
        unpricedTokens: row.unpriced_tokens,
        notMeteredTokens: row.not_metered_tokens,
        prompt: 0,
        completion: 0,
        total: 0,
      },
    ];
  });
}

/** `entries` and then the group's members who used nothing. */
export function withIdleMembers(
  entries: CostEntry[],
  members: readonly ScopeMember[],
  scope: UsageScope | null,
): CostEntry[] {
  const group = scope ? groupOf(scope) : null;
  if (!group || (scope && isOwnerScope(scope))) return entries;
  const listed = new Set(entries.map((e) => e.key));
  const idle = members
    .map((m) => userEntry(m.id, m.label, group))
    .filter((e) => !listed.has(e.key))
    .map((e) => ({
      ...e,
      amounts: {},
      tokens: 0,
      unpricedTokens: 0,
      notMeteredTokens: 0,
      prompt: 0,
      completion: 0,
      total: 0,
    }));
  return [...entries, ...idle];
}

/** Highest cost in `currency` first, then most tokens, then by name. */
export const rankEntries = (
  entries: readonly CostEntry[],
  currency: string | undefined,
): CostEntry[] =>
  entries
    .map((e) => ({
      ...e,
      total: currency ? Number(e.amounts[currency] ?? 0) : 0,
    }))
    .sort(
      (a, b) =>
        b.total - a.total ||
        b.tokens - a.tokens ||
        a.name.localeCompare(b.name),
    );

/**
 * What some rows cost, by currency: the shown one, or their own when they have
 * nothing in it, so a cost in another currency never reads as zero. Empty when
 * they have no amount at all.
 */
export function coveredAmounts(
  covered: readonly CostEntry[],
  currency: string | undefined,
): { currency: string; value: number }[] {
  const all = [...new Set(covered.flatMap((e) => Object.keys(e.amounts)))];
  const shown = currency && all.includes(currency) ? [currency] : all.sort();
  return shown.map((code) => ({
    currency: code,
    value: covered.reduce((sum, e) => sum + Number(e.amounts[code] ?? 0), 0),
  }));
}

/**
 * The currency a page shows charts and shares in: the picked one when there
 * is cost in it, else the first by ISO 4217 code. Currencies are never converted.
 */
export const pickCurrency = (
  amounts: Record<string, string>,
  picked: string | undefined,
): string | undefined => {
  const currencies = currenciesOf(amounts);
  if (picked && currencies.includes(picked)) return picked;
  return currencies[0];
};

/** The chart series and daily points of one currency's trend. */
export function costChart(
  trend: readonly CostTrend[],
  currency: string | undefined,
  days: readonly string[],
  nameOf: (key: string, label?: string) => string,
  otherName: (n: number) => string,
): {
  series: UsageSeries[];
  points: Array<Record<string, number | string>>;
} {
  const source = trend.find((t) => t.currency === currency)?.series ?? [];
  const keyed = source.map((s) => ({
    source: s,
    series: {
      key: s.key === OTHER_KEY ? OTHER_SERIES_KEY : s.key || NONE_KEY,
      name:
        s.key === OTHER_KEY
          ? otherName(s.other_keys ?? 0)
          : nameOf(s.key, s.label),
      description: null,
      prompt: 0,
      completion: 0,
      total: Number(s.amount),
      hiddenCount: s.other_keys,
    },
  }));
  return {
    series: keyed.map((k) => k.series),
    points: days.map((date) => ({
      date,
      ...Object.fromEntries(
        keyed.map((k) => [k.series.key, Number(k.source.days[date] ?? 0)]),
      ),
    })),
  };
}

const hasSeries = (trend: CostTrend, key: string) =>
  trend.series.some((s) => s.key === key);

/** Whether the rest of a Team trend counts the usage in no Team. */
export const foldsNoTeam = (teams: CostSummary | undefined): boolean => {
  const none = teams?.rows.find((r) => r.key === NONE_KEY);
  return !!teams?.trend?.some(
    (t) =>
      none?.amounts[t.currency] !== undefined &&
      hasSeries(t, OTHER_KEY) &&
      !hasSeries(t, NONE_KEY),
  );
};

/**
 * The daily cost of `series`, Teams folded for the chart, from the server's
 * trend. Its keys outside `series` make up the other one, less the usage in no
 * Team, whose cost by day is `noTeam`.
 */
export function teamCostPoints(
  teams: CostSummary | undefined,
  noTeam: readonly CostSummaryRow[],
  currency: string | undefined,
  days: readonly string[],
  series: readonly UsageSeries[],
): Array<Record<string, number | string>> {
  const trend = teams?.trend?.find((t) => t.currency === currency);
  const byKey = new Map(trend?.series.map((s) => [s.key, s.days]));
  const charted = new Set(series.map((s) => s.key));
  const rest = [...byKey].filter(
    ([key]) => key !== NONE_KEY && !charted.has(key),
  );
  const noTeamDays = new Map(
    byKey.has(OTHER_KEY) && !byKey.has(NONE_KEY) && currency
      ? noTeam.map((r) => [r.key, Number(r.amounts[currency] ?? 0)])
      : [],
  );
  const otherOn = (date: string) => {
    const sum = rest.reduce(
      (n, [, amounts]) => n + Number(amounts[date] ?? 0),
      0,
    );
    // Amounts have 8 decimals; rounding drops what the subtraction leaves.
    return Math.max(0, Number((sum - (noTeamDays.get(date) ?? 0)).toFixed(8)));
  };
  return days.map((date) => ({
    date,
    ...Object.fromEntries(
      series.map((s) => [
        s.key,
        s.key === OTHER_SERIES_KEY
          ? otherOn(date)
          : Number(byKey.get(s.key)?.[date] ?? 0),
      ]),
    ),
  }));
}
