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
import { usePriceVersions } from "@/domains/billing/hooks/use-billing";
import { versionRowView } from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import type { BillingTarget } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import Timestamp from "@/foundation/role/Timestamp";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { PriceSummary } from "./PriceSummary";

/** A target's versions, newest first, with the one in force highlighted. */
export const PriceHistory = ({
  target,
  showTitle = true,
}: {
  target: BillingTarget;
  showTitle?: boolean;
}) => {
  const { t } = useTranslation();
  const { data, isLoading, error, refetch } = usePriceVersions(target);
  const rows = (data ?? []).map(versionRowView);

  return (
    <div className="space-y-2 px-2 py-3">
      {showTitle && (
        <span className="text-sm font-medium">
          {t("billing_prices.history.title")}
        </span>
      )}
      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : error ? (
        <EmptyState className="space-y-2">
          <div>
            {billingErrorMessage(t, error, "billing_prices.loadFailed")}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
          >
            {t("billing_prices.retry")}
          </Button>
        </EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState variant="inline">
          {t("billing_prices.history.empty")}
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("billing_prices.history.version")}</TableHead>
              <TableHead>{t("billing_prices.history.effectiveFrom")}</TableHead>
              <TableHead>{t("billing_prices.history.price")}</TableHead>
              <TableHead>{t("billing_prices.history.state")}</TableHead>
              <TableHead>{t("billing_prices.history.createdAt")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.version}
                aria-current={row.current || undefined}
                className={cn(
                  row.current && "bg-[var(--nt-fill-outstanding-thin)]",
                )}
              >
                <TableCell className="whitespace-nowrap">
                  v{row.version}
                  {row.current && (
                    <span className="ml-2 text-xs font-medium text-[var(--nt-text-colorful-positive)]">
                      {t("billing_prices.history.current")}
                    </span>
                  )}
                </TableCell>
                <TableCell>{row.effectiveFrom}</TableCell>
                <TableCell>
                  {row.price ? (
                    <PriceSummary price={row.price} />
                  ) : (
                    <EmptyValue />
                  )}
                </TableCell>
                <TableCell>
                  {row.disabled
                    ? t("billing_prices.history.disabled")
                    : t("billing_prices.history.enabled")}
                </TableCell>
                <TableCell>
                  <Timestamp timestamp={row.createdAt} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};
