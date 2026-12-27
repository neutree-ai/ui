import { useSelect } from "@refinedev/core";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import {
  type CatalogModelSlot,
  engineVersionOptions,
  namedSlotRegistry,
  readCatalogEngine,
  readCatalogImageSlots,
  readCatalogModelSlots,
  slotKey,
  slotModelView,
  writeCatalogEngineVersion,
  writeCatalogImageSlot,
  writeCatalogModelSlot,
} from "@/domains/model-catalog/lib/catalog-model-slots";
import { useTranslation } from "@/foundation/lib/i18n";
import { engineNeedsModelSpec } from "@/foundation/model-reference/engine-model-spec";
import { registryUnavailability } from "@/foundation/model-reference/model-registry-availability";
import { RegistryModelListFooter } from "@/foundation/model-reference/RegistryModelListFooter";
import { registryModelLabel } from "@/foundation/model-reference/registry-model-display";
import { useRegistryModelPages } from "@/foundation/model-reference/use-registry-model-pages";
import { useRegistryModelVersion } from "@/foundation/model-reference/use-registry-model-version";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import type { Metadata } from "@/foundation/types/basic-types";

/**
 * Both columns hold a name, so they are sized alike rather than letting the
 * picker stretch to the page. The left one has to fit "registry / model" on one
 * line, which is the longer of the two; `minmax(0, …)` lets both collapse on a
 * narrow screen instead of overflowing.
 */
const SLOT_ROW =
  "grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[minmax(0,22rem)_minmax(0,32rem)] sm:items-center sm:gap-3";
/** A registry's listing does not change under the user mid-edit, and every slot
 * reads the same one. */
const MODEL_STALE_TIME = 30_000;

type RegistryRef = {
  metadata: Metadata;
  status?: { phase?: string } | null;
};

type EngineRef = {
  metadata: Metadata;
  spec: { versions: { version: string }[] };
};

/**
 * Repoints a catalog's models at models in this workspace's registries.
 *
 * An imported catalog names its author's registry, so it cannot be deployed as
 * it arrives. Fixing that by hand means knowing the local names and knowing
 * where they sit in a recipe document — which is what sent users to the CLI and
 * then to the YAML.
 *
 * Takes a parsed document and hands one back, leaving the caller to own the
 * text: the edit page round-trips its editor, and an import dialog holding a
 * multi-document stream can drive one document at a time.
 *
 * A catalog whose engine runs its own workload (Flex) names no model, so for
 * one of those the panel offers its workload images instead.
 */
export function CatalogModelSlots({
  doc,
  onChange,
  workspace,
  imageExplorer,
}: {
  /** The parsed catalog, or null when the text it came from does not parse. */
  doc: unknown;
  onChange: (nextDoc: unknown) => void;
  workspace: string;
  /** Rendered beside each workload image input, handed a way to replace the
   * image. The caller supplies it because finding an image is the endpoint
   * domain's, which this one may not import. */
  imageExplorer?: (onApply: (image: string) => void) => ReactNode;
}) {
  const { t } = useTranslation();
  const engine = useMemo(() => readCatalogEngine(doc), [doc]);

  if (doc === null) {
    return (
      <p className="text-xs text-muted-foreground">
        {t("model_catalogs.models.unparsable")}
      </p>
    );
  }

  return (
    <div className="space-y-3" data-testid="catalog-model-slots">
      {engine && (
        <EngineVersionRow
          doc={doc}
          onChange={onChange}
          workspace={workspace}
          engine={engine}
        />
      )}
      {engineNeedsModelSpec(engine?.engine) ? (
        <ModelSlotRows doc={doc} onChange={onChange} workspace={workspace} />
      ) : (
        <ImageSlotRows
          doc={doc}
          onChange={onChange}
          imageExplorer={imageExplorer}
        />
      )}
    </div>
  );
}

type SlotRowsProps = {
  doc: unknown;
  onChange: (nextDoc: unknown) => void;
};

