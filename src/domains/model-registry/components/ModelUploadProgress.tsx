import { CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LoadingIcon } from "@/components/ui/loading";
import { Progress } from "@/components/ui/progress";
import { RegistryFailureAlert } from "@/domains/model-registry/components/RegistryFailureAlert";
import { RegistryProblemList } from "@/domains/model-registry/components/RegistryProblemList";
import { useUploadTaskState } from "@/domains/model-registry/hooks/use-model-upload";
import {
  completionLine,
  percent,
  transferLine,
  uploadControls,
  uploadFailureAlert,
  uploadTag,
  visibleFiles,
} from "@/domains/model-registry/lib/model-upload";
import { showTask } from "@/domains/model-registry/lib/model-upload-activity";
import type { ModelUploadTask } from "@/domains/model-registry/lib/model-upload-task";
import { useTranslation } from "@/foundation/lib/i18n";
import { formatBytes } from "@/foundation/role/unit";
import { ConfirmDialog } from "@/foundation/scene/ConfirmDialog";

/** The transfer, completion and outcome of one upload task. */
export const ModelUploadProgress = ({
  task,
  onViewModel,
  onDismiss,
  onNew,
  onClose,
}: {
  task: ModelUploadTask;
  onViewModel?: (name: string, version: string) => void;
  /** Drops an ended task and opens the form. */
  onDismiss: () => void;
  /** Opens the form while this task keeps running. */
  onNew?: () => void;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const state = useUploadTaskState(task);
  // Its outcome shows here, so the activity center shows no toast for it.
  useEffect(() => showTask(task), [task]);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!state) return null;

  const tag = uploadTag(state);
  const { phase, failure } = state;
  const controls = uploadControls(state);
  const { shown, hidden } = visibleFiles(state.files);
  const completion = state.completion;

  return (
    <div className="space-y-3 text-sm" data-testid="model-upload-progress">
      <div className="flex items-center justify-between gap-2">
        <span className="break-all font-medium">{tag}</span>
        <span
          className="whitespace-nowrap text-xs text-muted-foreground"
          data-testid="model-upload-phase"
        >
          {t(`model_registries.upload.phase.${phase}`)}
        </span>
      </div>

      {phase === "uploading" ||
      phase === "paused" ||
      phase === "cancelling" ||
      (phase === "failed" && failure?.stage !== "complete") ? (
        <div className="space-y-1.5">
          <Progress value={state.percent} />
          <div className="flex flex-wrap justify-between gap-x-4 text-xs text-muted-foreground">
            <span data-testid="model-upload-bytes">
              {t("model_registries.upload.progress.bytes", {
                sent: formatBytes(state.sentBytes),
                total: formatBytes(state.totalBytes),
                percent: state.percent,
              })}
            </span>
            {phase === "uploading" ? (
              <span>{transferLine(state, t)}</span>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("model_registries.upload.progress.files", {
              count: state.files.length,
              done: state.doneFiles,
              total: state.files.length,
            })}
          </p>
          {state.retrying && phase === "uploading" ? (
            <p
              className="text-xs text-[var(--nt-text-colorful-notice)]"
              data-testid="model-upload-retrying"
            >
              {t("model_registries.upload.progress.retrying")}
            </p>
          ) : null}
          {shown.length ? (
            <ul className="max-h-48 space-y-1.5 overflow-y-auto rounded-[var(--nt-radius-input)] border p-2">
              {shown.map((file) => (
                <li key={file.path} className="space-y-0.5">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="break-all font-mono">{file.path}</span>
                    <span className="whitespace-nowrap text-muted-foreground">
                      {formatBytes(file.size)} ·{" "}
                      {t(`model_registries.upload.fileState.${file.state}`)}
                    </span>
                  </div>
                  <Progress
                    className="h-1"
                    value={percent(file.sent, file.size)}
                  />
                </li>
              ))}
              {hidden ? (
                <li className="text-xs text-muted-foreground">
                  {t("model_registries.upload.progress.moreFiles", {
                    count: hidden,
                  })}
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {phase === "completing" && completion ? (
        <div className="space-y-1.5" data-testid="model-upload-completing">
          <p className="flex items-center gap-2">
            <LoadingIcon className="h-4 w-4" />
            {completionLine(completion, t)}
          </p>
          {completion.step === "hashing" && completion.hashBytes > 0 ? (
            <Progress
              value={percent(completion.hashedBytes, completion.hashBytes)}
            />
          ) : null}
          <p className="text-xs text-muted-foreground">
            {t("model_registries.upload.noCancelWhileCompleting")}
          </p>
        </div>
      ) : null}

      {phase === "completed" && state.result ? (
        <Alert variant="success" data-testid="model-upload-completed">
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>
            {t("model_registries.upload.completed", {
              tag: uploadTag(state.result),
            })}
          </AlertTitle>
          {state.result.warnings.length ? (
            <AlertDescription className="space-y-1 text-xs">
              <p>{t("model_registries.upload.completedWarnings")}</p>
              <RegistryProblemList
                problems={state.result.warnings}
                tone="warning"
              />
            </AlertDescription>
          ) : null}
        </Alert>
      ) : null}

      {failure ? (
        <RegistryFailureAlert
          {...uploadFailureAlert(failure.failure, failure.stage, t)}
          testId={`upload-failure-${failure.failure.kind}`}
        >
          {controls.completeAgain === "offered" ? (
            <Button
              size="sm"
              onClick={() => task.completeAgain()}
              data-testid="model-upload-complete-again"
            >
              {t("model_registries.upload.completeAgain")}
            </Button>
          ) : null}
          {controls.overwrite === "offered" ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => task.completeAgain(true)}
              data-testid="model-upload-overwrite"
            >
              {t("model_registries.publish.overwrite")}
            </Button>
          ) : null}
          {controls.retry === "offered" ? (
            <Button
              size="sm"
              onClick={() => task.resume()}
              data-testid="model-upload-retry"
            >
              {t("model_registries.upload.retry")}
            </Button>
          ) : null}
        </RegistryFailureAlert>
      ) : null}

      {phase === "uploading" || phase === "paused" ? (
        <p className="text-xs text-muted-foreground">
          {t("model_registries.upload.keepTabOpen")}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {controls.pause === "offered" ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => task.pause()}
            data-testid="model-upload-pause"
          >
            {t("model_registries.upload.pause")}
          </Button>
        ) : null}
        {controls.resume === "offered" ? (
          <Button
            size="sm"
            onClick={() => task.resume()}
            data-testid="model-upload-resume"
          >
            {t("model_registries.upload.resume")}
          </Button>
        ) : null}
        {controls.cancel !== "hidden" ? (
          <Button
            variant="outline"
            size="sm"
            disabled={controls.cancel === "disabled"}
            title={
              controls.cancel === "offered"
                ? undefined
                : t("model_registries.upload.noCancelWhileCompleting")
            }
            onClick={() => setConfirmCancel(true)}
            data-testid="model-upload-cancel"
          >
            {phase === "cancelling" ? <LoadingIcon className="mr-2" /> : null}
            {t("model_registries.upload.cancel")}
          </Button>
        ) : null}
        {phase === "completed" && state.result && onViewModel ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onViewModel(
                state.result?.name ?? state.name,
                state.result?.version ?? state.version,
              )
            }
            data-testid="model-upload-view"
          >
            {t("model_registries.upload.viewModel")}
          </Button>
        ) : null}
        {controls.dismiss ? (
          <Button
            size="sm"
            onClick={onDismiss}
            data-testid="model-upload-another"
          >
            {t("model_registries.upload.uploadAnother")}
          </Button>
        ) : (
          <>
            {onNew ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onNew}
                data-testid="model-upload-start-another"
              >
                {t("model_registries.upload.uploadAnother")}
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={onClose}
              data-testid="model-upload-close"
            >
              {t("model_registries.upload.close")}
            </Button>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={t("model_registries.upload.cancelConfirm.title", { tag })}
        description={t("model_registries.upload.cancelConfirm.description")}
        okText={t("model_registries.upload.cancel")}
        cancelText={t("model_registries.upload.cancelConfirm.keep")}
        okTestId="model-upload-cancel-confirm"
        onConfirm={() => task.cancel()}
      />
    </div>
  );
};
