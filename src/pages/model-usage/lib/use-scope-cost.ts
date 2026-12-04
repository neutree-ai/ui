import { useCostSummary } from "@/domains/billing/hooks/use-cost";
import type { CostQuery, CostRange } from "@/domains/billing/lib/cost-query";
import {
  COST_TREND_TOP,
  costScopeFilter,
  costSplit,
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
  ready,
}: {
  workspace: string | undefined;
  range: CostRange;
  /** The model filter; empty for every model. */
  model: string;
  scope: UsageScope | null;
  tab: UsageTab;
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
  const teams = useCostSummary(
    when(tab === "team" || tab === "overview", {
      ...base,
      dimension: "team",
    }),
  );
  const applications = useCostSummary(
    when(tab === "applications" && split !== "application", {
      ...base,
      dimension: "application",
    }),
  );

  const queries = [main, models, previous, teams, applications];
  return {
    main,
    models,
    previous,
    teams,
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
      if (tab === "team" || tab === "overview") teams.refetch();
      if (tab === "applications" && split !== "application") {
        applications.refetch();
      }
    },
  };
}
