import { useState } from "react";
import { useDefaultDate } from "@/domains/billing/hooks/use-billing";
import { addDays } from "@/domains/billing/lib/billing-date";
import type {
  PriceFormField,
  PriceFormValues,
} from "@/domains/billing/lib/price-form";

type PriceFormErrors = Partial<Record<PriceFormField, string>>;

/**
 * Price fields of a metering editor. The date follows tomorrow until the user
 * picks one; errors stay hidden until a save attempt reveals them.
 */
export const usePriceEditor = (
  initial: () => Omit<PriceFormValues, "effectiveFrom">,
  today: string,
) => {
  const [fields, setFields] = useState(initial);
  const [effectiveFrom, setEffectiveFrom] = useDefaultDate(addDays(today, 1));
  const [shown, setShown] = useState<ReadonlySet<PriceFormField>>(
    () => new Set(),
  );
  return {
    values: { ...fields, effectiveFrom } satisfies PriceFormValues,
    onChange: ({
      effectiveFrom: picked,
      ...change
    }: Partial<PriceFormValues>) => {
      if (picked !== undefined) setEffectiveFrom(picked);
      setFields((previous) => ({ ...previous, ...change }));
    },
    /** Shows every invalid field; true when there is none. */
    reveal: (errors: PriceFormErrors) => {
      const invalid = Object.keys(errors) as PriceFormField[];
      if (invalid.length) setShown(new Set(invalid));
      return invalid.length === 0;
    },
    /** The error key of a field once revealed. */
    shownError: (errors: PriceFormErrors, field: PriceFormField) =>
      shown.has(field) ? errors[field] : undefined,
  };
};
