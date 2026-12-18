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
import { Label } from "@/components/ui/label";
import { LoadingIcon } from "@/components/ui/loading";
import { Switch } from "@/components/ui/switch";
import {
  useBillingToday,
  useBillingWrites,
  useDefaultDate,
} from "@/domains/billing/hooks/use-billing";
import { addDays } from "@/domains/billing/lib/billing-date";
import { targetRowView } from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import {
  normalizeCurrency,
  readLastCurrency,
  rememberCurrency,
} from "@/domains/billing/lib/currency";
import {
  dateError,
  initialPriceForm,
  meteringEditorActions,
  meteringPriceChanged,
  meteringPriceWriteOrder,
  type PriceFormField,
  type PriceFormValues,
  priceDateBound,
  validatePriceForm,
} from "@/domains/billing/lib/price-form";
import type { BillingTarget, PriceVersion } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { EndpointName } from "./EndpointName";
import { PricingFields } from "./PricingFields";

/** Changes a target's metering and, optionally, appends a new price version. */
export const MeteringDialog = ({
  target,
  canManage,
  onClose,
  onSaved,
}: {
  target: BillingTarget;
  canManage: boolean;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { t } = useTranslation();
  const { open: notify } = useNotification();
  const { addPrice, disablePrice, setMetering } = useBillingWrites();
  const today = useBillingToday();
  const row = targetRowView(target);
  const [meteringEnabled, setMeteringEnabled] = useState(target.enabled);
  const [pricingEnabled, setPricingEnabled] = useState(row.pricingEnabled);
  const [effectiveFrom, setEffectiveFrom] = useDefaultDate(addDays(today, 1));
  const [fields, setValues] = useState(() =>
    initialPriceForm(target, readLastCurrency(target.workspace)),
  );
  const [shown, setShown] = useState<Set<PriceFormField>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const values: PriceFormValues = { ...fields, effectiveFrom };
  const bound = priceDateBound(target, today);
  const priceChanged = meteringPriceChanged(target, values);
  const actions = meteringEditorActions(
    target,
    meteringEnabled,
    pricingEnabled,
    priceChanged,
  );
  const plannedPriceAction = meteringEnabled ? actions.priceAction : "none";
  const priceVersion = plannedPriceAction !== "none";
  const writeOrder = meteringPriceWriteOrder(
    target,
    meteringEnabled,
    priceVersion,
  );
  const allErrors: Partial<Record<PriceFormField, string>> = !meteringEnabled
    ? {}
    : pricingEnabled
      ? validatePriceForm(values, bound)
      : priceVersion
        ? (() => {
            const date = dateError(values.effectiveFrom, bound);
            return date ? { effectiveFrom: date } : {};
          })()
        : {};
  const hasChanges = actions.setMetering || priceVersion;
  const errorOf = (field: PriceFormField) =>
    shown.has(field) && allErrors[field] ? t(allErrors[field]) : undefined;

  const save = async () => {
    if (!hasChanges || saving) return;
    const invalid = Object.keys(allErrors) as PriceFormField[];
    if (invalid.length) {
      setShown(new Set(invalid));
      return;
    }

    setSaving(true);
    setSaveError("");
    let meteringEnabledFirst = false;
    try {
      if (writeOrder.enableBeforePrice) {
        await setMetering(target, true);
        meteringEnabledFirst = true;
      }

      let version: PriceVersion | null = null;
      if (plannedPriceAction === "activate") {
        version = await addPrice(target, values);
        rememberCurrency(target.workspace, normalizeCurrency(values.currency));
      } else if (plannedPriceAction === "disable") {
        version = await disablePrice(target, values.effectiveFrom);
      }

      if (!priceVersion && actions.setMetering) {
        await setMetering(target, meteringEnabled);
      } else if (writeOrder.disableAfterPrice) {
        await setMetering(target, false);
      }

      notify?.({
        type: "success",
        message: version
          ? t("billing_prices.drawer.saved", { version: version.version })
          : t("billing_prices.metering.updated"),
      });
      onSaved();
      onClose();
    } catch (error) {
      setSaveError(
        meteringEnabledFirst && priceVersion
          ? t("billing_prices.metering.partialSave")
          : billingErrorMessage(
              t,
              error,
              "billing_prices.metering.updateFailed",
            ),
      );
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
          <div className="space-y-3 rounded-md border p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <Label htmlFor="billing-metering-enabled">
                  {t("billing_prices.columns.metering")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("billing_prices.metering.description")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Switch
                  id="billing-metering-enabled"
                  checked={meteringEnabled}
                  disabled={!canManage || saving}
                  onCheckedChange={setMeteringEnabled}
                />
                <span className="w-7 text-sm text-muted-foreground">
                  {t(
                    meteringEnabled
                      ? "billing_prices.metering.on"
                      : "billing_prices.metering.off",
                  )}
                </span>
              </div>
            </div>
            {!meteringEnabled && (
              <Alert variant="warning">
                <AlertDescription>
                  {t("billing_prices.metering.offWarning")}
                </AlertDescription>
              </Alert>
            )}
          </div>

          {meteringEnabled && (
            <>
              <div className="space-y-3 rounded-md border p-4">
                <div className="flex items-start justify-between gap-4">
                  <Label htmlFor="billing-pricing-enabled">
                    {t("billing_prices.metering.pricing")}
                  </Label>
                  <div className="flex shrink-0 items-center gap-2">
                    <Switch
                      id="billing-pricing-enabled"
                      checked={pricingEnabled}
                      disabled={!canManage || saving}
                      onCheckedChange={setPricingEnabled}
                    />
                    <span className="w-7 text-sm text-muted-foreground">
                      {t(
                        pricingEnabled
                          ? "billing_prices.metering.on"
                          : "billing_prices.metering.off",
                      )}
                    </span>
                  </div>
                </div>
                {!pricingEnabled && priceVersion && (
                  <Alert variant="warning">
                    <AlertDescription>
                      {t("billing_prices.metering.pricingOffWarning")}
                    </AlertDescription>
                  </Alert>
                )}
              </div>
              <PricingFields
                idPrefix="billing-price"
                variant={pricingEnabled ? "price" : "disable"}
                values={values}
                bound={bound}
                today={today}
                disabled={!canManage || saving}
                errorOf={errorOf}
                onChange={(change) => {
                  if (change.effectiveFrom !== undefined) {
                    setEffectiveFrom(change.effectiveFrom);
                  }
                  setValues((previous) => ({ ...previous, ...change }));
                }}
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
            disabled={!canManage || saving || !hasChanges}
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
