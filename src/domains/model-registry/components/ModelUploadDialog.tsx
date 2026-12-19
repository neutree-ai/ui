import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingIcon } from "@/components/ui/loading";
import { Progress } from "@/components/ui/progress";
import { ModelUploadForm } from "@/domains/model-registry/components/ModelUploadForm";
import { ModelUploadProgress } from "@/domains/model-registry/components/ModelUploadProgress";
import { UnfinishedUploadList } from "@/domains/model-registry/components/UnfinishedUploadList";
import {
  useUnfinishedUploads,
  useUploadTaskStates,
  useUploadTasks,
} from "@/domains/model-registry/hooks/use-model-upload";
import {
  shownTask,
  uploadTag,
} from "@/domains/model-registry/lib/model-upload";
import { dismissTask } from "@/domains/model-registry/lib/model-upload-store";
import type {
  ModelUploadTask,
  UploadTaskState,
} from "@/domains/model-registry/lib/model-upload-task";
import type { UploadTarget } from "@/domains/model-registry/lib/model-uploads";
import { useTranslation } from "@/foundation/lib/i18n";

type TaskRowState = Pick<
  UploadTaskState,
  "id" | "name" | "version" | "phase" | "percent"
>;

const rowState = ({
  id,
  name,
  version,
  phase,
  percent,
}: UploadTaskState): TaskRowState => ({ id, name, version, phase, percent });

/** One task in the dialog's list; picking it shows its progress. */
const TaskRow = ({
  state,
  selected,
  onSelect,
}: {
  state: TaskRowState;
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
          <span className="break-all font-medium">{uploadTag(state)}</span>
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
  const states = useUploadTaskStates(tasks, rowState);
  // null: the newest task, or the form when there is none.
  const [selected, setSelected] = useState<ModelUploadTask | "new" | null>(
    null,
  );

  useEffect(() => {
    if (open) setSelected(focus ?? null);
  }, [open, focus]);

  const task = shownTask(tasks, selected);
  const unfinished = useUnfinishedUploads(target, open && !task, "dialog");
  const others = unfinished.data ?? [];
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
                <UnfinishedUploadList
                  target={target}
                  uploads={others}
                  onStarted={setSelected}
                />
              </div>
            ) : null}
            <ModelUploadForm
              target={target}
              unfinished={unfinished.data}
              onStarted={setSelected}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
