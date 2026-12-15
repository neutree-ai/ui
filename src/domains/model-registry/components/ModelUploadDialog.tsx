import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingIcon } from "@/components/ui/loading";
import { Progress } from "@/components/ui/progress";
import { DirectoryPicker } from "@/domains/model-registry/components/DirectoryPicker";
import { ModelUploadForm } from "@/domains/model-registry/components/ModelUploadForm";
import { ModelUploadProgress } from "@/domains/model-registry/components/ModelUploadProgress";
import {
  continueUpload,
  useDiscardUpload,
  useUnfinishedUploads,
  useUploadBusy,
  useUploadTaskStates,
  useUploadTasks,
} from "@/domains/model-registry/hooks/use-model-upload";
import { matchSessionFiles } from "@/domains/model-registry/lib/model-upload";
import {
  dismissTask,
  type UnfinishedUpload,
} from "@/domains/model-registry/lib/model-upload-store";
import type {
  ModelUploadTask,
  UploadTaskState,
} from "@/domains/model-registry/lib/model-upload-task";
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
            onClick={() => discard.mutate({ target, id: session.id })}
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
    </li>
  );
};

/** One task in the dialog's list; picking it shows its progress. */
const TaskRow = ({
  state,
  selected,
  onSelect,
}: {
  state: UploadTaskState;
  selected: boolean;
  onSelect: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected || undefined}
        className="w-full space-y-1 rounded-[var(--nt-radius-input)] border px-2 py-1.5 text-left transition-colors hover:bg-accent aria-[current]:border-primary aria-[current]:bg-accent"
        data-testid={`model-upload-task-${state.id}`}
      >
        <span className="flex items-center justify-between gap-2 text-xs">
          <span className="break-all font-medium">
            {state.name}:{state.version}
          </span>
          <span className="whitespace-nowrap text-muted-foreground">
            {t(`model_registries.upload.phase.${state.phase}`)}
            {state.phase === "uploading" ? ` · ${state.percent}%` : null}
          </span>
        </span>
        <Progress className="h-1" value={state.percent} />
      </button>
    </li>
  );
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: UploadTarget;
  onViewModel?: (name: string, version: string) => void;
  /** The task to show on opening instead of the newest. */
  focus?: ModelUploadTask;
};

/** Uploads model directories, and shows the uploads running on this
 * registry. Several models can upload at once; closing the dialog keeps them
 * running. */
export const ModelUploadDialog = ({
  open,
  onOpenChange,
  target,
  onViewModel,
  focus,
}: Props) => {
  const { t } = useTranslation();
  const tasks = useUploadTasks(target);
  const states = useUploadTaskStates(tasks);
  // null: the newest task, or the form when there is none.
  const [selected, setSelected] = useState<ModelUploadTask | "new" | null>(
    null,
  );

  useEffect(() => {
    if (open) setSelected(focus ?? null);
  }, [open, focus]);

  const task =
    selected === "new"
      ? undefined
      : selected === null
        ? tasks.at(-1)
        : tasks.includes(selected)
          ? selected
          : undefined;
  const unfinished = useUnfinishedUploads(target, open && !task);
  const running = new Set(states.map((s) => s.id));
  const others = (unfinished.data ?? []).filter(
    (u) => !running.has(u.session.id),
  );
  const showList = tasks.length > 1 || (!task && tasks.length > 0);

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

        {showList ? (
          <div className="space-y-2" data-testid="model-upload-tasks">
            <p className="text-sm font-medium">
              {t("model_registries.upload.tasks")}
            </p>
            <ul className="space-y-1.5">
              {states.map((state, i) => (
                <TaskRow
                  key={state.id}
                  state={state}
                  selected={tasks[i] === task}
                  onSelect={() => setSelected(tasks[i])}
                />
              ))}
            </ul>
          </div>
        ) : null}

        {task ? (
          <ModelUploadProgress
            key={task.getState().id}
            task={task}
            onViewModel={
              onViewModel &&
              ((name, version) => {
                onOpenChange(false);
                dismissTask(task);
                onViewModel(name, version);
              })
            }
            onDismiss={() => {
              dismissTask(task);
              setSelected("new");
            }}
            onNew={() => setSelected("new")}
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
                      onStarted={setSelected}
                    />
                  ))}
                </ul>
              </div>
            ) : null}
            <ModelUploadForm target={target} onStarted={setSelected} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
