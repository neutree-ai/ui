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
import {
  groupByEndpoint,
  targetRowView,
} from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import {
  type BatchBillingFailure,
  batchEditorPlans,
  blankPriceForm,
  combinedPriceDateBound,
  meteringEditorErrors,
  type PriceFormField,
  targetHasActivePrice,
} from "@/domains/billing/lib/price-form";
import type { BillingTarget } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { PricingFields } from "./PricingFields";
import { SwitchCard } from "./SwitchCard";

/** Sets metering and pricing state, optionally adding a common price version. */
export const BulkEditDialog = ({
  workspace,
  fallbackCurrency,
  targets,
  onClose,
  onCompleted,
}: {
  workspace: string;
  /** Pre-fills the common price; see `workspaceCurrency`. */
  fallbackCurrency: string | null;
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
  const editor = usePriceEditor(() => blankPriceForm(fallbackCurrency), today);
  const [saving, setSaving] = useState(false);
  const [updated, setUpdated] = useState(0);
  const [failures, setFailures] = useState<BatchBillingFailure[]>([]);
  const [requestError, setRequestError] = useState("");
  const { values } = editor;
  const errors = meteringEditorErrors(values, bound, {
    meteringEnabled,
    pricingEnabled,
    writesVersion: true,
  });
  const plans = batchEditorPlans(
    targets,
    meteringEnabled,
    meteringEnabled ? pricingEnabled : null,
    values,
  );
  const priceChanges = plans.some((plan) => plan.priceVersion);
  const errorOf = (field: PriceFormField) => {
    const key = editor.shownError(errors, field);
    return key ? t(key) : undefined;
  };

  const save = async () => {
    if (plans.length === 0 || saving || !editor.reveal(errors)) return;
    setSaving(true);
    setFailures([]);
    setRequestError("");
    try {
      const { saved, failed } = await updateBillingBatch(workspace, plans);
      setUpdated(saved.length);
      setFailures(failed);
      if (failed.length === 0) {
        notify?.({
          type: "success",
          message: priceChanges
            ? t("billing_prices.bulk.savedWithPrices", {
                count: saved.length,
              })
            : t("billing_prices.bulk.saved", { count: saved.length }),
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
          <SwitchCard
            id="billing-bulk-metering"
            label={t("billing_prices.columns.metering")}
            description={t("billing_prices.metering.description")}
            checked={meteringEnabled}
            disabled={saving}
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
                id="billing-bulk-pricing"
                label={t("billing_prices.metering.pricing")}
                checked={pricingEnabled}
                disabled={saving}
                warning={
                  pricingEnabled
                    ? undefined
                    : t("billing_prices.metering.pricingOffWarning")
                }
                onCheckedChange={setPricingEnabled}
              />
              <PricingFields
                idPrefix="billing-bulk-price"
                variant={pricingEnabled ? "price" : "disable"}
                values={values}
                bound={bound}
                today={today}
                disabled={saving}
                errorOf={errorOf}
                onChange={editor.onChange}
              />
              {pricingEnabled && (
                <p className="text-xs text-muted-foreground">
                  {t("billing_prices.bulk.pricingHint")}
                </p>
              )}
            </>
          )}

          {failures.length > 0 && (
            <Alert variant="destructive">
              <AlertDescription>
                <p>
                  {t("billing_prices.bulk.partial", {
                    updated,
                    failed: failures.length,
                  })}
                </p>
                <ul className="mt-2 space-y-1">
                  {failures.map(({ target, error, partial }) => {
                    const row = targetRowView(target);
                    return (
                      <li key={row.id}>
                        <span className="font-medium">
                          {row.endpoint}
                          {row.model ? ` / ${row.model}` : ""}
                        </span>
                        {": "}
                        {partial
                          ? t("billing_prices.bulk.priceFailedAfterMetering")
                          : billingErrorMessage(
                              t,
                              error,
                              "billing_prices.bulk.failed",
                            )}
                      </li>
                    );
                  })}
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
