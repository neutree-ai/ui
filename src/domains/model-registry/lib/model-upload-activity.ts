import {
  completionLine,
  registryHref,
  transferLine,
  UPLOAD_PARAM,
  uploadControls,
  uploadFailureKey,
  uploadTag,
} from "@/domains/model-registry/lib/model-upload";
import type {
  ModelUploadTask,
  UploadTaskState,
} from "@/domains/model-registry/lib/model-upload-task";
import {
  type ActivityAction,
  type ActivityInput,
  type ActivityStatus,
  type ActivityStore,
  activity,
} from "@/foundation/lib/activity";
import { i18n } from "@/foundation/lib/i18n";
import { registryModelQuery } from "@/foundation/model-reference/registry-model-link";
import { formatBytes } from "@/foundation/role/unit";

/** Translates outside React, for the activity center's upload items. */
export const translate = (key: string, options?: Record<string, unknown>) =>
  i18n.t(key, options) as string;

const t = translate;

const uploadActivityId = (sessionId: string) => `model-upload:${sessionId}`;

function uploadActivityStatus(state: UploadTaskState): ActivityStatus {
  switch (state.phase) {
    case "uploading":
      return state.waiting ? "waiting" : "running";
    case "paused":
      return "paused";
    case "completed":
      return "succeeded";
    case "failed":
      return "failed";
    case "cancelled":
      return "canceled";
    default:
      return "running";
  }
}

export function uploadActivityDetail(
  state: UploadTaskState,
): string | undefined {
  const failure = state.failure
    ? t(uploadFailureKey(state.failure.failure.kind))
    : undefined;

  switch (state.phase) {
    case "uploading":
      if (state.waiting) {
        return t(
          state.retrying
            ? "model_registries.upload.progress.retrying"
            : "model_registries.upload.progress.waiting",
        );
      }
      return transferLine(state, t);
    case "paused":
      return (
        failure ??
        t("model_registries.upload.progress.bytes", {
          sent: formatBytes(state.sentBytes),
          total: formatBytes(state.totalBytes),
          percent: state.percent,
        })
      );
    case "completing":
      return completionLine(state.completion, t);
    case "completed":
      return state.result
        ? t("model_registries.upload.completed", {
            tag: uploadTag(state.result),
          })
        : undefined;
    case "failed":
      return failure;
    case "cancelling":
      return t("model_registries.upload.phase.cancelling");
    default:
      return undefined;
  }
}

/** The dialog's controls that the activity row offers: no overwrite, and no
 * control the dialog only shows disabled. */
function actions(
  task: ModelUploadTask,
  state: UploadTaskState,
): ActivityAction[] {
  const controls = uploadControls(state);
  const offered = (c: keyof Omit<typeof controls, "dismiss">) =>
    controls[c] === "offered";
  const list: ActivityAction[] = [];

  if (offered("pause")) {
    list.push({
      label: t("model_registries.upload.pause"),
      onSelect: () => task.pause(),
    });
  }
  // Retry and resume do the same; a paused task shows only Resume.
  if (offered("resume") || offered("retry")) {
    list.push({
      label: t(
        offered("resume")
          ? "model_registries.upload.resume"
          : "model_registries.upload.retry",
      ),
      onSelect: () => void task.resume(),
    });
  }
  if (offered("completeAgain")) {
    list.push({
      label: t("model_registries.upload.completeAgain"),
      onSelect: () => void task.completeAgain(),
    });
  }
  if (offered("cancel")) {
    list.push({
      label: t("model_registries.upload.cancel"),
      destructive: true,
      onSelect: () => void task.cancel(),
      confirm: {
        title: t("model_registries.upload.cancelConfirm.title", {
          tag: uploadTag(state),
        }),
        description: t("model_registries.upload.cancelConfirm.description"),
        cancelLabel: t("model_registries.upload.cancelConfirm.keep"),
      },
    });
  }
  return list;
}

export function uploadActivity(
  task: ModelUploadTask,
  state: UploadTaskState = task.getState(),
): ActivityInput {
  return {
    id: uploadActivityId(state.id),
    title: t("model_registries.upload.activityTitle", {
      tag: uploadTag(state),
    }),
    status: uploadActivityStatus(state),
    progress: state.phase === "cancelled" ? undefined : state.percent,
    weight: state.totalBytes,
    detail: uploadActivityDetail(state),
    // A published model opens in the registry's drawer; any other state opens
    // the upload dialog at this task.
    href:
      state.phase === "completed" && state.result
        ? registryHref(
            task.target,
            registryModelQuery({
              model: state.result.name,
              version: state.result.version,
            }),
          )
        : registryHref(task.target, { [UPLOAD_PARAM]: state.id }),
    actions: actions(task, state),
  };
}

const shown = new Set<ModelUploadTask>();

/** Marks a task as shown in its open dialog while the returned function is
 * not called; its outcome then shows no toast. */
export function showTask(task: ModelUploadTask): () => void {
  shown.add(task);
  return () => {
    shown.delete(task);
  };
}

type ReportDeps = {
  store?: ActivityStore;
  now?: () => number;
  /** Progress updates within this window are merged; state changes are not. */
  throttleMs?: number;
};

/** Keeps the task's activity item up to date until the returned function is
 * called; `drop` also removes the item. */
export function reportUploadActivity(
  task: ModelUploadTask,
  { store = activity, now = Date.now, throttleMs = 1000 }: ReportDeps = {},
): (options?: { drop?: boolean }) => void {
  let lastKey = "";
  let lastAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const keyOf = (state: UploadTaskState) =>
    `${state.phase}/${uploadActivityStatus(state)}/${state.failure?.failure.kind ?? ""}`;

  const report = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const state = task.getState();
    lastKey = keyOf(state);
    lastAt = now();
    store.upsert({ ...uploadActivity(task, state), notify: !shown.has(task) });
  };

  const onChange = () => {
    if (keyOf(task.getState()) !== lastKey) {
      report();
      return;
    }
    timer ??= setTimeout(report, Math.max(0, lastAt + throttleMs - now()));
  };

  report();
  const off = task.subscribe(onChange);

  return ({ drop = false } = {}) => {
    off();
    if (timer) clearTimeout(timer);
    timer = null;
    if (drop) store.remove(uploadActivityId(task.getState().id));
  };
}
