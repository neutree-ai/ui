import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { amountView } from "@/domains/billing/lib/cost-amount";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyValue } from "@/foundation/type/EmptyValue";

/** An amount at two decimals; below a cent it reads `<0.01` and the tooltip has it in full. */
export const CostAmount = ({
  value,
  currency,
}: {
  value: string | undefined;
  currency?: string;
}) => {
  const { t } = useTranslation();
  if (value === undefined) return <EmptyValue />;
  const view = amountView(value);
  const unit = currency ? (
    <span className="ml-1 text-xs font-normal text-muted-foreground">
      {currency}
    </span>
  ) : null;
  if (!view.exact) {
    return (
      <span className="whitespace-nowrap font-mono tabular-nums">
        {view.text}
        {unit}
      </span>
    );
  }
  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="cursor-help whitespace-nowrap font-mono tabular-nums underline decoration-dotted underline-offset-2"
          >
            {view.text}
            {unit}
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {t("billing_cost.amount.belowCent", {
            amount: view.exact,
            currency: currency ?? "",
          })}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

/** One line per currency, or a dash when nothing is priced. */
export const CostAmountLines = ({
  amounts,
  currencies,
}: {
  amounts: Record<string, string>;
  currencies: readonly string[];
}) =>
  currencies.length ? (
    <div className="space-y-0.5">
      {currencies.map((currency) => (
        <div key={currency}>
          <CostAmount value={amounts[currency]} currency={currency} />
        </div>
      ))}
    </div>
  ) : (
    <EmptyValue />
  );
