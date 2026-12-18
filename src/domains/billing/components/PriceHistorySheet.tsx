import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { targetRowView } from "@/domains/billing/lib/billing-display";
import type { BillingTarget } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { EndpointName } from "./EndpointName";
import { PriceHistory } from "./PriceHistory";

/** Price versions in the prototype's side panel. */
export const PriceHistorySheet = ({
  target,
  onClose,
}: {
  target: BillingTarget;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const row = targetRowView(target);
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>{t("billing_prices.history.title")}</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-foreground">
              {row.model ?? <EmptyValue />}
            </span>
            <EndpointName
              endpoint={row.endpoint}
              endpointKind={row.endpointKind}
              deleted={row.deleted}
            />
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-3">
          <PriceHistory target={target} showTitle={false} />
        </div>
        <SheetFooter className="border-t px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("buttons.close")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
