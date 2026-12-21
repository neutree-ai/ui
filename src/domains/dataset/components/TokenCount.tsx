import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyValue } from "@/foundation/type/EmptyValue";

/** A length in whole tokens, with its unit. */
export function TokenCount({ value }: { value: number | null | undefined }) {
  const { t, i18n } = useTranslation();
  if (value == null) return <EmptyValue />;
  return t("datasets.values.tokens", {
    value: Math.round(value).toLocaleString(i18n.resolvedLanguage),
  });
}
