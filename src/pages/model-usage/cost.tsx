import { useParsed } from "@refinedev/core";
import { BarChart3, Download, Loader2, RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CostDetail } from "@/domains/billing/components/CostDetail";
import { useServerToday } from "@/domains/billing/hooks/use-billing";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import {
  currenciesOf,
  formatAmountTick,
  formatChartAmount,
} from "@/domains/billing/lib/cost-amount";
import { costKeyLabel, emptyRange } from "@/domains/billing/lib/cost-display";
import { fetchCostExport, saveBlob } from "@/domains/billing/lib/cost-export";
import {
  APPLICATION_KEY,
  NONE_KEY,
  trailingCostRange,
  unpricedPricesPath,
} from "@/domains/billing/lib/cost-query";
import {
  isProjectTeam,
  isProjectTeamName,
} from "@/domains/organization/lib/team";
import { isValidWorkspace } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import {
  type DateRange,
  DateRangePicker,
} from "@/foundation/role/DateRangePicker";
import { formatTokens } from "@/foundation/role/unit";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import { CostSummary } from "@/pages/model-usage/components/CostSummary";
import { CostTable } from "@/pages/model-usage/components/CostTable";
import { ScopeBreadcrumb } from "@/pages/model-usage/components/ScopeBreadcrumb";
import { ScopeLayout } from "@/pages/model-usage/components/ScopeLayout";
import { ScopeTitle } from "@/pages/model-usage/components/ScopeTitle";
import { UsageChart } from "@/pages/model-usage/components/UsageChart";
import { ModelShare } from "@/pages/model-usage/components/UsageOverview";
import { UsageScopeOverview } from "@/pages/model-usage/components/UsageScopeOverview";
import {
  type CostEntry,
  type CostNames,
  costChart,
  costDetailDimension,
  costEntries,
  costEntryName,
  costTabs,
  coveredAmounts,
  pickCurrency,
  rankEntries,
  teamCostPoints,
  withIdleMembers,
} from "@/pages/model-usage/lib/cost-scope";
import {
  teamChartView,
  withTeamLines,
} from "@/pages/model-usage/lib/team-lines";
import {
  type BreakdownLabels,
  breakdownLabelKeys,
  departmentEntries,
  type UsageScope,
} from "@/pages/model-usage/lib/usage-scope";
import { daysIn } from "@/pages/model-usage/lib/usage-series";
import {
  type UsageTab,
  writeUsageView,
} from "@/pages/model-usage/lib/usage-view";
import { useApplicationTeams } from "@/pages/model-usage/lib/use-application-teams";
import { useDayDrill } from "@/pages/model-usage/lib/use-day-drill";
import { useScopeCost } from "@/pages/model-usage/lib/use-scope-cost";
import { useScopeHeading } from "@/pages/model-usage/lib/use-scope-heading";
import { useScopeMembers } from "@/pages/model-usage/lib/use-scope-members";
import { useUsageScopes } from "@/pages/model-usage/lib/use-usage-scopes";
import { useUsageView } from "@/pages/model-usage/lib/use-usage-view";

const DEFAULT_RANGE_DAYS = 30;
// The model filter's "every model" value.
const ALL_MODELS = "__all__";

