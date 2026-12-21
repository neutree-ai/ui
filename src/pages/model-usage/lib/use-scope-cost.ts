import { useCostSummary } from "@/domains/billing/hooks/use-cost";
import {
  type CostQuery,
  type CostRange,
  NONE_KEY,
} from "@/domains/billing/lib/cost-query";
import {
  COST_TREND_TOP,
  costScopeFilter,
  costSplit,
  foldsNoTeam,
  TEAM_TREND_TOP,
} from "@/pages/model-usage/lib/cost-scope";
import type { UsageScope } from "@/pages/model-usage/lib/usage-scope";
import { previousRange } from "@/pages/model-usage/lib/usage-series";
import type { UsageTab } from "@/pages/model-usage/lib/usage-view";

/** The cost of a scope: the queries behind every panel of the Cost page. */
export function useScopeCost({
  workspace,
  range,
  model,
  scope,
  tab,
  teamLines,
  ready,
}: {
  workspace: string | undefined;
  range: CostRange;
  /** The model filter; empty for every model. */
  model: string;
  scope: UsageScope | null;
  tab: UsageTab;
  /** Whether the chart draws the Teams' daily cost. */
  teamLines: boolean;
  /** False until the scope and today are known. */
  ready: boolean;
}) {
  const filter = costScopeFilter(scope);
  const unfiltered: CostQuery = {
    workspace,
    from: range.start,
    to: range.end,
    ...filter,
  };
  const base: CostQuery = { ...unfiltered, model: model || undefined };
  const split = costSplit(scope);
  const when = (wanted: boolean, query: CostQuery) =>
    ready && wanted ? query : null;

  // Totals, the trend and the first table.
  const main = useCostSummary(
    when(true, { ...base, dimension: split, top: COST_TREND_TOP }),
  );
  // The models of the whole scope, for the filter and its card.
  const models = useCostSummary(
    when(true, { ...unfiltered, dimension: "model" }),
  );
  const before = previousRange(range);
  const previous = useCostSummary(
    when(true, { ...base, from: before.start, to: before.end }),
  );
  const teamsOpen = teamLines || tab === "team" || tab === "overview";
  const teams = useCostSummary(
    when(teamsOpen, {
      ...base,
      dimension: "team",
      // Asked whatever the chart type, so the tabs and the chart share a query.
      top: scope?.type === "platform" ? TEAM_TREND_TOP : undefined,
    }),
  );
  // The server may fold the usage in no Team into the trend's rest, without
  // its days; they are asked for so the chart can take them out.
  const noTeamOpen = teamLines && foldsNoTeam(teams.data);
  const noTeam = useCostSummary(
    when(noTeamOpen, {
      ...base,
      dimension: "date",
      within_dim: "team",
      within_key: NONE_KEY,
    }),
  );
  const applications = useCostSummary(
    when(tab === "applications" && split !== "application", {
      ...base,
      dimension: "application",
    }),
  );

  const queries = [main, models, previous, teams, noTeam, applications];
  return {
    main,
    models,
    previous,
    teams,
    noTeam,
    /** Whether the Teams' daily cost is still on its way. */
    teamLinesLoading:
      teamLines && (teams.isLoading || (noTeamOpen && noTeam.isLoading)),
    applications: split === "application" ? main : applications,
    split,
    /** The scope and filter of the detail and the export. */
    base,
    error: queries.find((q) => q.error)?.error,
    isFetching: queries.some((q) => q.isFetching),
    refetch: () => {
      // refetch runs disabled queries too, which have nothing to ask for.
      if (!ready) return;
      for (const q of [main, models, previous]) q.refetch();
      if (teamsOpen) teams.refetch();
      if (noTeamOpen) noTeam.refetch();
      if (tab === "applications" && split !== "application") {
        applications.refetch();
      }
    },
  };
}
