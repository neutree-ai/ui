import { ChevronRight } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CostAmountLines } from "@/domains/billing/components/CostAmount";
import { currenciesOf } from "@/domains/billing/lib/cost-amount";
import { formatCount } from "@/domains/billing/lib/cost-display";
import { ApiKeyLabel } from "@/foundation/api-key-reference/ApiKeyLabel";
import { useTranslation } from "@/foundation/lib/i18n";
import { MetricBar } from "@/foundation/role/MetricBar";
import { formatTokens } from "@/foundation/role/unit";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import {
  CARD_PAGE_SIZE,
  TablePager,
  usePagedRows,
} from "@/pages/model-usage/components/UsageTables";
import type { CostEntry } from "@/pages/model-usage/lib/cost-scope";
import type { UsageScope } from "@/pages/model-usage/lib/usage-scope";
import { formatShare, shareOf } from "@/pages/model-usage/lib/usage-series";

/**
 * Cost per entry (department, user, Team or application) with its share of
 * `total`, the scope's cost in the shown currency. An entry with a target
 * opens it.
 */
export function CostTable({
  nameHeader,
  rows,
  resetKey,
  total,
  currency,
  loading,
  onOpen,
}: {
  nameHeader: string;
  rows: CostEntry[];
  resetKey: string;
  total: number;
  currency: string | undefined;
  loading: boolean;
  onOpen: (target: UsageScope) => void;
}) {
  const { t } = useTranslation();
  const { page, pageCount, setPage, pagedRows } = usePagedRows(
    rows,
    resetKey,
    CARD_PAGE_SIZE,
  );

  // Why an entry's cost is not all of its tokens.
  const uncounted = (row: CostEntry) =>
    [
      row.unpricedTokens > 0 &&
        t("billing_cost.table.unpriced", {
          tokens: formatCount(row.unpricedTokens),
        }),
      row.notMeteredTokens > 0 &&
        t("billing_cost.table.notMetered", {
          tokens: formatCount(row.notMeteredTokens),
        }),
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{nameHeader}</TableHead>
            <TableHead className="w-[180px] text-right">
              {t("billing_cost.table.cost")}
            </TableHead>
            <TableHead className="w-[170px]">
              {currency
                ? t("billing_cost.table.shareIn", { currency })
                : t("model_usage.share")}
            </TableHead>
            <TableHead className="w-[130px] text-right">
              {t("billing_cost.table.tokens")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={4}
                className="py-8 text-center text-muted-foreground"
              >
                {loading ? "…" : t("billing_cost.table.empty")}
              </TableCell>
            </TableRow>
          ) : (
            pagedRows.map((row) => {
              const label = (
                <ApiKeyLabel
                  name={row.name}
                  displayName={row.name}
                  description={row.description}
                />
              );
              const { target } = row;
              return (
                <TableRow key={row.key}>
                  <TableCell className="max-w-[280px]">
                    {target ? (
                      <button
                        type="button"
                        className="group flex max-w-full items-center gap-1 text-left text-primary hover:underline"
                        onClick={() => onOpen(target)}
                      >
                        {label}
                        <ChevronRight className="size-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
                      </button>
                    ) : (
                      label
                    )}
                  </TableCell>
                  <TableCell
                    className="text-right text-sm"
                    title={uncounted(row)}
                  >
                    <CostAmountLines
                      amounts={row.amounts}
                      currencies={currenciesOf(row.amounts)}
                    />
                  </TableCell>
                  <TableCell>
                    {total > 0 ? (
                      <div className="flex items-center gap-2">
                        <MetricBar
                          className="w-16"
                          size="sm"
                          shape="rounded"
                          value={shareOf(row.total, total)}
                        />
                        <span className="font-mono text-xs">
                          {formatShare(row.total, total)}
                        </span>
                      </div>
                    ) : (
                      <EmptyValue />
                    )}
                  </TableCell>
                  <TableCell
                    className="text-right font-mono text-xs"
                    title={formatCount(row.tokens)}
                  >
                    {formatTokens(row.tokens)}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
      <TablePager
        page={page}
        pageCount={pageCount}
        pageSize={CARD_PAGE_SIZE}
        total={rows.length}
        onPageChange={setPage}
      />
    </>
  );
}
