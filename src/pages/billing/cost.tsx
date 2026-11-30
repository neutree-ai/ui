import { useParsed } from "@refinedev/core";
import {
  ChevronRight,
  Download,
  Loader2,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CostAmount } from "@/domains/billing/components/CostAmount";
import { CostDetail } from "@/domains/billing/components/CostDetail";
import { CostScopeNote } from "@/domains/billing/components/CostScopeNote";
import { CostSummaryCards } from "@/domains/billing/components/CostSummaryCards";
import { EndpointKindBadge } from "@/domains/billing/components/EndpointKindBadge";
import { useServerToday } from "@/domains/billing/hooks/use-billing";
import { useCostSummary } from "@/domains/billing/hooks/use-cost";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import {
  currenciesOf,
  formatShare,
  rowShares,
} from "@/domains/billing/lib/cost-amount";
import {
  costSummaryRowView,
  costTotalsView,
  emptyRange,
  showsShare,
  sortCostRows,
} from "@/domains/billing/lib/cost-display";
import { fetchCostExport, saveBlob } from "@/domains/billing/lib/cost-export";
import {
  type CostKey,
  type CostView,
  costQuery,
  drillInto,
  drillOut,
  readCostView,
  trailingCostRange,
  unpricedPricesPath,
  visibleDimensions,
  writeCostView,
} from "@/domains/billing/lib/cost-query";
import { useReadableUsageTeams } from "@/domains/organization/hooks/use-organization";
import {
  useHasGlobalPermission,
  useHasPermission,
} from "@/foundation/hooks/use-has-permission";
import { isValidWorkspace } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { DateRangePicker } from "@/foundation/role/DateRangePicker";
import { MetricBar } from "@/foundation/role/MetricBar";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

type CostRowView = ReturnType<typeof costSummaryRowView>;

/** The page view in the URL; a drill-down is a history entry of its own. */
const useCostView = (visible: ReturnType<typeof visibleDimensions>) => {
  const [params, setParams] = useSearchParams();
  const view = useMemo(() => readCostView(params, visible), [params, visible]);
  const update = (change: Partial<CostView>) =>
    setParams((previous) => writeCostView(previous, change), {
      replace: !("drill" in change),
    });
  return [view, update] as const;
};

