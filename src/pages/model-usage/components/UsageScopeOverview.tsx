import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/foundation/lib/i18n";
import { MetricBar, type MetricBarSeries } from "@/foundation/role/MetricBar";
import { formatTokens } from "@/foundation/role/unit";
import type { UsageScope } from "@/pages/model-usage/lib/usage-scope";
import {
  formatShare,
  shareOf,
  type UsageSeries,
} from "@/pages/model-usage/lib/usage-series";

/** How many entries a block lists before the rest folds into one row. */
const TOP_N = 8;

// The Organization page's Teams and scenarios tab.
const ORGANIZATION_TEAMS = "/organization?tab=teams";

export type OverviewRow = UsageSeries & { target: UsageScope | null };

type BlockProps<R extends OverviewRow> = {
  testId: string;
  title: string;
  hint?: string;
  rows: R[];
  total: number;
  series: MetricBarSeries;
  loading: boolean;
  /** Set when none exists at all, rather than none with usage. */
  noneYet?: string;
  onOpen: (target: UsageScope) => void;
  onViewAll: () => void;
  /** The line under a bar, for the rows it stands for. */
  describe?: (rows: R[]) => string;
  emptyText?: string;
};

function Block<R extends OverviewRow>({
  testId,
  title,
  hint,
  rows,
  total,
  series,
  loading,
  noneYet,
  onOpen,
  onViewAll,
  describe,
  emptyText,
}: BlockProps<R>) {
  const { t } = useTranslation();
  const shown = rows.slice(0, TOP_N);
  const rest = rows.slice(TOP_N);
  const restTotal = rest.reduce((sum, r) => sum + r.total, 0);
  const line = (covered: R[]) =>
    describe
      ? describe(covered)
      : t("model_usage.modelShare.tokensAndRequests", {
          tokens: formatTokens(covered.reduce((sum, r) => sum + r.total, 0)),
          requests: covered
            .reduce((sum, r) => sum + (r.requests ?? 0), 0)
            .toLocaleString(),
        });
  return (
    <Card className="flex min-w-0 flex-col p-4" data-testid={testId}>
      <div className="text-sm font-medium">{title}</div>
      <div className="mb-3 min-h-4 text-xs text-muted-foreground">{hint}</div>
      {rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8 text-sm text-muted-foreground">
          {loading ? (
            "…"
          ) : noneYet ? (
            <div className="space-y-2 text-center">
              <p>{noneYet}</p>
              <Link
                className="text-xs text-primary hover:underline"
                to={ORGANIZATION_TEAMS}
              >
                {t("model_usage.overview.goToTeams")}
              </Link>
            </div>
          ) : (
            (emptyText ?? t("model_usage.empty"))
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {shown.map((row) => {
            const body = (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate">{row.name}</span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {formatShare(row.total, total)}
                  </span>
                </div>
                <MetricBar
                  className="mt-1"
                  size="sm"
                  shape="rounded"
                  series={series}
                  value={shareOf(row.total, total)}
                />
                <div className="mt-1 font-mono text-xs text-muted-foreground">
                  {line([row])}
                </div>
              </>
            );
            return (
              <li key={row.key}>
                {row.target ? (
                  <button
                    type="button"
                    className="w-full rounded-md px-1.5 py-1 text-left text-sm hover:bg-muted"
                    onClick={() => row.target && onOpen(row.target)}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="w-full px-1.5 py-1 text-sm">{body}</div>
                )}
              </li>
            );
          })}
          {rest.length > 0 ? (
            <li className="px-1.5 py-1 text-sm" data-testid={`${testId}-rest`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-muted-foreground">
                  {t("model_usage.overview.others", { n: rest.length })}
                </span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  {formatShare(restTotal, total)}
                </span>
              </div>
              <div className="mt-1 font-mono text-xs text-muted-foreground">
                {line(rest)}
              </div>
            </li>
          ) : null}
        </ul>
      )}
      {rest.length > 0 ? (
        <button
          type="button"
          className="mt-3 self-start text-xs text-primary hover:underline"
          onClick={onViewAll}
        >
          {t("model_usage.overview.viewAll")}
        </button>
      ) : null}
    </Card>
  );
}

/**
 * The platform at a glance: who used it, by department, Team and scenario,
 * each ranked with its share of the platform's total. Picking an entry
 * scopes the page to it.
 */
export function UsageScopeOverview<R extends OverviewRow>({
  departments,
  teams,
  scenarios,
  total,
  teamsLoading,
  noTeams,
  noScenarios,
  onOpen,
  onViewDepartments,
  onViewTeams,
  describe,
  overlapHint = true,
  emptyText,
}: {
  departments: R[];
  teams: R[];
  scenarios: R[];
  total: number;
  teamsLoading: boolean;
  noTeams: boolean;
  noScenarios: boolean;
  onOpen: (target: UsageScope) => void;
  onViewDepartments: () => void;
  onViewTeams: () => void;
  describe?: (rows: R[]) => string;
  /** Whether the Team and scenario blocks say their shares overlap. */
  overlapHint?: boolean;
  emptyText?: string;
}) {
  const { t } = useTranslation();
  const hint = overlapHint ? t("model_usage.overview.overlapHint") : undefined;
  const shared = { total, onOpen, describe, emptyText };
  return (
    <div
      className="grid gap-4 p-4 lg:grid-cols-3"
      data-testid="usage-scope-overview"
    >
      <Block
        testId="usage-overview-departments"
        title={t("model_usage.overview.departments")}
        rows={departments}
        series="blue"
        loading={false}
        {...shared}
        onViewAll={onViewDepartments}
      />
      <Block
        testId="usage-overview-teams"
        title={t("model_usage.overview.teams")}
        hint={hint}
        rows={teams}
        series="teal"
        loading={teamsLoading}
        noneYet={noTeams ? t("model_usage.overview.noTeams") : undefined}
        onViewAll={onViewTeams}
        {...shared}
      />
      <Block
        testId="usage-overview-scenarios"
        title={t("model_usage.overview.scenarios")}
        hint={hint}
        rows={scenarios}
        series="violet"
        loading={teamsLoading}
        noneYet={
          noScenarios ? t("model_usage.overview.noScenarios") : undefined
        }
        onViewAll={onViewTeams}
        {...shared}
      />
    </div>
  );
}
