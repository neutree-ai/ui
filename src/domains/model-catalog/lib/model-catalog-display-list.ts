import type { ModelSpec } from "@/foundation/types/serving-types";
import type { ModelCatalog } from "../types";

/**
 * The model a catalog is summarized by: a named top-level model, else the
 * default variant's, else the first variant's. Recipe catalogs carry the model
 * per variant, and one representative checkpoint is enough for a summary.
 */
export function representativeModel(
  spec: ModelCatalog["spec"],
): ModelSpec | null {
  if (spec.model?.name) return spec.model;
  const variants = spec.variants ?? {};
  if (variants.default?.model) return variants.default.model;
  return Object.values(variants).find((v) => v?.model)?.model ?? null;
}

/**
 * What a catalog card shows and links with. Links and delete use the record's
 * own workspace, not the list filter, which may be the unroutable `_all_`; the
 * deploy form matches its `model_catalog` query on the numeric id.
 */
export function modelCatalogCardView(catalog: ModelCatalog) {
  const model = representativeModel(catalog.spec);
  const variantCount = Object.keys(catalog.spec.variants ?? {}).length;
  return {
    id: String(catalog.id),
    name: catalog.metadata.name,
    workspace: catalog.metadata.workspace,
    modelName: model?.name ?? null,
    task: model?.task || null,
    info: model?.info,
    variantCount: variantCount > 1 ? variantCount : null,
  };
}

/**
 * Whether a catalog matches the list search: its name or its representative
 * model's name contains the trimmed, case-insensitive query.
 */
export function matchesCatalogSearch(catalog: ModelCatalog, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const modelName = representativeModel(catalog.spec)?.name ?? "";
  return [catalog.metadata.name ?? "", modelName].some((value) =>
    value.toLowerCase().includes(q),
  );
}
