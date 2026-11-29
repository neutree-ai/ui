import type { TFunction } from "i18next";
import type { ModelRegistry } from "@/domains/model-registry/types";
import type {
  ModelAliasConflict,
  ModelReference,
  RegistryModel,
  RegistryModelVersion,
} from "@/foundation/types/model-types";

/**
 * The one phase in which a referring endpoint serves traffic. Marking is
 * decided by what a phase is not, so a phase added on the server reads as worth
 * a second look rather than as "in service".
 */
const SERVING_PHASE = "Running";

/**
 * One row per version of each listed model, keyed `model:version`; a blank
 * alias, size or creation time is null.
 */
export function registryModelRows(models: RegistryModel[]) {
  return models.flatMap((model) =>
    model.versions.map((version) => ({
      key: `${model.name}:${version.name}`,
      model: model.name,
      version: version.name,
      alias: version.alias || null,
      size: version.size || null,
      createdAt: version.creation_time || null,
    })),
  );
}

/**
 * What the model drawer shows of its registry and resolved version. The alias
 * is left out for a public registry, whose models carry none; blank values and
 * an unselected visibility are null.
 */
export function modelDrawerView(
  registry: ModelRegistry,
  version: RegistryModelVersion | null | undefined,
) {
  return {
    registryName: registry.metadata.name,
    showsAlias: registry.visibility !== "public",
    visibility: registry.visibility ?? null,
    version: version
      ? {
          name: version.name,
          size: version.size || null,
          alias: version.alias || null,
          createdAt: version.creation_time || null,
        }
      : null,
  };
}

/**
 * The list items of what blocks a model delete, keyed by kind, workspace, name
 * and variant. The phase is the server's own word; `serving` is false for any
 * phase but Running.
 */
export function modelReferenceItems(references: ModelReference[]) {
  return references.map((reference) => ({
    key: `${reference.kind}/${reference.workspace}/${reference.name}/${
      reference.variant ?? ""
    }`,
    kind: reference.kind,
    workspace: reference.workspace,
    name: reference.name,
    variant: reference.variant || null,
    phase: reference.phase || null,
    serving: reference.phase === SERVING_PHASE,
  }));
}

/**
 * Names what an alias collided with: another model version, or a physical
 * model name (which has no version) it would shadow.
 */
export function aliasConflictMessage(
  conflict: ModelAliasConflict,
  t: TFunction,
) {
  return conflict.version
    ? t("model_registries.models.edit.conflictModel", {
        name: conflict.name,
        version: conflict.version,
      })
    : t("model_registries.models.edit.conflictModelName", {
        name: conflict.name,
      });
}
