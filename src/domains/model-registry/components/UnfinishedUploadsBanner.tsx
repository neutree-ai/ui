import { Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { UnfinishedUploadList } from "@/domains/model-registry/components/UnfinishedUploadList";
import {
  useUnfinishedUploads,
  useUploadTaskStates,
  useUploadTasks,
} from "@/domains/model-registry/hooks/use-model-upload";
import type { UploadEntryPoint } from "@/domains/model-registry/lib/model-upload";
import type { ModelUploadTask } from "@/domains/model-registry/lib/model-upload-task";
import { useTranslation } from "@/foundation/lib/i18n";

/** Uploads this browser left unfinished on the registry and no task holds;
 * the activity center shows the ones a task holds. */
export const UnfinishedUploadsBanner = ({
  workspace,
  registry,
  entry,
  onStarted,
}: {
  workspace: string;
  registry: string;
  entry: UploadEntryPoint;
  /** A continued session's task, to show it in the upload dialog. */
  onStarted: (task: ModelUploadTask) => void;
}) => {
  const { t } = useTranslation();
  const target = { workspace, registry };
  const states = useUploadTaskStates(useUploadTasks(target));
  const unfinished = useUnfinishedUploads(
    target,
    entry.kind === "available",
    "page",
  );
  const held = new Set(states.map((s) => s.id));
  const uploads = (unfinished.data ?? []).filter(
    (u) => !held.has(u.session.id),
  );

  if (entry.kind !== "available" || !uploads.length) return null;

  return (
    <Alert data-testid="model-upload-unfinished-banner">
      <Upload className="h-4 w-4" />
      <AlertTitle>
        {t("model_registries.upload.unfinished.bannerTitle", {
          count: uploads.length,
        })}
      </AlertTitle>
      <AlertDescription className="space-y-2">
        <p>{t("model_registries.upload.unfinished.description")}</p>
        <UnfinishedUploadList
          target={target}
          uploads={uploads}
          onStarted={onStarted}
        />
      </AlertDescription>
    </Alert>
  );
};
