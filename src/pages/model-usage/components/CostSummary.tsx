import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { CostAmount } from "@/domains/billing/components/CostAmount";
import { currenciesOf } from "@/domains/billing/lib/cost-amount";
import { formatCount, hasUnpriced } from "@/domains/billing/lib/cost-display";
import type { CostTotals } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { formatTokens } from "@/foundation/role/unit";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { changeOf } from "@/pages/model-usage/lib/usage-series";

/**
 * The scope's totals: cost per currency with its change from the previous
 * period of the same length, tokens, and the tokens without a price.
 */
export const CostSummary = ({
  total,
  previous,
  pricesPath,
}: {
  total: CostTotals;
  /** Undefined until the previous period is in. */
  previous: CostTotals | undefined;
  /** The model prices page on its unpriced rows. */
  pricesPath: string;
}) => {
  const { t } = useTranslation();
  const currencies = currenciesOf(total.amounts);

  const changeLine = (currency: string) => {
    if (!previous) return null;
    const change = changeOf(
      Number(total.amounts[currency] ?? 0),
      Number(previous.amounts[currency] ?? 0),
    );
    if (change === null) return t("billing_cost.summary.noPrevious");
    const arrow = change >= 0 ? "↑" : "↓";
    return t("billing_cost.summary.change", {
      change: `${arrow} ${Math.abs(change).toFixed(1)}%`,
    });
  };

  const card = (
    key: string,
    label: string,
    value: ReactNode,
    foot: ReactNode,
  ) => (
    <Card className="px-4 py-3" data-testid={`cost-summary-${key}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-0.5 min-h-4 text-xs text-muted-foreground">{foot}</div>
    </Card>
  );

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {card(
        "total",
        t("billing_cost.summary.total"),
        currencies.length ? (
          currencies.map((currency) => (
            <div key={currency}>
              <CostAmount value={total.amounts[currency]} currency={currency} />
              <div className="text-xs font-normal text-muted-foreground">
                {changeLine(currency)}
              </div>
            </div>
          ))
        ) : (
          <EmptyValue />
        ),
        null,
      )}
      {card(
        "tokens",
        t("billing_cost.summary.tokens"),
        formatTokens(total.tokens),
        t("billing_cost.summary.tokenSplit", {
          priced: formatTokens(total.priced_tokens),
          notMetered: formatTokens(total.not_metered_tokens),
        }),
      )}
      {card(
        "unpriced",
        t("billing_cost.summary.unpriced"),
        <span title={formatCount(total.unpriced_tokens)}>
          {formatTokens(total.unpriced_tokens)}
        </span>,
        hasUnpriced(total) ? (
          <Link
            to={pricesPath}
            className="inline-flex items-center text-primary hover:underline"
          >
            {t("billing_cost.summary.setPrices")}
            <ChevronRight className="size-3" />
          </Link>
        ) : (
          t("billing_cost.summary.allPriced")
        ),
      )}
    </div>
  );
};
