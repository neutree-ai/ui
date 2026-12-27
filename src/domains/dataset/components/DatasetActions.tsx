import { useInvalidate, useUpdate } from "@refinedev/core";
import { Ban } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "@/foundation/lib/i18n";
import { displayName } from "@/foundation/role/display-name";
import { ConfirmDialog } from "@/foundation/scene/ConfirmDialog";
import type { DeleteConfirmation } from "@/foundation/scene/DeleteConfirmDialog";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { RowAction } from "@/foundation/scene/Table";
import { canCancelDataset, cancelPayload, isUnfinished } from "../lib/dataset";
import type { Dataset } from "../types";

const CancelContext = createContext<((dataset: Dataset) => void) | null>(null);

/**
 * Holds the cancel confirmation outside any dropdown: a dialog mounted in a
 * menu item is unmounted by the click that closes the menu. Wrap the list and
 * show pages with this.
 */
export function DatasetCancelProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const invalidate = useInvalidate();
  const { mutateAsync } = useUpdate<Dataset>();
  const [target, setTarget] = useState<Dataset | null>(null);
  const [open, setOpen] = useState(false);

  const cancel = async (dataset: Dataset) => {
    const { name, workspace } = dataset.metadata;
    try {
      const { data } = await mutateAsync({
        resource: "datasets",
        id: name,
        values: cancelPayload(dataset),
        mutationMode: "pessimistic",
        meta: { idColumnName: "metadata->name", workspaced: true, workspace },
        successNotification: false,
        errorNotification: false,
      });
      // A PATCH the server matches to no row answers with an empty list.
      if (!data) throw new Error(t("datasets.cancel.noPermission"));
      toast.success(t("datasets.cancel.success"));
    } catch (error) {
      toast.error(getErrorMessage(error, t("datasets.cancel.failed")));
    }
    await invalidate({
      resource: "datasets",
      id: name,
      invalidates: ["list", "detail"],
    });
  };

  return (
    <CancelContext.Provider
      value={(dataset) => {
        setTarget(dataset);
        setOpen(true);
      }}
    >
      {children}
      {target && (
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title={t("datasets.cancel.title")}
          description={t("datasets.cancel.description", {
            name: displayName(target.metadata),
          })}
          okText={t("datasets.cancel.confirm")}
          okButtonVariant="destructive"
          cancelText={t("datasets.cancel.keep")}
          onConfirm={() => cancel(target)}
        />
      )}
    </CancelContext.Provider>
  );
}

/** Menu item that asks before it cancels; absent once the dataset is final. */
export function DatasetCancelAction({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();
  const requestCancel = useContext(CancelContext);
  if (!isUnfinished(dataset)) return null;

  return (
    <RowAction
      icon={<Ban size={16} />}
      title={t("datasets.cancel.action")}
      disabled={!canCancelDataset(dataset)}
      onClick={() => requestCancel?.(dataset)}
    />
  );
}

/** Deleting never waits for the job, so there is no force option. */
export const useDatasetDeleteConfirmation = (): DeleteConfirmation => {
  const { t } = useTranslation();
  return {
    description: t("datasets.delete.description"),
    allowForceDelete: false,
  };
};
