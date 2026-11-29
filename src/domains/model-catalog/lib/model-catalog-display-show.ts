import { DEFAULT_VARIANT, isRecipeShape } from "@/foundation/recipe/normalize";
import type { ModelCatalog } from "../types";

const HARDWARE_VERIFIED_ANNOTATION = "recipe.vllm.ai/hardware-verified";

/**
 * What the detail page reads from its catalog. A recipe reflects one variant:
 * the selected one, else the default, else the first. Its model and resources
 * fall back to the top level, and its arguments and env merge over `base`.
 * Verified hardware is the comma-separated annotation, trimmed.
 */
export function modelCatalogShowView(
  record: ModelCatalog,
  selectedVariant: string,
) {
  const { spec } = record;
  const verifiedHardware = (
    record.metadata.annotations?.[HARDWARE_VERIFIED_ANNOTATION] ?? ""
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const base = { verifiedHardware, features: spec.features ?? [] };
  if (!isRecipeShape(spec)) {
    return {
      ...base,
      isRecipe: false,
      variants: null,
      activeVariantKey: "",
      model: spec.model,
      resources: spec.resources,
      variables: spec.variables,
      env: spec.env ?? null,
    };
  }

  const variants = spec.variants ?? {};
  const keys = Object.keys(variants);
  const activeVariantKey =
    [selectedVariant, DEFAULT_VARIANT].find((key) => keys.includes(key)) ??
    keys[0] ??
    "";
  const active = variants[activeVariantKey];
  return {
    ...base,
    isRecipe: true,
    variants: keys.length > 0 ? variants : null,
    activeVariantKey,
    model: active?.model ?? spec.model,
    resources: active?.resources ?? spec.resources,
    variables: {
      engine_args: {
        ...(spec.base?.engine_args ?? {}),
        ...(active?.engine_args ?? {}),
      },
    },
    env: { ...(spec.base?.env ?? {}), ...(active?.env ?? {}) },
  };
}
