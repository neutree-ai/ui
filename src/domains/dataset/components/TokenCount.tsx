import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyValue } from "@/foundation/type/EmptyValue";

/** A length in whole tokens, with its unit. */
export function TokenCount({ value }: { value: number | null | undefined }) {
  const { t, i18n } = useTranslation();
  if (value == null) return <EmptyValue />;
  const count = Math.round(value);
  return t("datasets.values.tokens", {
    count,
    value: count.toLocaleString(i18n.resolvedLanguage),
  });
}
