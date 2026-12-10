import { useNotification } from "@refinedev/core";
import { type ReactNode, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingIcon } from "@/components/ui/loading";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { EndpointKindBadge } from "@/domains/billing/components/EndpointKindBadge";
import {
  useBillingToday,
  useBillingWrites,
  useDefaultDate,
} from "@/domains/billing/hooks/use-billing";
import { addDays } from "@/domains/billing/lib/billing-date";
import { targetRowView } from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import {
  COMMON_CURRENCIES,
  readLastCurrency,
  rememberCurrency,
} from "@/domains/billing/lib/currency";
import {
  initialPriceForm,
  type PriceFormField,
  type PriceFormValues,
  priceDateBound,
  pricesPastUsage,
  repricesToday,
  validatePriceForm,
} from "@/domains/billing/lib/price-form";
import type { BillingTarget, PriceMode } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { FormCombobox } from "@/foundation/role/FormCombobox";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import { DateTextField } from "./DateTextField";

const Field = ({
  id,
  label,
  error,
  hint,
  notice,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  /** A warning about the current input that does not block saving. */
  notice?: string;
  children: ReactNode;
}) => (
  <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {error && (
      <p id={`${id}-error`} className="text-sm text-destructive">
        {error}
      </p>
    )}
    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    {notice && (
      <p
        role="status"
        className="text-xs text-[var(--nt-text-colorful-notice)]"
      >
        {notice}
      </p>
    )}
  </div>
);

/** Adds a price version to a metered target. */
export const PriceDrawer = ({
  target,
  onClose,
  onSaved,
}: {
  target: BillingTarget;
  onClose: () => void;
  onSaved: (target: BillingTarget) => void;
}) => {
  const { t } = useTranslation();
  const { open: notify } = useNotification();
  const { addPrice } = useBillingWrites();
  const today = useBillingToday();
  const [effectiveFrom, setEffectiveFrom] = useDefaultDate(addDays(today, 1));
  const [fields, setValues] = useState<PriceFormValues>(() =>
    initialPriceForm(target, today, readLastCurrency(target.workspace)),
  );
  const values = { ...fields, effectiveFrom };
  // Errors show after a save attempt, then follow the input.
  const [shown, setShown] = useState<Set<PriceFormField>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const row = targetRowView(target);
  const bound = priceDateBound(target, today);
  const backdatable = bound.min < today;

  const allErrors = validatePriceForm(values, bound);
  const errorOf = (field: PriceFormField) =>
    shown.has(field) && allErrors[field] ? t(allErrors[field]) : undefined;
  const set = (change: Partial<PriceFormValues>) =>
    setValues((previous) => ({ ...previous, ...change }));

  const save = async () => {
    const fields = Object.keys(allErrors) as PriceFormField[];
    if (fields.length) {
      setShown(new Set(fields));
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const version = await addPrice(target, values);
      rememberCurrency(target.workspace, values.currency.trim().toUpperCase());
      notify?.({
        type: "success",
        message: t("billing_prices.drawer.saved", { version: version.version }),
      });
      onSaved(target);
      onClose();
    } catch (error) {
      setSaveError(
        billingErrorMessage(t, error, "billing_prices.drawer.saveFailed"),
      );
    } finally {
      setSaving(false);
    }
  };

  const priceInput = (
    field: "unified" | "input" | "output" | "cacheRead",
    label: string,
  ) => {
    const id = `billing-price-${field}`;
    const error = errorOf(field);
    return (
      <Field id={id} label={label} error={error}>
        <div className="flex items-center gap-2">
          <Input
            id={id}
            inputMode="decimal"
            value={values[field]}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="w-40"
            onChange={(event) => set({ [field]: event.target.value })}
          />
          <span className="text-sm text-muted-foreground">
            {t("billing_prices.drawer.perMillion")}
          </span>
        </div>
      </Field>
    );
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>
            {row.price
              ? t("billing_prices.actions.adjust")
              : t("billing_prices.actions.configure")}
          </SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-foreground">
              {row.model ?? <EmptyValue />}
            </span>
            <EndpointKindBadge kind={row.endpointKind} />
            <span>{row.endpoint}</span>
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <Field
            id="billing-price-currency"
            label={t("billing_prices.drawer.currency")}
            error={errorOf("currency")}
          >
            <FormCombobox
              asField={false}
              modal
              allowCustomValue
              allowUnselect={false}
              value={values.currency}
              placeholder={t("billing_prices.drawer.currencyPlaceholder")}
              options={COMMON_CURRENCIES.map(({ code, nameKey }) => ({
                value: code,
                label: `${code} · ${t(nameKey)}`,
              }))}
              onChange={(currency) =>
                set({ currency: String(currency).toUpperCase() })
              }
            />
          </Field>
          <div className="space-y-1.5">
            <Label>{t("billing_prices.drawer.mode")}</Label>
            <div>
              <SegmentedControl<PriceMode>
                ariaLabel={t("billing_prices.drawer.mode")}
                value={values.mode}
                items={[
                  {
                    value: "unified",
                    label: t("billing_prices.drawer.unifiedMode"),
                  },
                  {
                    value: "split",
                    label: t("billing_prices.drawer.splitMode"),
                  },
                ]}
                onValueChange={(mode) => set({ mode })}
              />
            </div>
          </div>
          {values.mode === "unified" ? (
            priceInput("unified", t("billing_prices.drawer.unified"))
          ) : (
            <>
              {priceInput("input", t("billing_prices.drawer.input"))}
              {priceInput("output", t("billing_prices.drawer.output"))}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Switch
                    id="billing-price-cache"
                    checked={values.cacheEnabled}
                    onCheckedChange={(cacheEnabled) => set({ cacheEnabled })}
                  />
                  <Label htmlFor="billing-price-cache">
                    {t("billing_prices.drawer.cacheToggle")}
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("billing_prices.drawer.cacheHint")}
                </p>
              </div>
              {values.cacheEnabled &&
                priceInput("cacheRead", t("billing_prices.drawer.cacheRead"))}
            </>
          )}
          <Field
            id="billing-price-effective-from"
            label={t("billing_prices.drawer.effectiveFrom")}
            error={errorOf("effectiveFrom")}
            hint={
              backdatable
                ? t("billing_prices.drawer.firstPriceHint", {
                    date: bound.min,
                  })
                : t("billing_prices.drawer.effectiveHint")
            }
            notice={
              repricesToday(values.effectiveFrom, today)
                ? t("billing_prices.drawer.todayNotice")
                : backdatable &&
                    !allErrors.effectiveFrom &&
                    pricesPastUsage(values.effectiveFrom, today)
                  ? t("billing_prices.drawer.pastNotice", {
                      date: values.effectiveFrom.trim(),
                    })
                  : undefined
            }
          >
            <DateTextField
              id="billing-price-effective-from"
              value={values.effectiveFrom}
              today={today}
              min={bound.min}
              invalid={!!errorOf("effectiveFrom")}
              onChange={setEffectiveFrom}
            />
          </Field>
          {saveError && (
            <Alert variant="destructive">
              <AlertDescription>{saveError}</AlertDescription>
            </Alert>
          )}
        </div>
        <SheetFooter className="border-t px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("buttons.cancel")}
          </Button>
          <Button type="button" disabled={saving} onClick={save}>
            {saving && <LoadingIcon className="mr-2" />}
            {t("buttons.save")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