export const BillingCostList = () => {
  const { t } = useTranslation();
  const { params } = useParsed();
  const workspace = (params?.workspace as string) ?? "";
  const concrete = isValidWorkspace(workspace);

  const [view, updateView] = useUsageView();
  const { today, isLoading: todayLoading } = useServerToday();
  const trailing = useCallback(
    (days: number) => trailingCostRange(today, days),
    [today],
  );
  const range = useMemo(
    () => view.range ?? trailing(DEFAULT_RANGE_DAYS),
    [view.range, trailing],
  );
  const setRange = useCallback(
    (next: DateRange) => updateView({ range: next }),
    [updateView],
  );
  const { isSingleDay, changeRange, pickDay, resetRange, backLabel } =
    useDayDrill({
      range,
      setRange,
      trailing,
      defaultDays: DEFAULT_RANGE_DAYS,
    });
  const model = view.model;

  const access = useUsageScopes(view.scope);
  const {
    scope,
    canReadAllGroups,
    hasScopes,
    roots,
    nodesById,
    nodesByName,
    teamList,
    teamsByName,
  } = access;
  const ready = access.settled && !todayLoading;

  const tabs = useMemo(
    () => costTabs(scope, canReadAllGroups),
    [scope, canReadAllGroups],
  );
  const tab = view.tab && tabs.includes(view.tab) ? view.tab : tabs[0];
  const setTab = useCallback(
    (next: UsageTab) => updateView({ tab: next }),
    [updateView],
  );

  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [pickedCurrency, setCurrency] = useState<string>();
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [exporting, setExporting] = useState(false);
  const changeScope = useCallback(
    (next: UsageScope | null) => {
      updateView({ scope: next });
      setHidden(new Set());
    },
    [updateView],
  );

  // At the platform, the line view adds the Teams and scenarios to the
  // departments, as on the Model Usage page.
  const showTeamChart = scope?.type === "platform" && canReadAllGroups;
  const { mixedLines, barHint } = teamChartView(
    showTeamChart,
    chartType,
    isSingleDay,
  );

  const cost = useScopeCost({
    workspace: concrete ? workspace : undefined,
    range,
    model,
    scope,
    tab,
    teamLines: mixedLines,
    ready,
  });
  const total = cost.main.data?.total;
  // The currencies of the whole scope, so a model filter does not move them.
  const scopeAmounts = cost.models.data?.total.amounts ?? {};
  const currencies = currenciesOf(scopeAmounts);
  const currency = pickCurrency(scopeAmounts, pickedCurrency);
  const money = useCallback(
    (value: number) => `${formatChartAmount(value)} ${currency ?? ""}`.trim(),
    [currency],
  );
  const shownTotal = currency ? Number(total?.amounts[currency] ?? 0) : 0;

  const labels = useMemo<BreakdownLabels>(
    () => ({
      unassigned: t("model_usage.scope.unassigned"),
      applications: t("model_usage.scope.applications"),
      application: t("model_usage.group.kinds.ServiceAccount"),
    }),
    [t],
  );
  const applicationTeams = useApplicationTeams(hasScopes);
  const names = useMemo<CostNames>(
    () => ({
      nodesByName,
      applicationTeams,
      labels,
      deleted: (key, label) => costKeyLabel(t, "breakdown", key, label),
      noModel: t("billing_cost.keys.noModel"),
    }),
    [nodesByName, applicationTeams, labels, t],
  );
  const members = useScopeMembers(scope, nodesByName, teamsByName);

  const entries = useMemo(() => {
    const rows = costEntries(
      cost.main.data?.rows ?? [],
      cost.split,
      scope,
      names,
    );
    return rankEntries(
      // A model filter lists who used the model, not everyone else.
      cost.split === "breakdown" && !model && cost.main.data
        ? withIdleMembers(rows, members, scope)
        : rows,
      currency,
    );
  }, [cost.main.data, cost.split, scope, names, members, model, currency]);

  // The department tabs leave out the applications, which no department
  // holds; shares stay of the platform total.
  const departmentRows = useMemo(() => departmentEntries(entries), [entries]);

  const applicationEntries = rankEntries(
    costEntries(
      cost.applications.data?.rows ?? [],
      "application",
      scope,
      names,
    ),
    currency,
  );
  const teamEntries = useMemo(
    () =>
      rankEntries(
        costEntries(cost.teams.data?.rows ?? [], "team", null, names),
        currency,
      ),
    [cost.teams.data, names, currency],
  );
  const isScenario = useCallback(
    (key: string) => isProjectTeamName(teamsByName, key),
    [teamsByName],
  );
  const plainTeams = teamEntries.filter((e) => !isScenario(e.key));
  const scenarios = teamEntries.filter((e) => isScenario(e.key));

  const models = rankEntries(
    costEntries(cost.models.data?.rows ?? [], "model", scope, names),
    currency,
  );
  const modelTotal = models.reduce((sum, m) => sum + m.total, 0);

  const days = useMemo(() => daysIn(range), [range]);
  const chart = useMemo(() => {
    // Departments alone would read as the whole of a mixed chart.
    if (cost.teamLinesLoading)
      return { series: [], points: [], overlapping: false };
    const departments = costChart(
      cost.main.data?.trend ?? [],
      currency,
      days,
      (key, label) => costEntryName({ key, label }, cost.split, scope, names),
      (n) => t("model_usage.daily.otherGroups", { n }),
    );
    if (!mixedLines) return { ...departments, overlapping: false };
    return withTeamLines({
      departments,
      untagged: [NONE_KEY, APPLICATION_KEY],
      teams: teamEntries,
      teamPoints: (series) =>
        teamCostPoints(
          cost.teams.data,
          cost.noTeam.data?.rows ?? [],
          currency,
          days,
          series,
        ),
      isScenario,
      t,
    });
  }, [
    cost.teamLinesLoading,
    cost.main.data,
    cost.split,
    cost.teams.data,
    cost.noTeam.data,
    mixedLines,
    teamEntries,
    isScenario,
    currency,
    days,
    scope,
    names,
    t,
  ]);

  const labelKeys = breakdownLabelKeys(scope);
  const seriesKind = t(
    cost.split === "model" ? "model_usage.series.model" : labelKeys.series,
  );
  const chartTitle = mixedLines
    ? t("billing_cost.chart.titleMixed", { currency: currency ?? "" })
    : t(
        isSingleDay
          ? "billing_cost.chart.titleDay"
          : "billing_cost.chart.title",
        { kind: seriesKind, currency: currency ?? "" },
      );

  const { trail, heading } = useScopeHeading(t("billing_cost.title"), scope, {
    canReadAllGroups,
    nodesByName,
    nodesById,
    teamsByName,
  });

  const scopeKey = JSON.stringify([range, model, scope, currency]);
  const detailDimension = costDetailDimension(scope);
  const detailQuery = { ...cost.base, dimension: detailDimension };

  const runExport = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await fetchCostExport(detailQuery);
      saveBlob(blob, filename);
    } catch (error) {
      toast.error(t("billing_cost.export.failed"), {
        description: billingErrorMessage(t, error, "billing_cost.loadFailed"),
      });
    } finally {
      setExporting(false);
    }
  };

  const describe = (covered: CostEntry[]) => {
    const tokens = formatTokens(covered.reduce((sum, e) => sum + e.tokens, 0));
    const amounts = coveredAmounts(covered, currency);
    if (amounts.length === 0) {
      return t("billing_cost.noAmount", { tokens });
    }
    return t("billing_cost.amountAndTokens", {
      amount: amounts
        .map((a) => `${formatChartAmount(a.value)} ${a.currency}`)
        .join(", "),
      tokens,
    });
  };

  const tabLabel: Record<UsageTab, string> = {
    overview: t("model_usage.tabs.overview"),
    breakdown: labelKeys.tab ? t(labelKeys.tab) : "",
    team: t("model_usage.tabs.teams"),
    apiKey: t("model_usage.tabs.apiKeys"),
    applications: t("model_usage.tabs.applications"),
    detail: t("model_usage.tabs.detail"),
  };

  const table = (
    nameHeader: string,
    rows: CostEntry[],
    loading: boolean,
    key: string,
  ) => (
    <CostTable
      nameHeader={nameHeader}
      rows={rows}
      resetKey={`${scopeKey}|${key}`}
      total={shownTotal}
      currency={currency}
      loading={loading}
      onOpen={changeScope}
    />
  );

  const { empty: noUsage, lastUsageDate: lastUsage } = emptyRange(
    cost.models.data,
  );
  const loading = !ready || cost.main.isLoading;

  const panels = noUsage ? (
    <Card>
      <EmptyState variant="page" className="space-y-2" data-testid="cost-empty">
        <div>{t("billing_cost.empty.title")}</div>
        <div className="text-xs">
          {lastUsage
            ? t("billing_cost.empty.lastUsage", { date: lastUsage })
            : t("billing_cost.empty.noUsage")}
        </div>
        {lastUsage && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              changeRange(trailingCostRange(lastUsage, DEFAULT_RANGE_DAYS))
            }
          >
            {t("billing_cost.empty.showLast", { date: lastUsage })}
          </Button>
        )}
      </EmptyState>
    </Card>
  ) : (
    <>
      {total ? (
        <CostSummary
          total={total}
          previous={cost.previous.data?.total}
          pricesPath={unpricedPricesPath(workspace)}
        />
      ) : (
        <Skeleton className="h-[100px] w-full" />
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <UsageChart
          series={chart.series}
          trendData={chart.points}
          dayCategories={isSingleDay ? chart.series : []}
          isSingleDay={isSingleDay}
          seriesLabel={seriesKind}
          title={chartTitle}
          hint={barHint ? t("model_usage.trend.barHint") : undefined}
          overlapping={chart.overlapping}
          chartType={chartType}
          onChartTypeChange={setChartType}
          metric="tokens"
          values={{ format: money, formatTick: formatAmountTick }}
          controls={
            currencies.length > 1 && currency ? (
              <SegmentedControl
                ariaLabel={t("billing_cost.chart.currency")}
                className="flex-nowrap"
                value={currency}
                items={currencies.map((c) => ({ value: c, label: c }))}
                onValueChange={(next) => {
                  setCurrency(next);
                  setHidden(new Set());
                }}
              />
            ) : null
          }
          emptyText={t("billing_cost.chart.empty")}
          hidden={hidden}
          onToggleSeries={(key) =>
            setHidden((previous) => {
              const next = new Set(previous);
              if (!next.delete(key)) next.add(key);
              return next;
            })
          }
          isLoading={loading || cost.teamLinesLoading}
          backLabel={backLabel}
          onPickDay={pickDay}
          onResetRange={resetRange}
        />
        <ModelShare
          title={t("billing_cost.models.title")}
          models={models}
          total={modelTotal}
          selected={model}
          onSelect={(next) => updateView({ model: next })}
          describe={(m) => describe([m])}
          emptyText={t("billing_cost.table.empty")}
        />
      </div>

      <Card className="overflow-hidden">
        <Tabs value={tab} onValueChange={(v) => setTab(v as UsageTab)}>
          <div className="border-b border-[var(--nt-stroke-neutral-trans-2)] px-3 py-2">
            <TabsList>
              {tabs.map((value) => (
                <TabsTrigger key={value} value={value}>
                  {tabLabel[value]}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value="overview" className="mt-0">
            <UsageScopeOverview
              departments={departmentRows}
              teams={plainTeams}
              scenarios={scenarios}
              total={shownTotal}
              teamsLoading={cost.teams.isLoading}
              noTeams={
                ![...teamsByName.values()].some((x) => !isProjectTeam(x))
              }
              noScenarios={![...teamsByName.values()].some(isProjectTeam)}
              onOpen={changeScope}
              onViewDepartments={() => setTab("breakdown")}
              onViewTeams={() => setTab("team")}
              describe={describe}
              overlapHint={false}
              emptyText={t("billing_cost.table.empty")}
            />
          </TabsContent>
          <TabsContent value="breakdown" className="mt-0">
            {table(
              labelKeys.column ? t(labelKeys.column) : "",
              departmentRows,
              loading,
              "breakdown",
            )}
          </TabsContent>
          <TabsContent value="team" className="mt-0">
            <p className="px-4 pt-3 text-xs text-muted-foreground">
              {t("billing_cost.teamHint")}
            </p>
            {table(
              t("model_usage.group.kinds.Team"),
              plainTeams,
              cost.teams.isLoading,
              "team",
            )}
            <div className="border-t border-[var(--nt-stroke-neutral-trans-2)]">
              {table(
                t("billing_cost.table.scenario"),
                scenarios,
                cost.teams.isLoading,
                "scenario",
              )}
            </div>
          </TabsContent>
          <TabsContent value="applications" className="mt-0">
            {table(
              t("model_usage.group.kinds.ServiceAccount"),
              applicationEntries,
              cost.applications.isLoading,
              "applications",
            )}
          </TabsContent>
          <TabsContent value="detail" className="mt-0 p-3">
            {ready ? (
              <CostDetail query={detailQuery} showWorkspace={!concrete} />
            ) : (
              <Skeleton className="h-16 w-full" />
            )}
          </TabsContent>
        </Tabs>
      </Card>
    </>
  );

  const content = (
    <div className="min-w-0 space-y-4">
      <ScopeBreadcrumb trail={trail} onScopeChange={changeScope} />
      {cost.error ? (
        <div className="text-sm text-destructive">
          {billingErrorMessage(t, cost.error, "billing_cost.loadFailed")}
        </div>
      ) : null}
      {panels}
    </div>
  );

  // The same scope, range and model on the Model Usage page.
  const usagePath = `/${encodeURIComponent(workspace)}/model-usage?${writeUsageView(
    new URLSearchParams(),
    { scope, range, model },
  )}`;
  const modelNames = models.map((m) => m.key).filter(Boolean);

  return (
    <ListPage
      title={<ScopeTitle heading={heading} />}
      canCreate={false}
      breadcrumb={false}
      extra={
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={usagePath}>
              <BarChart3 className="size-4" />
              {t("billing_cost.viewUsage")}
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={cost.refetch}
            disabled={!ready || cost.isFetching}
          >
            <RefreshCw
              className={cn("size-4", cost.isFetching && "animate-spin")}
            />
            {t("billing_cost.refresh")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={runExport}
            disabled={!ready || exporting}
          >
            {exporting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            {exporting
              ? t("billing_cost.export.exporting")
              : t("billing_cost.export.button")}
          </Button>
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2 [&>button]:h-8 [&_[role=combobox]]:h-8">
        <DateRangePicker className="h-8" value={range} onChange={changeRange} />
        <Select
          value={model || ALL_MODELS}
          onValueChange={(v) =>
            updateView({ model: v === ALL_MODELS ? "" : v })
          }
        >
          <SelectTrigger
            className="w-[220px]"
            aria-label={t("model_usage.filters.model")}
            data-testid="cost-model-filter"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_MODELS}>
              {t("model_usage.filters.allModels")}
            </SelectItem>
            {[
              ...modelNames,
              ...(model && !modelNames.includes(model) ? [model] : []),
            ].map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ScopeLayout
        hasScopes={hasScopes}
        roots={roots}
        nodesByName={nodesByName}
        nodesById={nodesById}
        scope={scope}
        canReadPlatform={canReadAllGroups}
        loading={access.orgLoading || access.teamsLoading}
        teams={teamList}
        onScopeChange={changeScope}
      >
        {content}
      </ScopeLayout>
    </ListPage>
  );
};
