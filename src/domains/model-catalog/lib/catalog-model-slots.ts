import {
  isMapping,
  looksLikeDocument,
  type Mapping,
} from "@/domains/model-catalog/lib/parse-catalog-spec-yaml";
import { writesWorkloadImage } from "@/foundation/recipe/image-feature";
import { isRecipeShape } from "@/foundation/recipe/normalize";
import type { RecipeFeature, RecipeInputSpec } from "@/foundation/recipe/types";
import type { ModelSpec } from "@/foundation/types/serving-types";

/**
 * Every place a catalog names a model, and how to repoint one.
 *
 * A catalog written elsewhere names its author's registry, so the one edit
 * almost every imported catalog needs is "point these at my copies". That is a
 * small, bounded, repetitive change — and the only part of a catalog most users
 * ever need to touch — which is why it gets a form of its own while the rest of
 * the document stays YAML.
 *
 * Where the models are follows from the catalog's shape, which the server
 * enforces (`internal/recipe/validate.go`): a recipe declares one model per
 * variant and may not carry a top-level one, and a plain catalog carries
 * exactly one. There is no inheritance to model — a variant without a model is
 * a document the server refuses, not a variant serving the catalog's model.
 *
 * Everything here reads and returns the parsed document. Callers own the text.
 */

/** The document's spec, whether the input is a whole ModelCatalog or a bare
 * spec — the editor shows the former and users paste both. */
function specOf(doc: unknown): Mapping | null {
  if (!isMapping(doc)) return null;
  if (!looksLikeDocument(doc)) return doc;

  return isMapping(doc.spec) ? doc.spec : null;
}

export type CatalogModelSlot =
  | { kind: "catalog"; model: ModelSpec | null }
  | { kind: "variant"; key: string; model: ModelSpec | null };

/** Stable enough to key a list and address a test id; not parsed back. */
export const slotKey = (slot: CatalogModelSlot) =>
  slot.kind === "catalog" ? "catalog" : `variant.${slot.key}`;

/**
 * Reads every model slot out of a parsed catalog document.
 *
 * A slot with a null model is one the document leaves unnamed. That is not a
 * legal stored state, so it means the text is mid-edit or hand-broken — which
 * is exactly when the picker is worth offering.
 */
export function readCatalogModelSlots(doc: unknown): CatalogModelSlot[] {
  const spec = specOf(doc);
  if (!spec) return [];

  const modelOf = (holder: Mapping) =>
    isMapping(holder.model) ? (holder.model as ModelSpec) : null;

  // `isRecipeShape` only asks whether there is anything under `variants`, which
  // a half-typed document can satisfy with a string or a list — and indexing
  // those yields one bogus variant per character. The text here is mid-edit by
  // definition, so the shape is checked before it is trusted.
  if (
    !isMapping(spec.variants) ||
    !isRecipeShape(spec as Pick<RecipeInputSpec, "variants">)
  ) {
    return [{ kind: "catalog", model: modelOf(spec) }];
  }

  return Object.entries(spec.variants).map(([key, variant]) => ({
    kind: "variant" as const,
    key,
    model: isMapping(variant) ? modelOf(variant) : null,
  }));
}

/**
 * The engine a catalog deploys with. There is one for the whole catalog —
 * variants carry a model and resources, never an engine (`compose.ts` reads
 * `recipe.engine` off the spec's top level for both shapes).
 */
export function readCatalogEngine(
  doc: unknown,
): { engine: string; version: string } | null {
  const spec = specOf(doc);
  if (!spec || !isMapping(spec.engine)) return null;

  const { engine, version } = spec.engine;

  return typeof engine === "string" && engine
    ? { engine, version: typeof version === "string" ? version : "" }
    : null;
}

/**
 * Returns the document deploying with another version of the same engine.
 *
 * Only the version moves. Switching engine outright would invalidate every
 * engine arg the catalog carries — base, per-variant and per-feature — and
 * there is nothing here that could rewrite those, so the engine name is
 * presented as a fact rather than a choice.
 */
export function writeCatalogEngineVersion(
  doc: unknown,
  version: string,
): unknown {
  const spec = specOf(doc);
  if (!spec || !isMapping(spec.engine)) return doc;

  const nextSpec = { ...spec, engine: { ...spec.engine, version } };

  return spec === doc ? nextSpec : { ...(doc as Mapping), spec: nextSpec };
}

/** What choosing a model in the picker establishes. Everything else the slot
 * already holds is kept — `file` in particular, which no registry reports and
 * which a user repointing a GGUF catalog at their own copy still needs. */
type CatalogModelSelection = {
  registry: string;
  name: string;
  version?: string;
  info?: ModelSpec["info"];
};

