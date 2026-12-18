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
import {
  groupByEndpoint,
  targetRowView,
} from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import {
  normalizeCurrency,
  readLastCurrency,
  rememberCurrency,
} from "@/domains/billing/lib/currency";
import {
  batchEditorPlans,
  blankPriceForm,
  combinedPriceDateBound,
  dateError,
  type PriceFormField,
  type PriceFormValues,
  targetHasActivePrice,
  validatePriceForm,
} from "@/domains/billing/lib/price-form";
import type { BillingTarget } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { PricingFields } from "./PricingFields";

/** Sets metering and pricing state, optionally adding a common price version. */
export const BulkEditDialog = ({
  workspace,
  targets,
  onClose,
  onCompleted,
}: {
  workspace: string;
  targets: BillingTarget[];
  onClose: () => void;
  onCompleted: () => void;
}) => {
  const { t } = useTranslation();
  const { open: notify } = useNotification();
  const { updateBillingBatch } = useBillingWrites();
  const today = useBillingToday();
  const bound = combinedPriceDateBound(targets, today);
  const endpointCount = groupByEndpoint(targets).length;
  const [meteringEnabled, setMeteringEnabled] = useState(() =>
    targets.some((target) => targetRowView(target).metered),
  );
  const [pricingEnabled, setPricingEnabled] = useState(() =>
    targets.some(targetHasActivePrice),
  );
  const [effectiveFrom, setEffectiveFrom] = useDefaultDate(addDays(today, 1));
  const [fields, setFields] = useState(() =>
    blankPriceForm(readLastCurrency(workspace)),
  );
  const [shown, setShown] = useState<Set<PriceFormField>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [updated, setUpdated] = useState<number | null>(null);
  const [failures, setFailures] = useState<
    {
      target: BillingTarget;
      error: unknown;
      meteringUpdated: boolean;
      failedStage: "metering" | "price";
    }[]
  >([]);
  const [requestError, setRequestError] = useState("");
  const values: PriceFormValues = { ...fields, effectiveFrom };
  const pricingVisible = meteringEnabled;
  const errors: Partial<Record<PriceFormField, string>> = !pricingVisible
    ? {}
    : pricingEnabled
      ? validatePriceForm(values, bound)
      : (() => {
          const date = dateError(values.effectiveFrom, bound);
          return date ? { effectiveFrom: date } : {};
        })();
  const plans = batchEditorPlans(
    targets,
    meteringEnabled,
    pricingVisible ? pricingEnabled : null,
    values,
  );
  const priceChanges = plans.some((plan) => plan.priceVersion);
  const errorOf = (field: PriceFormField) =>
    shown.has(field) && errors[field] ? t(errors[field]) : undefined;

  const save = async () => {
    if (plans.length === 0 || saving) return;
    if (pricingVisible) {
      const invalid = Object.keys(errors) as PriceFormField[];
      if (invalid.length) {
        setShown(new Set(invalid));
        return;
      }
    }

    setSaving(true);
    setUpdated(null);
    setFailures([]);
    setRequestError("");
    try {
      const results = await updateBillingBatch(workspace, plans);
      const failed = results.filter(
        (
          result,
        ): result is typeof result & {
          error: unknown;
          failedStage: "metering" | "price";
        } => "error" in result,
      );
      const succeeded = results.filter((result) => !("error" in result)).length;
      setUpdated(succeeded);
      setFailures(
        failed.map((result) => ({
          target: result.target,
          error: result.error,
          meteringUpdated: result.meteringUpdated,
          failedStage: result.failedStage,
        })),
      );
      if (failed.length === 0) {
        if (priceChanges && pricingEnabled) {
          rememberCurrency(workspace, normalizeCurrency(values.currency));
        }
        notify?.({
          type: "success",
          message: priceChanges
            ? t("billing_prices.bulk.savedWithPrices", {
                count: succeeded,
              })
            : t("billing_prices.bulk.saved", { count: succeeded }),
        });
        onCompleted();
        onClose();
      }
    } catch (error) {
      setRequestError(
        billingErrorMessage(t, error, "billing_prices.bulk.failed"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>
            {t("billing_prices.bulk.title", { count: targets.length })}
          </DialogTitle>
          <DialogDescription>
            {t("billing_prices.bulk.summary", {
              targets: targets.length,
              endpoints: endpointCount,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="space-y-3 rounded-md border p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <Label htmlFor="billing-bulk-metering">
                  {t("billing_prices.columns.metering")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("billing_prices.metering.description")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Switch
                  id="billing-bulk-metering"
                  checked={meteringEnabled}
                  disabled={saving}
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

          {pricingVisible && (
            <>
              <div className="space-y-3 rounded-md border p-4">
                <div className="flex items-start justify-between gap-4">
                  <Label htmlFor="billing-bulk-pricing">
                    {t("billing_prices.metering.pricing")}
                  </Label>
                  <div className="flex shrink-0 items-center gap-2">
                    <Switch
                      id="billing-bulk-pricing"
                      checked={pricingEnabled}
                      disabled={saving}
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
                {!pricingEnabled && (
                  <Alert variant="warning">
                    <AlertDescription>
                      {t("billing_prices.metering.pricingOffWarning")}
                    </AlertDescription>
                  </Alert>
                )}
              </div>
              <PricingFields
                idPrefix="billing-bulk-price"
                variant={pricingEnabled ? "price" : "disable"}
                values={values}
                bound={bound}
                today={today}
                disabled={saving}
                errorOf={errorOf}
                onChange={(change) => {
                  if (change.effectiveFrom !== undefined) {
                    setEffectiveFrom(change.effectiveFrom);
                  }
                  setFields((previous) => ({ ...previous, ...change }));
                }}
              />
              {pricingEnabled && (
                <p className="text-xs text-muted-foreground">
                  {t("billing_prices.bulk.pricingHint")}
                </p>
              )}
            </>
          )}

          {updated != null && failures.length > 0 && (
            <Alert variant="destructive">
              <AlertDescription>
                <p>
                  {t("billing_prices.bulk.partial", {
                    updated,
                    failed: failures.length,
                  })}
                </p>
                <ul className="mt-2 space-y-1">
                  {failures.map(
                    ({ target, error, meteringUpdated, failedStage }) => {
                      const row = targetRowView(target);
                      return (
                        <li key={row.id}>
                          <span className="font-medium">
                            {row.endpoint}
                            {row.model ? ` / ${row.model}` : ""}
                          </span>
                          {": "}
                          {failedStage === "price" && meteringUpdated
                            ? t("billing_prices.bulk.priceFailedAfterMetering")
                            : billingErrorMessage(
                                t,
                                error,
                                "billing_prices.bulk.failed",
                              )}
                        </li>
                      );
                    },
                  )}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          {requestError && (
            <Alert variant="destructive">
              <AlertDescription>{requestError}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-4">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={onClose}
          >
            {t("buttons.cancel")}
          </Button>
          <Button
            type="button"
            disabled={saving || plans.length === 0}
            onClick={save}
          >
            {saving && <LoadingIcon className="mr-2" />}
            {t("billing_prices.bulk.apply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
