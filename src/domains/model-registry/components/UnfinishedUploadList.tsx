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
import { DirectoryPicker } from "@/domains/model-registry/components/DirectoryPicker";
import {
  continueUpload,
  useDiscardUpload,
  useUploadBusy,
} from "@/domains/model-registry/hooks/use-model-upload";
import { matchSessionFiles } from "@/domains/model-registry/lib/model-upload";
import type { UnfinishedUpload } from "@/domains/model-registry/lib/model-upload-store";
import type { ModelUploadTask } from "@/domains/model-registry/lib/model-upload-task";
import type { UploadTarget } from "@/domains/model-registry/lib/model-uploads";
import { useTranslation } from "@/foundation/lib/i18n";
import { formatBytes } from "@/foundation/role/unit";

/** One session left unfinished in this browser, continued by picking its
 * directory again. A session that holds every file needs no files. */
const UnfinishedRow = ({
  target,
  upload,
  onStarted,
}: {
  target: UploadTarget;
  upload: UnfinishedUpload;
  onStarted: (task: ModelUploadTask) => void;
}) => {
  const { t } = useTranslation();
  const discard = useDiscardUpload();
  const [mismatch, setMismatch] = useState<string[] | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { remembered, session } = upload;
  const tag = `${session.name}:${session.version}`;
  const busy = useUploadBusy(target, session.name, session.version);
  const sent = session.files.reduce(
    (n, f) => n + (f.complete ? f.size : f.offset),
    0,
  );
  const total = session.files.reduce((n, f) => n + f.size, 0);
  const holdsAll = session.complete;

  return (
    <li
      className="space-y-1.5 rounded-[var(--nt-radius-input)] border bg-background p-2"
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
              disabled={busy}
              onClick={() =>
                onStarted(continueUpload(target, session, [], remembered.root))
              }
            >
              {t("model_registries.upload.unfinished.continue")}
            </Button>
          ) : (
            <DirectoryPicker
              size="sm"
              variant="default"
              disabled={busy}
              testId={`model-upload-continue-${session.id}`}
              onPick={(dir) => {
                const match = matchSessionFiles(session, dir);
                if ("mismatched" in match) {
                  setMismatch(match.mismatched);
                  return;
                }
                onStarted(
                  continueUpload(target, session, match.files, dir.root),
                );
              }}
            >
              {t("model_registries.upload.unfinished.continue")}
            </DirectoryPicker>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={discard.isLoading || session.phase === "completing"}
            onClick={() => setConfirmDiscard(true)}
            data-testid={`model-upload-discard-${session.id}`}
          >
            {t("model_registries.upload.unfinished.discard")}
          </Button>
        </div>
      </div>
      {busy ? (
        <p className="text-xs text-muted-foreground">
          {t("model_registries.upload.busy", { tag })}
        </p>
      ) : null}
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
      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("model_registries.upload.unfinished.discardConfirm", { tag })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("model_registries.upload.cancelConfirm.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("buttons.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => discard.mutate({ target, id: session.id })}
              data-testid={`model-upload-discard-confirm-${session.id}`}
            >
              {t("model_registries.upload.unfinished.discard")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
};

/** Sessions left unfinished in this browser, each continued by picking its
 * directory again or discarded. Shown in the upload dialog and in the registry
 * page's banner. */
export const UnfinishedUploadList = ({
  target,
  uploads,
  onStarted,
}: {
  target: UploadTarget;
  uploads: UnfinishedUpload[];
  onStarted: (task: ModelUploadTask) => void;
}) => (
  <ul className="space-y-2">
    {uploads.map((upload) => (
      <UnfinishedRow
        key={upload.session.id}
        target={target}
        upload={upload}
        onStarted={onStarted}
      />
    ))}
  </ul>
);
