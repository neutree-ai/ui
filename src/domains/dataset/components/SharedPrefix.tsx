import { formatRatio } from "@/foundation/role/unit";
import { FieldValue } from "@/foundation/type/FieldValue";
import type { DatasetSummary } from "../types";

/** The shared prefix ratio; empty when it cannot be calculated. */
export function SharedPrefix({
  summary,
}: {
  summary: DatasetSummary | null | undefined;
}) {
  return <FieldValue value={formatRatio(summary?.shared_prefix_ratio)} />;
}
