import { useTranslation } from "@/foundation/lib/i18n";
import { formatRatio } from "@/foundation/role/unit";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import type { DatasetSummary } from "../types";

/** The shared prefix ratio; "Unknown" when no request has the information. */
export function SharedPrefix({
  summary,
}: {
  summary: DatasetSummary | null | undefined;
}) {
  const { t } = useTranslation();
  if (!summary) return <EmptyValue />;
  return (
    formatRatio(summary.shared_prefix_ratio) ?? t("datasets.values.unknown")
  );
}
