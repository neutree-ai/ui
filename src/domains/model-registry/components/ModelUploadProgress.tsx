import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { LoadingIcon } from "@/components/ui/loading";
import { Progress } from "@/components/ui/progress";
import { InboxProblemList } from "@/domains/model-registry/components/InboxProblemList";
import { UploadFailureAlert } from "@/domains/model-registry/components/UploadFailureAlert";
import { useUploadTaskState } from "@/domains/model-registry/hooks/use-model-upload";
import {
  completionStepKey,
  durationParts,
  percent,
  uploadFailureView,
  visibleFiles,
} from "@/domains/model-registry/lib/model-upload";
import type { ModelUploadTask } from "@/domains/model-registry/lib/model-upload-task";
import { useTranslation } from "@/foundation/lib/i18n";
import { formatBytes } from "@/foundation/role/unit";

const useDuration = () => {
  const { t } = useTranslation();

  return (seconds: number) => {
    const { hours, minutes, seconds: s } = durationParts(seconds);
    const parts = hours
      ? [
          t("model_registries.upload.progress.hours", { count: hours }),
          t("model_registries.upload.progress.minutes", { count: minutes }),
        ]
      : minutes
        ? [
            t("model_registries.upload.progress.minutes", { count: minutes }),
            t("model_registries.upload.progress.seconds", { count: s }),
          ]
        : [t("model_registries.upload.progress.seconds", { count: s })];

    return parts.join(" ");
  };
};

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
  const duration = useDuration();
  const state = useUploadTaskState(task);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!state) return null;

  const tag = `${state.name}:${state.version}`;
  const { phase, failure } = state;
  const view = failure
    ? uploadFailureView(failure.failure.kind, failure.stage)
    : null;
  const doneFiles = state.files.filter((f) => f.state === "done").length;
  const { shown, hidden } = visibleFiles(state.files);
  const canCancel = ![
    "completing",
    "completed",
    "cancelling",
    "cancelled",
  ].includes(phase);
  const ended = phase === "completed" || phase === "cancelled";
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
              <span>
                {state.speed !== null
                  ? `${t("model_registries.upload.progress.speed", {
                      speed: formatBytes(state.speed),
                    })} · `
                  : null}
                {state.secondsLeft !== null
                  ? t("model_registries.upload.progress.left", {
                      time: duration(state.secondsLeft),
                    })
                  : t("model_registries.upload.progress.estimating")}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("model_registries.upload.progress.files", {
              count: state.files.length,
              done: doneFiles,
              total: state.files.length,
            })}
          </p>
          {state.retrying && phase === "uploading" ? (
            <p
              className="text-xs text-amber-600 dark:text-amber-500"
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
            {completion.step === "hashing" && completion.hashBytes > 0
              ? t("model_registries.upload.steps.hashingProgress", {
                  done: formatBytes(completion.hashedBytes),
                  total: formatBytes(completion.hashBytes),
                })
              : t(completionStepKey(completion.step))}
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
              tag: `${state.result.name}:${state.result.version}`,
            })}
          </AlertTitle>
          {state.result.warnings.length ? (
            <AlertDescription className="space-y-1 text-xs">
              <p>{t("model_registries.upload.completedWarnings")}</p>
              <InboxProblemList
                problems={state.result.warnings}
                tone="warning"
              />
            </AlertDescription>
          ) : null}
        </Alert>
      ) : null}

      {failure && view ? (
        <UploadFailureAlert failure={failure.failure} tone={view.tone}>
          {view.offersCompleteAgain ? (
            <Button
              size="sm"
              onClick={() => task.completeAgain()}
              data-testid="model-upload-complete-again"
            >
              {t("model_registries.upload.completeAgain")}
            </Button>
          ) : null}
          {view.offersOverwrite && failure.stage === "complete" ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => task.completeAgain(true)}
              data-testid="model-upload-overwrite"
            >
              {t("model_registries.upload.overwrite")}
            </Button>
          ) : null}
          {failure.stage !== "complete" && failure.failure.kind !== "gone" ? (
            <Button
              size="sm"
              onClick={() => task.resume()}
              data-testid="model-upload-retry"
            >
              {t("model_registries.upload.retry")}
            </Button>
          ) : null}
        </UploadFailureAlert>
      ) : null}

      {phase === "uploading" || phase === "paused" ? (
        <p className="text-xs text-muted-foreground">
          {t("model_registries.upload.keepTabOpen")}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {phase === "uploading" ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => task.pause()}
            data-testid="model-upload-pause"
          >
            {t("model_registries.upload.pause")}
          </Button>
        ) : null}
        {phase === "paused" ? (
          <Button
            size="sm"
            onClick={() => task.resume()}
            data-testid="model-upload-resume"
          >
            {t("model_registries.upload.resume")}
          </Button>
        ) : null}
        {!ended && failure?.failure.kind !== "gone" ? (
          <Button
            variant="outline"
            size="sm"
            disabled={!canCancel}
            title={
              canCancel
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
        {ended || failure?.failure.kind === "gone" ? (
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

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("model_registries.upload.cancelConfirm.title", { tag })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("model_registries.upload.cancelConfirm.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t("model_registries.upload.cancelConfirm.keep")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => task.cancel()}
              data-testid="model-upload-cancel-confirm"
            >
              {t("model_registries.upload.cancel")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