/**
 * Returns the document with one slot repointed at the selected model.
 *
 * The static parameters are replaced rather than merged, so the previous
 * model's are never left standing under the new one's name; a selection that
 * carries none leaves the field off entirely.
 */
export function writeCatalogModelSlot(
  doc: unknown,
  slot: CatalogModelSlot,
  selection: CatalogModelSelection,
): unknown {
  const spec = specOf(doc);
  if (!spec) return doc;

  const repoint = (holder: Mapping): Mapping => {
    // `info` and `version` belong to the model being replaced, and are dropped
    // before the spread rather than overwritten with undefined: a document
    // that keeps neither carries no key for them, which is right for any
    // consumer, not only for a serializer that erases undefined values.
    const {
      info: _replaced,
      version: _repointed,
      ...kept
    } = isMapping(holder.model) ? holder.model : {};

    return {
      ...holder,
      model: {
        ...kept,
        registry: selection.registry,
        name: selection.name,
        ...(selection.version === undefined
          ? {}
          : { version: selection.version }),
        ...(selection.info ? { info: selection.info } : {}),
      },
    };
  };

  let nextSpec: Mapping;

  if (slot.kind === "catalog") {
    nextSpec = repoint(spec);
  } else {
    const variants = isMapping(spec.variants) ? spec.variants : null;
    const variant = variants?.[slot.key];

    if (!variants || !isMapping(variant)) return doc;

    nextSpec = {
      ...spec,
      variants: { ...variants, [slot.key]: repoint(variant) },
    };
  }

  return spec === doc ? nextSpec : { ...(doc as Mapping), spec: nextSpec };
}

/**
 * A recipe feature whose input is the whole workload image, as one row of the
 * panel. `index` addresses the feature in `spec.features`, which is a list.
 */
type CatalogImageSlot = {
  index: number;
  label: string;
  image: string;
};

/**
 * Reads every workload image a catalog asks the deployer for.
 *
 * An engine that runs its own workload names no model — a Flex catalog's
 * variants carry `name: "-"` — so what an imported one needs repointed is the
 * image, which lives as the default of the feature that fills the `image`
 * engine argument. The default is routinely a placeholder such as
 * `<your-registry>/…`, and it is what every endpoint deployed from the catalog
 * starts from.
 */
export function readCatalogImageSlots(doc: unknown): CatalogImageSlot[] {
  const spec = specOf(doc);
  if (!spec || !Array.isArray(spec.features)) return [];

  return spec.features.flatMap((feature, index) => {
    if (!isMapping(feature) || !writesWorkloadImage(feature as RecipeFeature)) {
      return [];
    }

    const { name, display_name: displayName, input } = feature as RecipeFeature;
    const image = input?.default;

    return [
      {
        index,
        label: displayName || name,
        image: typeof image === "string" ? image : "",
      },
    ];
  });
}

/** Returns the document with one image feature defaulting to `image`. */
export function writeCatalogImageSlot(
  doc: unknown,
  index: number,
  image: string,
): unknown {
  const spec = specOf(doc);
  if (!spec || !Array.isArray(spec.features)) return doc;

  const feature = spec.features[index];
  if (!isMapping(feature)) return doc;

  const input = isMapping(feature.input) ? feature.input : {};
  const features = spec.features.map((current, i) =>
    i === index ? { ...feature, input: { ...input, default: image } } : current,
  );
  const nextSpec = { ...spec, features };

  return spec === doc ? nextSpec : { ...(doc as Mapping), spec: nextSpec };
}

/** The version options for the catalog's engine: those its engine record declares. */
export function engineVersionOptions(
  engines: {
    metadata: { name: string };
    spec: { versions: { version: string }[] };
  }[],
  engine: string,
) {
  const declared = engines.find((row) => row.metadata.name === engine);
  return (declared?.spec.versions ?? []).map(({ version }) => ({
    label: version,
    value: version,
  }));
}

/**
 * The registry the panel starts on: the first one a slot names, when the
 * workspace lists it, so the models shown are the ones being replaced; else
 * none.
 */
export function namedSlotRegistry(
  slots: CatalogModelSlot[],
  registries: { metadata: { name: string } }[] | undefined,
): string {
  const named = slots.find((slot) => slot.model?.registry)?.model?.registry;
  return named && registries?.some((row) => row.metadata.name === named)
    ? named
    : "";
}

/**
 * A slot as its row shows it: the current registry and model (each null when
 * blank, the whole null when unnamed) and the model name its picker selects.
 */
export function slotModelView(slot: CatalogModelSlot) {
  return {
    current: slot.model
      ? { registry: slot.model.registry || null, name: slot.model.name || null }
      : null,
    selected: slot.model?.name ?? "",
  };
}
