import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ModelUploadDialog } from "@/domains/model-registry/components/ModelUploadDialog";
import { useInvalidateRegistryModels } from "@/domains/model-registry/hooks/use-invalidate-registry-models";
import {
  useUploadTask,
  useUploadTaskState,
  useUploadUnloadWarning,
} from "@/domains/model-registry/hooks/use-model-upload";
import type { UploadEntryPoint } from "@/domains/model-registry/lib/model-upload";
import { useTranslation } from "@/foundation/lib/i18n";

/** The "Upload model" button on a registry page, and its dialog. While an
 * upload runs, the button shows its progress. */
export const ModelUploadAction = ({
  workspace,
  registry,
  entry,
  onViewModel,
}: {
  workspace: string;
  registry: string;
  entry: UploadEntryPoint;
  onViewModel?: (name: string, version: string) => void;
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const target = { workspace, registry };
  const task = useUploadTask(target);
  const state = useUploadTaskState(task);
  const invalidateModels = useInvalidateRegistryModels();
  const announced = useRef<string | null>(null);

  const running = state?.phase === "uploading" || state?.phase === "completing";
  useUploadUnloadWarning(running);

  useEffect(() => {
    if (
      state?.phase !== "completed" ||
      !state.result ||
      announced.current === state.id
    )
      return;
    announced.current = state.id;
    invalidateModels(workspace, registry);
    toast.success(
      t("model_registries.upload.success", {
        tag: `${state.result.name}:${state.result.version}`,
      }),
    );
  }, [state, workspace, registry, invalidateModels, t]);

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
        {state?.phase === "uploading"
          ? t("model_registries.upload.actionProgress", {
              percent: state.percent,
            })
          : t("model_registries.upload.action")}
      </Button>
      {entry.kind === "available" ? (
        <ModelUploadDialog
          open={open}
          onOpenChange={setOpen}
          target={target}
          onViewModel={onViewModel}
        />
      ) : null}
    </>
  );
};