export const BillingCostList = () => {
  const { t } = useTranslation();
  const { params } = useParsed();
  const workspace = (params?.workspace as string) ?? "";
  const concrete = isValidWorkspace(workspace);

  // Who reads which usage decides the dimensions, as in the usage center.
  const allGroups = useHasGlobalPermission("workspace:usage-read");
  const subtree = useHasPermission("org_unit:usage-read");
  const teams = useReadableUsageTeams();
  const readsGroups = allGroups.allowed === true || subtree.allowed === true;
  const readsTeams = teams.list.length > 0;
  const visible = useMemo(
    () => visibleDimensions({ groups: readsGroups, teams: readsTeams }),
    [readsGroups, readsTeams],
  );
  const scopeLoading =
    allGroups.isLoading || subtree.isLoading || teams.isLoading;

  const { today, isLoading: todayLoading } = useServerToday();
  const [view, update] = useCostView(visible);
  const range = view.range ?? trailingCostRange(today);
  const base = {
    workspace: concrete ? workspace : undefined,
    from: range.start,
    to: range.end,
  };
  const drillKeys: CostKey[] = view.drill ? [view.drill] : [];
  const query = costQuery(base, view.dimension, drillKeys);
  const ready = !todayLoading && !scopeLoading;
  const summary = useCostSummary(ready ? query : null);

  const [openRows, setOpenRows] = useState<Set<string>>(() => new Set());
  const [allOpen, setAllOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Expanded details belong to one query.
  const queryId = JSON.stringify(query);
  const [openFor, setOpenFor] = useState(queryId);
  if (openFor !== queryId) {
    setOpenFor(queryId);
    setOpenRows(new Set());
    setAllOpen(false);
  }

  const dimName = (dim: string) => t(`billing_cost.dimensions.${dim}`);
  const data = summary.data;
  const total = data?.total;
  const totals = total ? costTotalsView(total) : null;
  const currencies = totals ? currenciesOf(totals.amounts) : [];
  const rows = data
    ? sortCostRows(view.dimension, data.rows).map((row) =>
        costSummaryRowView(t, view.dimension, row),
      )
    : [];
  const empty = data ? emptyRange(data) : null;
  const share = showsShare(view.dimension);
  const pricesPath = unpricedPricesPath(workspace);
  const columns = 6 + Math.max(currencies.length, 1) + (share ? 1 : 0);

  const runExport = async () => {
    if (!query) return;
    setExporting(true);
    try {
      const { blob, filename } = await fetchCostExport(query);
      saveBlob(blob, filename);
    } catch (error) {
      toast.error(t("billing_cost.export.failed"), {
        description: billingErrorMessage(t, error, "billing_cost.loadFailed"),
      });
    } finally {
      setExporting(false);
    }
  };

  const toggleRow = (key: string) =>
    setOpenRows((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const keyCell = (row: CostRowView) => {
    const content = (
      <span className="flex items-center gap-1.5">
        {row.external && <EndpointKindBadge kind="external" />}
        <span className="truncate">{row.label}</span>
      </span>
    );
    // A drill-down narrows one key; the routes take no second one.
    if (view.drill) return content;
    return (
      <button
        type="button"
        className="group flex max-w-full items-center gap-1 text-left text-primary hover:underline"
        title={t("billing_cost.table.drill")}
        onClick={() => {
          setOpenRows(new Set());
          update(drillInto(view, row.key, row.label));
        }}
      >
        {content}
        <ChevronRight className="size-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
      </button>
    );
  };

  const shareCell = (row: CostRowView) => {
    const shares = total
      ? rowShares(row.amounts, total.amounts, currencies)
      : [];
    if (!shares.length) return <EmptyValue />;
    if (currencies.length === 1) {
      return (
        <div className="flex items-center gap-2">
          <MetricBar
            className="w-16"
            size="sm"
            shape="rounded"
            value={shares[0].value * 100}
          />
          <span className="font-mono text-xs">
            {formatShare(shares[0].value)}
          </span>
        </div>
      );
    }
    // Several currencies: a share per currency the row has, never mixed.
    return (
      <div className="space-y-0.5 font-mono text-xs">
        {shares.map(({ currency, value }) => (
          <div key={currency}>
            {currency} {formatShare(value)}
          </div>
        ))}
      </div>
    );
  };

  const flags = (row: CostRowView) => (
    <div className="flex flex-wrap gap-1">
      {row.unpricedFlag && (
        <Badge variant="outline" className="whitespace-nowrap">
          {t("billing_cost.table.unpriced", {
            tokens: row.unpricedFlag,
          })}
        </Badge>
      )}
      {row.degradedFlag && (
        <Badge
          variant="outline"
          className="whitespace-nowrap"
          title={t("billing_cost.degradedHint")}
        >
          {t("billing_cost.table.degraded", {
            rows: row.degradedFlag,
          })}
        </Badge>
      )}
      {row.notMetered && (
        <Badge variant="secondary" className="whitespace-nowrap">
          {t("billing_cost.table.notMetered")}
        </Badge>
      )}
    </div>
  );

  const body = () => {
    if (!data && (summary.isLoading || !ready)) {
      return Array.from({ length: 4 }, (_, i) => (
        <TableRow key={i}>
          <TableCell colSpan={columns}>
            <Skeleton className="h-5 w-full" />
          </TableCell>
        </TableRow>
      ));
    }
    if (summary.error) {
      return (
        <TableRow>
          <TableCell colSpan={columns}>
            <EmptyState variant="page" className="space-y-3">
              <div>
                {billingErrorMessage(
                  t,
                  summary.error,
                  "billing_cost.loadFailed",
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => summary.refetch()}
              >
                {t("billing_cost.retry")}
              </Button>
            </EmptyState>
          </TableCell>
        </TableRow>
      );
    }
    if (!data || empty?.empty) {
      const last = empty?.lastUsageDate ?? null;
      return (
        <TableRow>
          <TableCell colSpan={columns}>
            <EmptyState
              variant="page"
              className="space-y-2"
              data-testid="cost-empty"
            >
              <div>{t("billing_cost.empty.title")}</div>
              <div className="text-xs">
                {last
                  ? t("billing_cost.empty.lastUsage", { date: last })
                  : t("billing_cost.empty.noUsage")}
              </div>
              {last && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => update({ range: trailingCostRange(last) })}
                >
                  {t("billing_cost.empty.showLast", { date: last })}
                </Button>
              )}
            </EmptyState>
          </TableCell>
        </TableRow>
      );
    }
    return rows.map((row) => {
      const open = openRows.has(row.key);
      const rowQuery = costQuery(base, undefined, [
        ...drillKeys,
        { dim: view.dimension, key: row.key },
      ]);
      return (
        <Fragment key={row.key}>
          <TableRow>
            <TableCell className="max-w-[280px]">{keyCell(row)}</TableCell>
            {currencies.length ? (
              currencies.map((currency) => (
                <TableCell key={currency} className="text-right">
                  <CostAmount value={row.amounts[currency]} />
                </TableCell>
              ))
            ) : (
              <TableCell className="text-right">
                <EmptyValue />
              </TableCell>
            )}
            {share && <TableCell>{shareCell(row)}</TableCell>}
            <TableCell className="text-right font-mono text-xs">
              {row.tokens}
            </TableCell>
            <TableCell className="text-right font-mono text-xs">
              {row.ledgerRows}
            </TableCell>
            <TableCell>{flags(row)}</TableCell>
            <TableCell className="text-right">
              <Button
                type="button"
                size="sm"
                variant="link"
                aria-expanded={open}
                disabled={!rowQuery}
                title={rowQuery ? undefined : t("billing_cost.table.noDetail")}
                onClick={() => toggleRow(row.key)}
              >
                {open
                  ? t("billing_cost.table.hideDetail")
                  : t("billing_cost.table.detail")}
              </Button>
            </TableCell>
          </TableRow>
          {open && rowQuery && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columns} className="bg-muted/30">
                {/* Zero intrinsic width: the detail scrolls inside the row instead of widening the table. */}
                <div className="w-0 min-w-full">
                  <CostDetail query={rowQuery} showWorkspace={!concrete} />
                </div>
              </TableCell>
            </TableRow>
          )}
        </Fragment>
      );
    });
  };

  const banner = totals && (totals.unpricedFlag || totals.degradedFlag);

  return (
    <ListPage
      resource="billing_cost"
      canCreate={false}
      hint={t("billing_cost.hint")}
      extra={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => summary.refetch()}
            disabled={!query || summary.isFetching}
          >
            <RefreshCw
              className={cn("size-4", summary.isFetching && "animate-spin")}
            />
            {t("billing_cost.refresh")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={runExport}
            disabled={!query || exporting}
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
      <div className="space-y-4">
        {view.drill && (
          <div className="space-y-1">
            <Breadcrumb aria-label={t("billing_cost.drill.trail")}>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <button
                      type="button"
                      onClick={() => update(drillOut(view))}
                    >
                      {t("billing_cost.drill.back", {
                        dimension: dimName(view.drill.dim),
                      })}
                    </button>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="font-medium text-foreground">
                    {t("billing_cost.drill.current", {
                      dimension: dimName(view.drill.dim),
                      key: view.drill.label,
                    })}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <p className="text-xs text-muted-foreground">
              {t("billing_cost.drill.hint", {
                dimension: dimName(view.drill.dim),
                by: dimName(view.dimension),
              })}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <DateRangePicker
            className="h-8"
            value={range}
            onChange={(next) => update({ range: next })}
          />
          <SegmentedControl
            ariaLabel={t("billing_cost.dimension")}
            value={view.dimension}
            onValueChange={(dimension) => update({ dimension })}
            items={visible
              .filter((dim) => dim !== view.drill?.dim)
              .map((dim) => ({ value: dim, label: dimName(dim) }))}
          />
          <span className="grow" />
          <CostScopeNote />
        </div>

        {total ? (
          <CostSummaryCards total={total} pricesPath={pricesPath} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[92px] w-full" />
            ))}
          </div>
        )}

        {banner && (
          <Alert variant="warning">
            <TriangleAlert className="size-4" />
            <AlertDescription>
              {[
                totals.unpricedFlag &&
                  t("billing_cost.banner.unpriced", {
                    tokens: totals.unpricedFlag,
                  }),
                totals.degradedFlag &&
                  t("billing_cost.banner.degraded", {
                    rows: totals.degradedFlag,
                  }),
              ]
                .filter(Boolean)
                .join(" ")}
              {totals.unpricedFlag && (
                <Link to={pricesPath} className="ml-1 font-medium underline">
                  {t("billing_cost.summary.setPrices")}
                </Link>
              )}
            </AlertDescription>
          </Alert>
        )}

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--nt-stroke-neutral-trans-2)] px-4 py-2">
            <span className="text-sm font-medium">
              {t("billing_cost.table.title", {
                dimension: dimName(view.dimension),
              })}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={allOpen}
              disabled={!query || !rows.length}
              onClick={() => setAllOpen((open) => !open)}
            >
              {allOpen
                ? t("billing_cost.table.hideAllDetail")
                : t("billing_cost.table.allDetail")}
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{dimName(view.dimension)}</TableHead>
                {currencies.length ? (
                  currencies.map((currency) => (
                    <TableHead key={currency} className="text-right">
                      {t("billing_cost.table.amountIn", { currency })}
                    </TableHead>
                  ))
                ) : (
                  <TableHead className="text-right">
                    {t("billing_cost.table.amount")}
                  </TableHead>
                )}
                {share && (
                  <TableHead className="w-[150px]">
                    {t("billing_cost.table.share")}
                  </TableHead>
                )}
                <TableHead className="text-right">
                  {t("billing_cost.table.tokens")}
                </TableHead>
                <TableHead className="text-right">
                  {t("billing_cost.table.ledgerRows")}
                </TableHead>
                <TableHead>{t("billing_cost.table.flags")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>{body()}</TableBody>
          </Table>
        </Card>

        {allOpen && query && (
          <Card className="space-y-2 p-4">
            <div className="text-sm font-medium">
              {t("billing_cost.detail.title")}
            </div>
            <CostDetail query={query} showWorkspace={!concrete} />
          </Card>
        )}

        <p className="text-xs text-muted-foreground">
          {t("billing_cost.amountNote")}
        </p>
      </div>
    </ListPage>
  );
};
