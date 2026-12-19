import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ModelUploadDialog } from "@/domains/model-registry/components/ModelUploadDialog";
import { useInvalidateRegistryModels } from "@/domains/model-registry/hooks/use-invalidate-registry-models";
import {
  useUploadTaskStates,
  useUploadTasks,
  useUploadUnloadWarning,
} from "@/domains/model-registry/hooks/use-model-upload";
import {
  type UploadEntryPoint,
  uploadingSummary,
} from "@/domains/model-registry/lib/model-upload";
import type {
  ModelUploadTask,
  UploadTaskState,
} from "@/domains/model-registry/lib/model-upload-task";
import { useTranslation } from "@/foundation/lib/i18n";

const transfer = ({
  id,
  phase,
  sentBytes,
  totalBytes,
  result,
}: UploadTaskState) => ({
  id,
  phase,
  sentBytes,
  totalBytes,
  published: phase === "completed" && !!result,
});

/** The "Upload model" button on a registry page, and its dialog. While
 * uploads run, the button shows how many and their overall progress. */
export const ModelUploadAction = ({
  workspace,
  registry,
  entry,
  onViewModel,
  focusUpload,
  onFocusHandled,
}: {
  workspace: string;
  registry: string;
  entry: UploadEntryPoint;
  onViewModel?: (name: string, version: string) => void;
  /** A session id to open the dialog at, as linked from the activity center. */
  focusUpload?: string | null;
  onFocusHandled?: () => void;
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const target = { workspace, registry };
  const tasks = useUploadTasks(target);
  const states = useUploadTaskStates(tasks, transfer);
  const uploading = uploadingSummary(states);
  const [focus, setFocus] = useState<ModelUploadTask | undefined>();
  const invalidateModels = useInvalidateRegistryModels();
  const announced = useRef(new Set<string>());

  useUploadUnloadWarning(
    states.some((s) => s.phase === "uploading" || s.phase === "completing"),
  );

  useEffect(() => {
    for (const state of states) {
      if (!state.published || announced.current.has(state.id)) continue;
      announced.current.add(state.id);
      // The activity center announces the outcome.
      invalidateModels(workspace, registry);
    }
  }, [states, workspace, registry, invalidateModels]);

  useEffect(() => {
    if (!focusUpload || entry.kind !== "available") return;
    const task = tasks.find((x) => x.getState().id === focusUpload);
    if (task) {
      setFocus(task);
      setOpen(true);
    }
    onFocusHandled?.();
  }, [focusUpload, entry.kind, tasks, onFocusHandled]);

  if (entry.kind === "hidden") return null;

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={entry.kind !== "available"}
        title={
          entry.kind === "registryUnavailable"
            ? t("model_registries.upload.registryUnavailable")
            : undefined
        }
        data-testid="model-upload-open"
      >
        <Upload className="mr-1.5 h-4 w-4" />
        {uploading.count > 1
          ? t("model_registries.upload.actionProgressMany", {
              count: uploading.count,
              percent: uploading.percent,
            })
          : uploading.count === 1
            ? t("model_registries.upload.actionProgress", {
                percent: uploading.percent,
              })
            : t("model_registries.upload.action")}
      </Button>
      {entry.kind === "available" ? (
        <ModelUploadDialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setFocus(undefined);
          }}
          target={target}
          focus={focus}
          onViewModel={onViewModel}
        />
      ) : null}
    </>
  );
};
