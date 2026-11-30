import { useGo } from "@refinedev/core";
import { Pencil, Rocket, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import EndpointEngine from "@/domains/endpoint/components/EndpointEngine";
import ModelTask from "@/domains/endpoint/components/ModelTask";
import { ModelInfoBadges } from "@/domains/model-catalog/components/ModelInfoBadges";
import { modelCatalogCardView } from "@/domains/model-catalog/lib/model-catalog-display-list";
import { modelCatalogPhases } from "@/domains/model-catalog/lib/phases";
import type { ModelCatalog } from "@/domains/model-catalog/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { useDeleteHelper } from "@/foundation/scene/use-delete-helper";

type Props = {
  catalog: ModelCatalog;
  showWorkspace?: boolean;
};

export const ModelCatalogCard = ({ catalog, showWorkspace }: Props) => {
  const { t } = useTranslation();
  const go = useGo();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const {
    id,
    name,
    workspace: recordWorkspace,
    ...view
  } = modelCatalogCardView(catalog);

  // model_catalogs is keyed by metadata->name (idColumnName), so the delete key
  // is the catalog name, not the numeric id — passing id soft-deletes nothing.
  const { mutate: deleteCatalog, isLoading: isDeleting } = useDeleteHelper(
    "model_catalogs",
    name,
    { workspace: recordWorkspace },
  );

  // The model_catalogs resource is keyed by metadata->name (idColumnName), so
  // show/edit routes take the catalog name. The deploy form, however, matches
  // its `?model_catalog=` param against the numeric catalog.id — keep both.
  const goShow = () =>
    go({
      to: `/${recordWorkspace}/model-catalogs/show/${name}`,
      type: "push",
    });

  const goDeploy = () =>
    go({
      to: `/${recordWorkspace}/endpoints/create`,
      query: { model_catalog: id },
      type: "push",
    });

  const goEdit = () =>
    go({
      to: `/${recordWorkspace}/model-catalogs/edit/${name}`,
      type: "push",
    });

  return (
    <Card
      data-testid="model-catalog-card"
      data-name={name}
      className="flex flex-col h-full hover:border-primary/40 transition-colors"
    >
      <CardContent className="flex flex-col gap-3 flex-1 pt-5">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <button
            type="button"
            onClick={goShow}
            className="min-w-0 flex-1 break-all text-left font-medium leading-tight hover:text-primary hover:underline"
          >
            {name}
          </button>
          <div className="shrink-0 whitespace-nowrap">
            <PhaseStatus status={catalog.status} phases={modelCatalogPhases} />
          </div>
        </div>

        {view.modelName != null ? (
          <div className="text-xs font-mono text-muted-foreground break-all">
            {view.modelName}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5">
          {view.task ? <ModelTask task={view.task} /> : null}
          {view.variantCount ? (
            <span className="text-xs text-muted-foreground">
              {t("model_catalogs.card.variantCount", "{{count}} variants", {
                count: view.variantCount,
              })}
            </span>
          ) : null}
        </div>

        <ModelInfoBadges info={view.info} />

        <div className="text-xs text-muted-foreground mt-auto">
          <EndpointEngine spec={catalog.spec} metadata={catalog.metadata} />
        </div>

        {showWorkspace ? (
          <div className="text-xs text-muted-foreground">
            {t("common.fields.workspace", "Workspace")}: {recordWorkspace}
          </div>
        ) : null}
      </CardContent>

      <div className="flex items-center gap-2 border-t px-4 py-2.5">
        <Button size="sm" className="flex-1" onClick={goDeploy}>
          <Rocket className="size-4 mr-1.5" />
          {t("model_catalogs.card.deploy", "Deploy")}
        </Button>
        <Button size="sm" variant="outline" onClick={goShow}>
          {t("model_catalogs.card.details", "Details")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={goEdit}
          aria-label={t("buttons.edit", "Edit")}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:text-destructive"
          onClick={() => setConfirmOpen(true)}
          aria-label={t("buttons.delete", "Delete")}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("model_catalogs.card.deleteTitle", "Delete model catalog")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("model_catalogs.card.deleteDescription", {
                name,
                defaultValue: `Delete "${name}"? This cannot be undone.`,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t("buttons.cancel", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={() => {
                deleteCatalog();
                setConfirmOpen(false);
              }}
            >
              {t("buttons.delete", "Delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};
