import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { addDays } from "@/domains/billing/lib/billing-date";
import {
  COMMON_CURRENCIES,
  normalizeCurrency,
} from "@/domains/billing/lib/currency";
import {
  type DateBound,
  dateError,
  type PriceFormField,
  type PriceFormValues,
  pricesPastUsage,
  repricesToday,
} from "@/domains/billing/lib/price-form";
import type { PriceMode } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { DatePicker } from "@/foundation/role/DatePicker";
import { FormCombobox } from "@/foundation/role/FormCombobox";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

const errorId = (id: string) => `${id}-error`;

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
  notice?: string;
  children: ReactNode;
}) => (
  <div className="space-y-1.5">
    <Label htmlFor={id} className="block">
      {label}
    </Label>
    {children}
    {error && (
      <p id={errorId(id)} className="text-sm text-destructive">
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

/** Price version fields shared by the single-target and bulk editors. */
export const PricingFields = ({
  idPrefix,
  values,
  bound,
  today,
  disabled = false,
  variant = "price",
  errorOf,
  onChange,
}: {
  idPrefix: string;
  values: PriceFormValues;
  bound: DateBound;
  today: string;
  disabled?: boolean;
  variant?: "price" | "disable";
  errorOf: (field: PriceFormField) => string | undefined;
  onChange: (change: Partial<PriceFormValues>) => void;
}) => {
  const { t } = useTranslation();
  const backdatable = bound.min < today;
  const dateFieldError = errorOf("effectiveFrom");

  const priceInput = (
    field: "unified" | "input" | "output" | "cacheRead",
    label: string,
  ) => {
    const id = `${idPrefix}-${field}`;
    const error = errorOf(field);
    return (
      <Field id={id} label={label} error={error}>
        <div className="flex items-center gap-2">
          <Input
            id={id}
            inputMode="decimal"
            value={values[field]}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? errorId(id) : undefined}
            onChange={(event) => onChange({ [field]: event.target.value })}
          />
          <span className="whitespace-nowrap text-sm text-muted-foreground">
            {t("billing_prices.drawer.perMillion")}
          </span>
        </div>
      </Field>
    );
  };

  const dateField = (
    <Field
      id={`${idPrefix}-effective-from`}
      label={t("billing_prices.drawer.effectiveFrom")}
      error={dateFieldError}
      hint={
        variant === "disable"
          ? t("billing_prices.metering.disableDateHint")
          : backdatable
            ? t("billing_prices.drawer.firstPriceHint", {
                date: bound.min,
              })
            : t("billing_prices.drawer.effectiveHint")
      }
      notice={
        variant === "price"
          ? repricesToday(values.effectiveFrom, today)
            ? t("billing_prices.drawer.todayNotice")
            : backdatable &&
                !dateError(values.effectiveFrom, bound) &&
                pricesPastUsage(values.effectiveFrom, today)
              ? t("billing_prices.drawer.pastNotice", {
                  date: values.effectiveFrom.trim(),
                })
              : undefined
          : undefined
      }
    >
      <DatePicker
        id={`${idPrefix}-effective-from`}
        value={values.effectiveFrom}
        min={bound.min}
        invalid={!!dateFieldError}
        describedBy={
          dateFieldError ? errorId(`${idPrefix}-effective-from`) : undefined
        }
        placeholder={t("billing_prices.date.placeholder")}
        shortcuts={[
          {
            label: t("billing_prices.date.today"),
            value: today,
          },
          {
            label: t("billing_prices.date.tomorrow"),
            value: addDays(today, 1),
          },
        ]}
        onChange={(effectiveFrom) => onChange({ effectiveFrom })}
      />
    </Field>
  );

  if (variant === "disable") {
    return (
      <fieldset disabled={disabled} className="disabled:opacity-50">
        {dateField}
      </fieldset>
    );
  }

  return (
    <fieldset disabled={disabled} className="space-y-5 disabled:opacity-50">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={`${idPrefix}-currency`}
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
              onChange({ currency: normalizeCurrency(String(currency)) })
            }
          />
        </Field>
        {dateField}
      </div>

      <div className="space-y-1.5">
        <Label className="block">{t("billing_prices.drawer.mode")}</Label>
        <SegmentedControl<PriceMode>
          ariaLabel={t("billing_prices.drawer.mode")}
          className="flex h-8 w-full flex-nowrap items-stretch p-0.5 [&>button]:h-full [&>button]:flex-1"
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
          onValueChange={(mode) => onChange({ mode })}
        />
      </div>

      {values.mode === "unified" ? (
        priceInput("unified", t("billing_prices.drawer.unified"))
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {priceInput("input", t("billing_prices.drawer.input"))}
            {priceInput("output", t("billing_prices.drawer.output"))}
          </div>
          <div className="space-y-3 rounded-md border p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-cache`}>
                  {t("billing_prices.drawer.cacheToggle")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("billing_prices.drawer.cacheHint")}
                </p>
              </div>
              <Switch
                id={`${idPrefix}-cache`}
                checked={values.cacheEnabled}
                onCheckedChange={(cacheEnabled) => onChange({ cacheEnabled })}
              />
            </div>
            {values.cacheEnabled &&
              priceInput("cacheRead", t("billing_prices.drawer.cacheRead"))}
          </div>
        </>
      )}
    </fieldset>
  );
};
