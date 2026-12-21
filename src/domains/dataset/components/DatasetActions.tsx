import type { ReactNode } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import { displayName } from "@/foundation/role/display-name";
import type { DeleteConfirmation } from "@/foundation/scene/DeleteConfirmDialog";
import {
  ResourceCancelAction,
  ResourceCancelProvider,
} from "@/foundation/scene/ResourceCancel";
import { canCancelDataset, isUnfinished } from "../lib/dataset";
import type { Dataset } from "../types";

/** Wrap the list and show pages with this. */
export function DatasetCancelProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <ResourceCancelProvider
      resource="datasets"
      texts={{
        title: t("datasets.cancel.title"),
        description: ({ metadata }) =>
          t("datasets.cancel.description", { name: displayName(metadata) }),
        confirm: t("datasets.cancel.confirm"),
        keep: t("datasets.cancel.keep"),
        success: t("datasets.cancel.success"),
        failed: t("datasets.cancel.failed"),
        noRow: t("datasets.cancel.noPermission"),
      }}
    >
      {children}
    </ResourceCancelProvider>
  );
}

/** Absent once the dataset is final. */
export function DatasetCancelAction({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();
  if (!isUnfinished(dataset)) return null;
  return (
    <ResourceCancelAction
      record={dataset}
      title={t("datasets.cancel.action")}
      disabled={!canCancelDataset(dataset)}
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
