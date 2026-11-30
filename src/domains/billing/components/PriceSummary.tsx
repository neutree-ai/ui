import {
  type PriceView,
  priceText,
} from "@/domains/billing/lib/billing-display";
import { useTranslation } from "@/foundation/lib/i18n";

/** Mode, then the prices with their currency. */
export const PriceSummary = ({ price }: { price: PriceView }) => {
  const { t } = useTranslation();
  const line = priceText(price);
  return (
    <span>
      <span className="text-muted-foreground">
        {t(`billing_prices.mode.${price.mode}`)}
      </span>{" "}
      {t(line.key, line.values)}
    </span>
  );
};
