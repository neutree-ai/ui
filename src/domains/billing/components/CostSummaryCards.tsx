import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { CostAmountLines } from "@/domains/billing/components/CostAmount";
import { currenciesOf } from "@/domains/billing/lib/cost-amount";
import { costTotalsView } from "@/domains/billing/lib/cost-display";
import type { CostTotals } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";

/** Total cost by currency, unpriced and unmetered tokens, cache-degraded rows. */
export const CostSummaryCards = ({
  total,
  pricesPath,
}: {
  total: CostTotals;
  /** The model prices page on its unpriced rows. */
  pricesPath: string;
}) => {
  const { t } = useTranslation();
  const view = costTotalsView(total);
  const currencies = currenciesOf(view.amounts);
  const cards: {
    key: string;
    label: string;
    value: ReactNode;
    foot: ReactNode;
  }[] = [
    {
      key: "total",
      label: t("billing_cost.summary.total"),
      value: <CostAmountLines amounts={view.amounts} currencies={currencies} />,
      foot: t("billing_cost.summary.pricedTokens", {
        tokens: view.pricedTokens,
      }),
    },
    {
      key: "unpriced",
      label: t("billing_cost.summary.unpriced"),
      value: t("billing_cost.summary.tokens", {
        tokens: view.unpricedTokens,
      }),
      foot: view.unpricedFlag ? (
        <Link
          to={pricesPath}
          className="inline-flex items-center text-primary hover:underline"
        >
          {t("billing_cost.summary.setPrices")}
          <ChevronRight className="size-3" />
        </Link>
      ) : (
        t("billing_cost.summary.unpricedHint")
      ),
    },
    {
      key: "degraded",
      label: t("billing_cost.summary.degraded"),
      value: t("billing_cost.summary.rows", {
        rows: view.degradedRows,
      }),
      foot: t("billing_cost.summary.degradedHint"),
    },
    {
      key: "notMetered",
      label: t("billing_cost.summary.notMetered"),
      value: t("billing_cost.summary.tokens", {
        tokens: view.notMeteredTokens,
      }),
      foot: t("billing_cost.summary.notMeteredHint"),
    },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <Card
          key={card.key}
          className="px-4 py-3"
          data-testid={`cost-summary-${card.key}`}
        >
          <div className="text-xs text-muted-foreground">{card.label}</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">
            {card.value}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{card.foot}</div>
        </Card>
      ))}
    </div>
  );
};
