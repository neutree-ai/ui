import { useShow, useUpdate } from "@refinedev/core";
import yaml from "js-yaml";
import { CircleHelp, Loader2 } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ImageExplorerButton } from "@/domains/endpoint/components/ImageExplorerButton";
import { CatalogModelSlots } from "@/domains/model-catalog/components/CatalogModelSlots";
import { readCatalogEngine } from "@/domains/model-catalog/lib/catalog-model-slots";
import { catalogEditIdentity } from "@/domains/model-catalog/lib/model-catalog-display-edit";
import {
  type ParseCatalogSpecError,
  parseCatalogSpecYaml,
} from "@/domains/model-catalog/lib/parse-catalog-spec-yaml";
import type { ModelCatalog } from "@/domains/model-catalog/types";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { engineNeedsModelSpec } from "@/foundation/model-reference/engine-model-spec";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { PageHeader } from "@/foundation/scene/PageHeader";
import { RecordUpdatedAlert } from "@/foundation/scene/RecordUpdatedAlert";
import {
  editedRecordQueryOptions,
  useEditedRecord,
} from "@/foundation/scene/use-edited-record";
import {
  type ResourceEntity,
  serializeToYaml,
  transformEntityForExport,
} from "@/foundation/scene/yaml-transform";
import { EmptyValue } from "@/foundation/type/EmptyValue";

// Lazy load the YAML editor: it pulls in lowlight/highlight.js for syntax
// highlighting, which this page shouldn't pay for until it actually renders.
const CatalogYamlEditor = lazy(() =>
  import("@/domains/model-catalog/components/CatalogYamlEditor").then(
    (module) => ({
      default: module.CatalogYamlEditor,
    }),
  ),
);

type Translate = ReturnType<typeof useTranslation>["t"];

function describeParseError(e: ParseCatalogSpecError, t: Translate): string {
  switch (e.type) {
    case "syntax":
      return e.message;
    case "notAMapping":
      return t("model_catalogs.edit.invalidSpec", "Spec must be a mapping");
    case "missingSpec":
      return t(
        "model_catalogs.edit.missingSpec",
        "This looks like a ModelCatalog document but has no spec. Paste the whole document, or just the spec body.",
      );
    case "wrongKind":
      return t(
        "model_catalogs.wrongKind",
        'Expected kind ModelCatalog, got "{{kind}}"',
        { kind: e.kind },
      );
    case "nameMismatch":
      return t(
        "model_catalogs.edit.nameMismatch",
        'This document is for "{{actual}}", but you are editing "{{expected}}". Import it as a new catalog instead.',
        { actual: e.actual, expected: e.expected },
      );
    case "workspaceMismatch":
      return t(
        "model_catalogs.edit.workspaceMismatch",
        'This document belongs to workspace "{{actual}}", but this catalog is in "{{expected}}".',
        { actual: e.actual, expected: e.expected },
      );
  }
}

