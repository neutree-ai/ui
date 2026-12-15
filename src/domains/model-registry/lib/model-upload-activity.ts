import {
  completionStepKey,
  formatDuration,
  uploadFailureKey,
  uploadFailureView,
} from "@/domains/model-registry/lib/model-upload";
import type {
  ModelUploadTask,
  UploadTaskState,
} from "@/domains/model-registry/lib/model-upload-task";
import type { UploadTarget } from "@/domains/model-registry/lib/model-uploads";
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

/**
 * Reports each upload task to the top bar's activity center, so an upload
 * stays visible after its dialog closes or the user leaves the registry page.
 */

/** The query that opens the upload dialog at a task on the registry page. */
export const UPLOAD_PARAM = "upload";

export const uploadActivityId = (sessionId: string) =>
  `model-upload:${sessionId}`;

const t = (key: string, options?: Record<string, unknown>) =>
  i18n.t(key, options) as string;

export function uploadActivityStatus(state: UploadTaskState): ActivityStatus {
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

function detail(state: UploadTaskState): string | undefined {
  const failure = state.failure
    ? t(uploadFailureKey(state.failure.failure.kind))
    : undefined;

  switch (state.phase) {
    case "uploading": {
      if (state.waiting) {
        return t(
          state.retrying
            ? "model_registries.upload.progress.retrying"
            : "model_registries.upload.progress.waiting",
        );
      }
      const left =
        state.secondsLeft !== null
          ? t("model_registries.upload.progress.left", {
              time: formatDuration(state.secondsLeft, t),
            })
          : t("model_registries.upload.progress.estimating");
      return state.speed !== null
        ? `${t("model_registries.upload.progress.speed", {
            speed: formatBytes(state.speed),
          })} · ${left}`
        : left;
    }
    case "paused":
      return (
        failure ??
        t("model_registries.upload.progress.bytes", {
          sent: formatBytes(state.sentBytes),
          total: formatBytes(state.totalBytes),
          percent: state.percent,
        })
      );
    case "completing": {
      const c = state.completion;
      return c?.step === "hashing" && c.hashBytes > 0
        ? t("model_registries.upload.steps.hashingProgress", {
            done: formatBytes(c.hashedBytes),
            total: formatBytes(c.hashBytes),
          })
        : t(completionStepKey(c?.step));
    }
    case "completed":
      return state.result
        ? t("model_registries.upload.completed", {
            tag: `${state.result.name}:${state.result.version}`,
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

function actions(
  task: ModelUploadTask,
  state: UploadTaskState,
): ActivityAction[] {
  const tag = `${state.name}:${state.version}`;
  const cancel: ActivityAction = {
    label: t("model_registries.upload.cancel"),
    destructive: true,
    onSelect: () => void task.cancel(),
    confirm: {
      title: t("model_registries.upload.cancelConfirm.title", { tag }),
      description: t("model_registries.upload.cancelConfirm.description"),
      cancelLabel: t("model_registries.upload.cancelConfirm.keep"),
    },
  };

  switch (state.phase) {
    case "uploading":
      return [
        {
          label: t("model_registries.upload.pause"),
          onSelect: task.pause.bind(task),
        },
        cancel,
      ];
    case "paused":
      return [
        {
          label: t("model_registries.upload.resume"),
          onSelect: () => void task.resume(),
        },
        cancel,
      ];
    case "failed": {
      const failure = state.failure;
      if (!failure || failure.failure.kind === "gone") return [];
      const list: ActivityAction[] = [];
      if (failure.stage !== "complete") {
        list.push({
          label: t("model_registries.upload.retry"),
          onSelect: () => void task.resume(),
        });
      }
      if (
        uploadFailureView(failure.failure.kind, failure.stage)
          .offersCompleteAgain
      ) {
        list.push({
          label: t("model_registries.upload.completeAgain"),
          onSelect: () => void task.completeAgain(),
        });
      }
      return [...list, cancel];
    }
    default:
      return [];
  }
}

function registryHref(target: UploadTarget, query: Record<string, string>) {
  const path = `/${encodeURIComponent(target.workspace)}/model-registries/show/${encodeURIComponent(target.registry)}`;
  return `${path}?${new URLSearchParams(query)}`;
}

export function uploadActivity(
  task: ModelUploadTask,
  state: UploadTaskState = task.getState(),
): ActivityInput {
  const tag = `${state.name}:${state.version}`;

  return {
    id: uploadActivityId(state.id),
    kind: "model-upload",
    title: t("model_registries.upload.activityTitle", { tag }),
    status: uploadActivityStatus(state),
    progress: state.phase === "cancelled" ? undefined : state.percent,
    weight: state.totalBytes,
    detail: detail(state),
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
 * called. */
export function reportUploadActivity(
  task: ModelUploadTask,
  { store = activity, now = Date.now, throttleMs = 1000 }: ReportDeps = {},
): () => void {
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

  return () => {
    off();
    if (timer) clearTimeout(timer);
    timer = null;
  };
}
