import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ModelUploadDialog } from "@/domains/model-registry/components/ModelUploadDialog";
import { useInvalidateRegistryModels } from "@/domains/model-registry/hooks/use-invalidate-registry-models";
import {
  useUploadTaskStates,
  useUploadTasks,
  useUploadUnloadWarning,
} from "@/domains/model-registry/hooks/use-model-upload";
import {
  percent,
  type UploadEntryPoint,
} from "@/domains/model-registry/lib/model-upload";
import { useTranslation } from "@/foundation/lib/i18n";

/** The "Upload model" button on a registry page, and its dialog. While
 * uploads run, the button shows how many and their overall progress. */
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
  const states = useUploadTaskStates(useUploadTasks(target));
  const invalidateModels = useInvalidateRegistryModels();
  const announced = useRef(new Set<string>());

  const uploading = states.filter((s) => s.phase === "uploading");
  const running = states.some(
    (s) => s.phase === "uploading" || s.phase === "completing",
  );
  useUploadUnloadWarning(running);

  useEffect(() => {
    for (const state of states) {
      if (
        state.phase !== "completed" ||
        !state.result ||
        announced.current.has(state.id)
      )
        continue;
      announced.current.add(state.id);
      invalidateModels(workspace, registry);
      toast.success(
        t("model_registries.upload.success", {
          tag: `${state.result.name}:${state.result.version}`,
        }),
      );
    }
  }, [states, workspace, registry, invalidateModels, t]);

  const overall = percent(
    uploading.reduce((n, s) => n + s.sentBytes, 0),
    uploading.reduce((n, s) => n + s.totalBytes, 0),
  );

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
        {uploading.length > 1
          ? t("model_registries.upload.actionProgressMany", {
              count: uploading.length,
              percent: overall,
            })
          : uploading.length === 1
            ? t("model_registries.upload.actionProgress", { percent: overall })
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