// Catalog edit is a YAML editor over the whole document. Recipe MCs have a
// deeply nested shape (base/variants/features) with no flat field form, and
// every other catalog surface — import, export — speaks whole documents, so
// the editor shows one too: what you see is what a save applies, and a
// document copied from anywhere else pastes in as-is.
//
// A save carries back `spec` plus the metadata that is allowed to change
// (labels, annotations). Identity is immutable — editing name or workspace is
// rejected rather than ignored — and the timestamps are server-owned.
export const ModelCatalogsEdit = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspace } = useParams<{ workspace: string }>();
  const { query } = useShow<ModelCatalog>({
    queryOptions: editedRecordQueryOptions,
  });
  const record = query.data?.data;

  const {
    mutateAsync,
    isLoading: isSaving,
    isSuccess: isSaved,
  } = useUpdate<ModelCatalog>();
  const [specYaml, setSpecYaml] = useState("");
  // The editor's text is the source of truth; the model panel reads this and
  // hands a changed document back, which is serialized straight over the text.
  // Null while the text is not a catalog the panel can work on, which it says
  // so about. Valid YAML is not enough: a bare scalar parses, and handing that
  // over would have the panel report a catalog naming no models rather than
  // text that is not a catalog at all.
  const parsedDoc = useMemo(() => {
    try {
      const loaded = yaml.load(specYaml);

      return loaded && typeof loaded === "object" && !Array.isArray(loaded)
        ? loaded
        : null;
    } catch {
      return null;
    }
  }, [specYaml]);
  // A catalog whose engine runs its own workload names no model, so the panel
  // repoints its workload image instead and the section is titled for that.
  const panelKeys = engineNeedsModelSpec(readCatalogEngine(parsedDoc)?.engine)
    ? "model_catalogs.models"
    : "model_catalogs.images";
  const [error, setError] = useState<string | null>(null);

  const { seeded, recordUpdated } = useEditedRecord({
    query,
    record,
    written: isSaved,
    // Seed through the export helpers so the editor round-trips with YAML
    // export and import: no status, no ids, no server-owned timestamps.
    seed: (opened) =>
      setSpecYaml(
        serializeToYaml([
          transformEntityForExport(opened as unknown as ResourceEntity, {
            removeStatus: true,
            removeIds: true,
            removeTimestamps: true,
            includeCredentials: true,
          }),
        ]),
      ),
  });

  if (query.isLoading || (record && !seeded)) {
    return <Loader className="h-4 text-primary" />;
  }

  if (!record) {
    return <div>{t("pages.error.notFound")}</div>;
  }

  const identity = catalogEditIdentity(record);
  const goToShow = () =>
    navigate(`/${workspace}/model-catalogs/show/${identity.name}`);

  const handleSave = async () => {
    const parsed = parseCatalogSpecYaml(specYaml, {
      name: record.metadata.name,
      workspace: record.metadata.workspace,
    });
    if (!parsed.ok) {
      setError(describeParseError(parsed.error, t));
      return;
    }
    setError(null);
    try {
      await mutateAsync({
        resource: "model_catalogs",
        id: record.metadata.name,
        values: {
          ...record,
          metadata: { ...record.metadata, ...parsed.metadata },
          spec: parsed.spec,
        },
        mutationMode: "pessimistic",
        meta: {
          idColumnName: "metadata->name",
          workspace: record.metadata.workspace,
          workspaced: true,
        },
        successNotification: false,
        errorNotification: false,
      });
      toast.success(t("model_catalogs.edit.saved", "Catalog updated"));
      goToShow();
    } catch (e) {
      toast.error(getErrorMessage(e, t("common.errors.unknown")));
    }
  };

  return (
    <div className="flex flex-col h-full">
      <PageHeader
        title={t("model_catalogs.edit.title", "Edit model catalog")}
      />
      <div className="pt-4 grow overflow-auto">
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-muted-foreground text-xs">
                  {t("common.fields.name", "Name")}
                </div>
                <div className="font-medium">{identity.name}</div>
              </div>
              <div>
                <div className="text-muted-foreground text-xs">
                  {t("common.fields.workspace", "Workspace")}
                </div>
                <div className="font-medium">
                  {identity.workspace || <EmptyValue />}
                </div>
              </div>
            </div>

            {/* The one edit almost every imported catalog needs, lifted out of
            the YAML: the models it names have to point at this workspace's
            registries. It rewrites the text below rather than holding a copy,
            so hand-editing and using the panel stay interchangeable. */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <div className="text-sm font-medium">
                  {t(`${panelKeys}.title`)}
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      aria-label={t(`${panelKeys}.hint`)}
                    >
                      <CircleHelp className="size-3.5" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    align="start"
                    className="max-w-md leading-5"
                  >
                    {t(`${panelKeys}.hint`)}
                  </TooltipContent>
                </Tooltip>
              </div>
              <CatalogModelSlots
                doc={parsedDoc}
                onChange={(nextDoc) =>
                  setSpecYaml(
                    serializeToYaml([nextDoc as Record<string, unknown>]),
                  )
                }
                workspace={identity.workspace}
                imageExplorer={(onApply) => (
                  <ImageExplorerButton
                    workspace={record.metadata.workspace}
                    onApply={onApply}
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-sm font-medium">
                {t("model_catalogs.edit.specLabel", "Catalog (YAML)")}
              </div>
              <p className="text-xs text-muted-foreground">
                {t(
                  "model_catalogs.edit.specHint",
                  "Edit the catalog, or paste a whole ModelCatalog document over it. Spec, labels and annotations are applied; name and workspace cannot change. Invalid recipes surface as a Failed status after saving.",
                )}
              </p>
              <Suspense
                fallback={
                  <div className="h-[28rem] animate-pulse rounded-[var(--nt-radius-input)] border border-[var(--nt-stroke-neutral-trans-3)] bg-muted/40" />
                }
              >
                <CatalogYamlEditor
                  value={specYaml}
                  onChange={setSpecYaml}
                  ariaLabel={t(
                    "model_catalogs.edit.specLabel",
                    "Catalog (YAML)",
                  )}
                />
              </Suspense>
              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>

            {recordUpdated && <RecordUpdatedAlert />}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => goToShow()}>
                {t("buttons.cancel", "Cancel")}
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving && <Loader2 className="size-4 mr-1.5 animate-spin" />}
                {t("buttons.save", "Save")}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