/**
 * The engine version a catalog deploys with. Only the versions of the engine it
 * already names: switching engine outright would invalidate every engine arg
 * the catalog carries, so the engine is shown as a fact and only its version
 * is a choice.
 */
function EngineVersionRow({
  doc,
  onChange,
  workspace,
  engine,
}: SlotRowsProps & {
  workspace: string;
  engine: { engine: string; version: string };
}) {
  const { t } = useTranslation();
  const engines = useSelect<EngineRef>({
    resource: "engines",
    meta: { workspace, workspaced: true },
  });

  const options = useMemo(
    () => engineVersionOptions(engines.query.data?.data ?? [], engine.engine),
    [engines.query.data, engine.engine],
  );

  return (
    <div data-testid="catalog-engine-version" className={SLOT_ROW}>
      <div className="min-w-0">
        <div className="truncate text-sm">
          {t("model_catalogs.models.engine")}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {engine.engine}
        </div>
      </div>
      <Combobox
        asField={false}
        value={engine.version}
        placeholder={t("model_catalogs.models.selectEngineVersion")}
        disabled={engines.query.isLoading || options.length === 0}
        options={options}
        onChange={(version) =>
          onChange(writeCatalogEngineVersion(doc, version))
        }
      />
    </div>
  );
}

/** One registry picker, then a model picker per slot the catalog names. */
function ModelSlotRows({
  doc,
  onChange,
  workspace,
}: SlotRowsProps & { workspace: string }) {
  const { t } = useTranslation();
  const [chosenRegistry, setChosenRegistry] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Set when a model is picked and cleared once its parameters land, which is
  // the only thing this drives; see the effect below.
  // Carries the registry it was picked from: the combobox above is free to
  // move while the detail read is in flight, and a read keyed on the current
  // registry would either fetch a different registry's model or stop fetching
  // altogether — and then write `info` under a registry the model never came
  // from.
  const [pending, setPending] = useState<{
    slot: CatalogModelSlot;
    registry: string;
    model: string;
  } | null>(null);

  const slots = useMemo(() => readCatalogModelSlots(doc), [doc]);

  // The availability rules read only `status.phase` and the deletion stamp, so
  // this deliberately does not ask for `visibility` (MODEL_REGISTRY_SELECT).
  // The cost is that this picker cannot warn that a public registry's model is
  // fetched at deploy time, the way the endpoint form does.
  const registries = useSelect<RegistryRef>({
    resource: "model_registries",
    meta: { workspace, workspaced: true },
  });
  const registryRows = registries.query.data?.data;

  // Start on the registry the catalog already names, so the models listed are
  // the ones being replaced rather than an unrelated first row. Derived rather
  // than seeded into state, so there is no render where the picker is empty.
  const registry = chosenRegistry ?? namedSlotRegistry(slots, registryRows);

  const models = useRegistryModelPages({
    workspace,
    registry,
    search: search || undefined,
    staleTime: MODEL_STALE_TIME,
  });

  const pendingVersion = useRegistryModelVersion(
    pending
      ? {
          workspace,
          registry: pending.registry,
          model: pending.model,
        }
      : {},
  );
  const pendingInfo = pendingVersion.model?.info;
  const pendingSettled = Boolean(pending) && !pendingVersion.isLoading;

  const registryOptions = useMemo(
    () =>
      (registryRows ?? []).map((row) => {
        const unavailable = registryUnavailability(row);

        return {
          label: row.metadata.name,
          value: row.metadata.name,
          disabled: Boolean(unavailable),
          description: unavailable
            ? t(`common.modelRegistry.${unavailable}`)
            : undefined,
        };
      }),
    [registryRows, t],
  );

  // One list, shared by every slot's picker — they all show the same registry.
  const modelOptions = useMemo(
    () =>
      models.models.map((model) => ({
        label: registryModelLabel(model),
        value: model.name,
      })),
    [models.models],
  );

  // A model's static parameters are only in the detail read, so the pick lands
  // first and they follow. A read that settles with nothing writes nothing: the
  // pick already dropped the previous model's, which is the honest answer for a
  // registry that reports none.
  useEffect(() => {
    if (!pendingSettled || !pending) return;

    if (pendingInfo) {
      onChange(
        writeCatalogModelSlot(doc, pending.slot, {
          registry: pending.registry,
          name: pending.model,
          info: pendingInfo,
        }),
      );
    }
    setPending(null);
  }, [pendingSettled, pendingInfo, pending, doc, onChange]);

  const handlePick = (slot: CatalogModelSlot, modelName: string) => {
    // No version: a pinned one becomes part of the served name of every
    // endpoint deployed from this catalog. The YAML states one where a
    // specific version is meant.
    onChange(
      writeCatalogModelSlot(doc, slot, {
        registry,
        name: modelName,
      }),
    );
    setPending({ slot, registry, model: modelName });
  };

  if (slots.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        {t("model_catalogs.models.none")}
      </p>
    );
  }

  return (
    <>
      <div className={SLOT_ROW}>
        <div className="text-sm">
          {t("model_catalogs.models.registryLabel")}
        </div>
        <Combobox
          asField={false}
          value={registry}
          onChange={setChosenRegistry}
          placeholder={t("model_catalogs.models.selectRegistry")}
          disabled={registries.query.isLoading}
          options={registryOptions}
        />
      </div>

      <div className="space-y-2">
        {slots.map((slot) => {
          const { current, selected } = slotModelView(slot);
          return (
            <div
              key={slotKey(slot)}
              data-testid={`catalog-model-slot-${slotKey(slot)}`}
              className={SLOT_ROW}
            >
              <div className="min-w-0">
                <div className="truncate text-sm">
                  {slot.kind === "catalog"
                    ? t("model_catalogs.models.catalogModel")
                    : slot.key}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {current ? (
                    <>
                      {current.registry ?? <EmptyValue />} /{" "}
                      {current.name ?? <EmptyValue />}
                    </>
                  ) : (
                    t("model_catalogs.models.unset")
                  )}
                </div>
              </div>
              <Combobox
                asField={false}
                value={selected}
                placeholder={t("model_catalogs.models.selectModel")}
                disabled={!registry}
                shouldFilter={false}
                onSearchChange={setSearch}
                onChange={(value) => handlePick(slot, value)}
                options={modelOptions}
                footer={<RegistryModelListFooter list={models} />}
                onEndReached={models.loadMore}
              />
            </div>
          );
        })}
      </div>

      {models.error && models.models.length === 0 && (
        <p className="text-xs text-destructive">
          {t("model_catalogs.models.listFailed")}
        </p>
      )}
    </>
  );
}

/** A text input per workload image the catalog asks for, with the explorer
 * beside it. */
function ImageSlotRows({
  doc,
  onChange,
  imageExplorer,
}: SlotRowsProps & {
  imageExplorer?: (onApply: (image: string) => void) => ReactNode;
}) {
  const { t } = useTranslation();
  const slots = useMemo(() => readCatalogImageSlots(doc), [doc]);

  if (slots.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        {t("model_catalogs.images.none")}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {slots.map((slot) => {
        const apply = (image: string) =>
          onChange(writeCatalogImageSlot(doc, slot.index, image));

        return (
          <div
            key={slot.index}
            data-testid={`catalog-image-slot-${slot.index}`}
            className={SLOT_ROW}
          >
            <div className="truncate text-sm">{slot.label}</div>
            <div className="flex min-w-0 gap-2">
              <Input
                aria-label={slot.label}
                value={slot.image}
                placeholder={t("model_catalogs.images.placeholder")}
                onChange={(e) => apply(e.target.value)}
                className="min-w-0"
              />
              {imageExplorer?.(apply)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
