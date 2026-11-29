import type { TFunction } from "i18next";
import type { ModelInfo } from "@/foundation/types/serving-types";

const compactFormatter = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

/** Keeps registry-provided labels intact and abbreviates plain numeric values. */
export function formatModelInfoNumber(value: string): string {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return value;

  const number = Number(normalized);
  if (!Number.isFinite(number)) return value;
  if (number < 1000) return normalized;

  return compactFormatter.format(number);
}

/**
 * The labelled model info badges, in display order, skipping unset values, and
 * the architecture, which renders apart. Null when there is nothing to show.
 */
export function modelInfoView(
  info: ModelInfo | null | undefined,
  t: TFunction,
) {
  if (!info) return null;
  const items = [
    [
      t("model_catalogs.modelInfo.parameterCount", "Parameters"),
      info.parameter_count,
      true,
    ],
    [
      t("model_catalogs.modelInfo.quantization", "Quantization"),
      info.quantization,
      false,
    ],
    [
      t("model_catalogs.modelInfo.contextLength", "Context"),
      info.context_length,
      true,
    ],
  ] as const;
  const shown = items.flatMap(([label, value, numeric]) =>
    value
      ? [{ label, value: numeric ? formatModelInfoNumber(value) : value }]
      : [],
  );
  const architecture = info.architecture || null;
  return shown.length || architecture ? { items: shown, architecture } : null;
}
