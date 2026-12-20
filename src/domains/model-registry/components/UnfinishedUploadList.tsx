import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DirectoryPicker } from "@/domains/model-registry/components/DirectoryPicker";
import {
  useDiscardUpload,
  useStartUpload,
  useUploadBusy,
} from "@/domains/model-registry/hooks/use-model-upload";
import {
  matchSessionFiles,
  sessionProgress,
  uploadTag,
} from "@/domains/model-registry/lib/model-upload";
import type { UnfinishedUpload } from "@/domains/model-registry/lib/model-upload-store";
import type { ModelUploadTask } from "@/domains/model-registry/lib/model-upload-task";
import type { UploadTarget } from "@/domains/model-registry/lib/model-uploads";
import { useTranslation } from "@/foundation/lib/i18n";
import { formatBytes } from "@/foundation/role/unit";
import { ConfirmDialog } from "@/foundation/scene/ConfirmDialog";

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
  const start = useStartUpload();
  const [mismatch, setMismatch] = useState<{
    missing: string[];
    extra: string[];
  } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { remembered, session } = upload;
  const tag = uploadTag(session);
  const busy = useUploadBusy(target, session.name, session.version);
  const { sent, total } = sessionProgress(session);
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
                onStarted(start(target, session, [], remembered.root))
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
                if (!("files" in match)) {
                  setMismatch(match);
                  return;
                }
                onStarted(start(target, session, match.files, dir.root));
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
          {[
            t("model_registries.upload.unfinished.mismatch"),
            mismatch.missing.length
              ? t("model_registries.upload.unfinished.mismatchMissing", {
                  paths: mismatch.missing.slice(0, 5).join(", "),
                })
              : null,
            mismatch.extra.length
              ? t("model_registries.upload.unfinished.mismatchExtra", {
                  paths: mismatch.extra.slice(0, 5).join(", "),
                })
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      ) : null}
      {discard.error ? (
        <p className="break-words text-xs text-destructive">
          {discard.error.message}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title={t("model_registries.upload.unfinished.discardConfirm", { tag })}
        description={t("model_registries.upload.cancelConfirm.description")}
        okText={t("model_registries.upload.unfinished.discard")}
        cancelText={t("buttons.cancel")}
        okTestId={`model-upload-discard-confirm-${session.id}`}
        onConfirm={() =>
          discard.mutate({
            target,
            upload: remembered,
            files: session.files.length,
          })
        }
      />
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
