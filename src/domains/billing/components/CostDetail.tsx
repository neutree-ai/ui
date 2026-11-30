import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { EndpointKindBadge } from "@/domains/billing/components/EndpointKindBadge";
import { PriceSummary } from "@/domains/billing/components/PriceSummary";
import { TargetStatusBadge } from "@/domains/billing/components/TargetStatusBadge";
import { useCostDetail } from "@/domains/billing/hooks/use-cost";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import {
  costDetailRowView,
  formatCount,
} from "@/domains/billing/lib/cost-display";
import type { CostQuery } from "@/domains/billing/lib/cost-query";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { EmptyValue } from "@/foundation/type/EmptyValue";

/**
 * The detail of a query: one row per day and target (and key, when the query
 * has a dimension), a page at a time.
 */
export const CostDetail = ({
  query,
  showWorkspace,
}: {
  query: CostQuery;
  /** The query reads every workspace, so rows say which. */
  showWorkspace: boolean;
}) => {
  const { t } = useTranslation();
  const {
    rows,
    isLoading,
    error,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useCostDetail(query);
  const dimension = query.dimension;

  if (isLoading) return <Skeleton className="h-16 w-full" />;
  if (error && !rows.length) {
    return (
      <EmptyState className="space-y-3">
        <div>{billingErrorMessage(t, error, "billing_cost.detail.failed")}</div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => refetch()}
        >
          {t("billing_cost.retry")}
        </Button>
      </EmptyState>
    );
  }
  if (!rows.length) {
    return <EmptyState>{t("billing_cost.detail.empty")}</EmptyState>;
  }

  const head = (key: string, numeric = false) => (
    <TableHead
      key={key}
      className={numeric ? "whitespace-nowrap text-right" : "whitespace-nowrap"}
    >
      {t(`billing_cost.detail.columns.${key}`)}
    </TableHead>
  );
  const num = (text: string) => (
    <TableCell className="text-right font-mono text-xs tabular-nums">
      {text}
    </TableCell>
  );

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-md border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              {head("date")}
              {showWorkspace && head("workspace")}
              {dimension && (
                <TableHead className="whitespace-nowrap">
                  {t(`billing_cost.dimensions.${dimension}`)}
                </TableHead>
              )}
              {head("target")}
              {head("tokens", true)}
              {head("inputTokens", true)}
              {head("cacheTokens", true)}
              {head("outputTokens", true)}
              {head("price")}
              {head("inputAmount", true)}
              {head("cacheAmount", true)}
              {head("outputAmount", true)}
              {head("amount", true)}
              {head("status")}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((detail) => {
              const row = costDetailRowView(t, dimension, detail);
              return (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {row.date}
                  </TableCell>
                  {showWorkspace && (
                    <TableCell className="whitespace-nowrap">
                      {row.workspace}
                    </TableCell>
                  )}
                  {row.dimKey !== null && (
                    <TableCell className="whitespace-nowrap">
                      {row.dimKey}
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      {row.external && <EndpointKindBadge kind="external" />}
                      <span>{row.endpoint}</span>
                      <span className="text-muted-foreground">/</span>
                      {row.model ?? <EmptyValue />}
                    </div>
                  </TableCell>
                  {num(row.tokens)}
                  {num(row.inputTokens)}
                  {num(row.cacheTokens)}
                  {num(row.outputTokens)}
                  <TableCell className="min-w-[220px] text-xs">
                    {row.price ? (
                      <div className="space-y-0.5">
                        <PriceSummary price={row.price} />
                        <div className="text-muted-foreground">
                          {t("billing_cost.detail.priceVersion", {
                            seq: row.priceSeq,
                            date: row.priceFrom,
                          })}
                        </div>
                      </div>
                    ) : (
                      <EmptyValue />
                    )}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    <CostAmount value={row.inputAmount} />
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    <CostAmount value={row.cacheAmount} />
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    <CostAmount value={row.outputAmount} />
                  </TableCell>
                  <TableCell className="text-right text-xs font-medium">
                    <CostAmount value={row.amount} currency={row.currency} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <TargetStatusBadge status={row.status} />
                      {row.degradedFlag && (
                        <Badge
                          variant="outline"
                          className="whitespace-nowrap"
                          title={t("billing_cost.degradedHint")}
                        >
                          {t("billing_cost.detail.degraded", {
                            rows: row.degradedFlag,
                          })}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
        <span>
          {t("billing_cost.detail.loaded", { n: formatCount(rows.length) })}
        </span>
        {error ? (
          <>
            <span className="text-destructive">
              {billingErrorMessage(t, error, "billing_cost.detail.failed")}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fetchNextPage()}
            >
              {t("billing_cost.retry")}
            </Button>
          </>
        ) : hasNextPage ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {isFetchingNextPage && <Loader2 className="size-4 animate-spin" />}
            {t("billing_cost.detail.loadMore")}
          </Button>
        ) : (
          <span>{t("billing_cost.detail.allLoaded")}</span>
        )}
      </div>
    </div>
  );
};
