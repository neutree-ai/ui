import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingIcon } from "@/components/ui/loading";
import { DirectoryPicker } from "@/domains/model-registry/components/DirectoryPicker";
import { ModelUploadForm } from "@/domains/model-registry/components/ModelUploadForm";
import { ModelUploadProgress } from "@/domains/model-registry/components/ModelUploadProgress";
import {
  continueUpload,
  useDiscardUpload,
  useUnfinishedUploads,
  useUploadTask,
} from "@/domains/model-registry/hooks/use-model-upload";
import { matchSessionFiles } from "@/domains/model-registry/lib/model-upload";
import {
  dismissTask,
  type UnfinishedUpload,
} from "@/domains/model-registry/lib/model-upload-store";
import type { UploadTarget } from "@/domains/model-registry/lib/model-uploads";
import { useTranslation } from "@/foundation/lib/i18n";
import { formatBytes } from "@/foundation/role/unit";

/** One session left unfinished in this browser, continued by picking its
 * directory again. A session that holds every file needs no files. */
const UnfinishedRow = ({
  target,
  upload,
}: {
  target: UploadTarget;
  upload: UnfinishedUpload;
}) => {
  const { t } = useTranslation();
  const discard = useDiscardUpload();
  const [mismatch, setMismatch] = useState<string[] | null>(null);
  const { remembered, session } = upload;
  const tag = `${session.name}:${session.version}`;
  const sent = session.files.reduce(
    (n, f) => n + (f.complete ? f.size : f.offset),
    0,
  );
  const total = session.files.reduce((n, f) => n + f.size, 0);
  const holdsAll = session.complete;

  return (
    <li
      className="space-y-1.5 rounded-[var(--nt-radius-input)] border p-2"
      data-testid={`model-upload-unfinished-${session.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="break-all text-xs">
          {holdsAll
            ? t("model_registries.upload.unfinished.readyToPublish", { tag })
            : t("model_registries.upload.unfinished.summary", {
                tag,
                root: remembered.root,
                sent: formatBytes(sent),
                total: formatBytes(total),
              })}
        </span>
        <div className="flex gap-2">
          {holdsAll ? (
            <Button
              size="sm"
              onClick={() =>
                continueUpload(target, session, [], remembered.root)
              }
            >
              {t("model_registries.upload.unfinished.continue")}
            </Button>
          ) : (
            <DirectoryPicker
              size="sm"
              variant="default"
              testId={`model-upload-continue-${session.id}`}
              onPick={(dir) => {
                const match = matchSessionFiles(session, dir);
                if ("mismatched" in match) {
                  setMismatch(match.mismatched);
                  return;
                }
                continueUpload(target, session, match.files, dir.root);
              }}
            >
              {t("model_registries.upload.unfinished.continue")}
            </DirectoryPicker>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={discard.isLoading || session.phase === "completing"}
            onClick={() => discard.mutate({ target, id: session.id })}
            data-testid={`model-upload-discard-${session.id}`}
          >
            {t("model_registries.upload.unfinished.discard")}
          </Button>
        </div>
      </div>
      {mismatch ? (
        <p className="break-words text-xs text-destructive">
          {t("model_registries.upload.unfinished.mismatch", {
            paths: mismatch.slice(0, 5).join(", "),
          })}
        </p>
      ) : null}
      {discard.error ? (
        <p className="break-words text-xs text-destructive">
          {discard.error.message}
        </p>
      ) : null}
    </li>
  );
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: UploadTarget;
  onViewModel?: (name: string, version: string) => void;
};

/** Uploads a model directory, or shows the upload already running on this
 * registry. Closing it keeps the upload running. */
export const ModelUploadDialog = ({
  open,
  onOpenChange,
  target,
  onViewModel,
}: Props) => {
  const { t } = useTranslation();
  const task = useUploadTask(target);
  const unfinished = useUnfinishedUploads(target, open && !task);
  const others = unfinished.data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-2xl overflow-y-auto"
        data-testid="model-upload-dialog"
      >
        <DialogHeader>
          <DialogTitle>{t("model_registries.upload.title")}</DialogTitle>
          <DialogDescription>
            {t("model_registries.upload.description")}
          </DialogDescription>
        </DialogHeader>

        {task ? (
          <ModelUploadProgress
            task={task}
            onViewModel={
              onViewModel &&
              ((name, version) => {
                onOpenChange(false);
                dismissTask(target);
                onViewModel(name, version);
              })
            }
            onDismiss={() => dismissTask(target)}
            onClose={() => onOpenChange(false)}
          />
        ) : (
          <div className="space-y-4">
            {unfinished.isFetching && !unfinished.data ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <LoadingIcon className="h-3.5 w-3.5" />
                {t("model_registries.upload.unfinished.loading")}
              </p>
            ) : null}
            {others.length ? (
              <div className="space-y-2" data-testid="model-upload-unfinished">
                <p className="text-sm font-medium">
                  {t("model_registries.upload.unfinished.title")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("model_registries.upload.unfinished.description")}
                </p>
                <ul className="space-y-2">
                  {others.map((upload) => (
                    <UnfinishedRow
                      key={upload.session.id}
                      target={target}
                      upload={upload}
                    />
                  ))}
                </ul>
              </div>
            ) : null}
            <ModelUploadForm target={target} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
