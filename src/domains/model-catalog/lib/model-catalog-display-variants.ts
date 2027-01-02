import { DEFAULT_VARIANT } from "@/foundation/recipe/normalize";
import type { RecipeVariant } from "@/foundation/recipe/types";
import { variantVramMinimum } from "@/foundation/recipe/vram";

/** A variant's resources as "N GPU · N CPU · N GiB", set parts only; null when none is set. */
function variantResourceSummary(
  resources: RecipeVariant["resources"],
): string | null {
  if (!resources) return null;
  const parts = [
    resources.gpu != null && `${resources.gpu} GPU`,
    resources.cpu != null && `${resources.cpu} CPU`,
    resources.memory != null && `${resources.memory} GiB`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/**
 * One profile row per variant, in document order: whether it is the default
 * profile, its intent, resources and minimum VRAM (null when unset).
 */
export function variantRows(variants: Record<string, RecipeVariant>) {
  return Object.entries(variants).map(([key, variant]) => ({
    key,
    isDefault: key === DEFAULT_VARIANT,
    description: variant.description || null,
    resources: variantResourceSummary(variant.resources),
    vramMinimum: variantVramMinimum(variant),
  }));
}
