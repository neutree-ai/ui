import { useNotification } from "@refinedev/core";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingIcon } from "@/components/ui/loading";
import {
  useBillingToday,
  useBillingWrites,
} from "@/domains/billing/hooks/use-billing";
import { usePriceEditor } from "@/domains/billing/hooks/use-price-editor";
import { targetRowView } from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import {
  initialPriceForm,
  meteringEditorErrors,
  meteringEditorPlan,
  type PriceFormField,
  priceDateBound,
  targetHasActivePrice,
} from "@/domains/billing/lib/price-form";
import type { BillingTarget } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { EndpointName } from "./EndpointName";
import { PricingFields } from "./PricingFields";
import { SwitchCard } from "./SwitchCard";

/** Changes a target's metering and, optionally, appends a new price version. */
export const MeteringDialog = ({
  target,
  canManage,
  fallbackCurrency,
  onClose,
  onSaved,
}: {
  target: BillingTarget;
  canManage: boolean;
  /** Pre-fills a target without a price; see `workspaceCurrency`. */
  fallbackCurrency: string | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { t } = useTranslation();
  const { open: notify } = useNotification();
  const { updateBillingBatch } = useBillingWrites();
  const today = useBillingToday();
  const row = targetRowView(target);
  const [meteringEnabled, setMeteringEnabled] = useState(row.metered);
  const [pricingEnabled, setPricingEnabled] = useState(() =>
    targetHasActivePrice(target),
  );
  const editor = usePriceEditor(
    () => initialPriceForm(target, fallbackCurrency),
    today,
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const { values } = editor;
  const bound = priceDateBound(target, today);
  const plan = meteringEditorPlan(
    target,
    meteringEnabled,
    pricingEnabled,
    values,
  );
  const errors = meteringEditorErrors(values, bound, {
    meteringEnabled,
    pricingEnabled,
    writesVersion: plan?.priceVersion !== undefined,
  });
  const errorOf = (field: PriceFormField) => {
    const key = editor.shownError(errors, field);
    return key ? t(key) : undefined;
  };

  const save = async () => {
    if (!plan || saving || !editor.reveal(errors)) return;
    setSaving(true);
    setSaveError("");
    try {
      const { saved, failed } = await updateBillingBatch(target.workspace, [
        plan,
      ]);
      const [failure] = failed;
      if (failure) {
        setSaveError(
          failure.partial
            ? t("billing_prices.metering.partialSave")
            : billingErrorMessage(
                t,
                failure.error,
                "billing_prices.metering.updateFailed",
              ),
        );
        return;
      }
      const version = saved[0]?.version;
      notify?.({
        type: "success",
        message: version
          ? t("billing_prices.drawer.saved", { version: version.version })
          : t("billing_prices.metering.updated"),
      });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{t("billing_prices.metering.edit")}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-foreground">
              {row.model ?? <EmptyValue />}
            </span>
            <EndpointName
              endpoint={row.endpoint}
              endpointKind={row.endpointKind}
              deleted={row.deleted}
            />
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <SwitchCard
            id="billing-metering-enabled"
            label={t("billing_prices.columns.metering")}
            description={t("billing_prices.metering.description")}
            checked={meteringEnabled}
            disabled={!canManage || saving}
            warning={
              meteringEnabled
                ? undefined
                : t("billing_prices.metering.offWarning")
            }
            onCheckedChange={setMeteringEnabled}
          />

          {meteringEnabled && (
            <>
              <SwitchCard
                id="billing-pricing-enabled"
                label={t("billing_prices.metering.pricing")}
                checked={pricingEnabled}
                disabled={!canManage || saving}
                warning={
                  plan?.priceVersion?.kind === "disable"
                    ? t("billing_prices.metering.pricingOffWarning")
                    : undefined
                }
                onCheckedChange={setPricingEnabled}
              />
              <PricingFields
                idPrefix="billing-price"
                variant={pricingEnabled ? "price" : "disable"}
                values={values}
                bound={bound}
                today={today}
                disabled={!canManage || saving}
                errorOf={errorOf}
                onChange={editor.onChange}
              />
              {pricingEnabled && (
                <p className="text-xs text-muted-foreground">
                  {t("billing_prices.metering.appendOnly")}
                </p>
              )}
            </>
          )}

          {saveError && (
            <Alert variant="destructive">
              <AlertDescription>{saveError}</AlertDescription>
            </Alert>
          )}
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("buttons.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!canManage || saving || !plan}
            onClick={save}
          >
            {saving && <LoadingIcon className="mr-2" />}
            {t("buttons.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
