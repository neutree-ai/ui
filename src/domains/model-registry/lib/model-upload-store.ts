import {
  reportUploadActivity,
  uploadActivityId,
} from "@/domains/model-registry/lib/model-upload-activity";
import {
  ModelUploadTask,
  readSession,
  type SessionReadDeps,
  type UploadTaskDeps,
} from "@/domains/model-registry/lib/model-upload-task";
import {
  UploadAbortedError,
  type UploadApi,
  UploadRequestError,
  type UploadSession,
  type UploadTarget,
} from "@/domains/model-registry/lib/model-uploads";
import { activity } from "@/foundation/lib/activity";

/**
 * Upload tasks outlive the dialog that starts them: closing the dialog or
 * leaving the page keeps the transfer running, and reopening the dialog on the
 * registry shows it again. Several models upload at once, one task per model
 * version; all tasks share the tab's upload slots. The sessions are also
 * remembered in localStorage, so after a reload the dialog can offer to
 * continue them; the files must then be picked again, since a page cannot
 * keep access to them.
 */

export const STORAGE_PREFIX = "neutree:model-uploads:";

/** What is remembered about an unfinished session. */
export type RememberedUpload = {
  id: string;
  name: string;
  version: string;
  /** The directory that was picked, to say which one to pick again. */
  root: string;
};

const registryKey = (target: UploadTarget) =>
  `${target.workspace}/${target.registry}`;

const uploadKey = (target: UploadTarget, name: string, version: string) =>
  `${registryKey(target)}/${name}/${version}`;

function storageKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
  }
  return keys;
}

export function rememberedUploads(target: UploadTarget): RememberedUpload[] {
  try {
    // The earlier per-registry list is dropped: it only held sessions of an
    // unreleased build.
    localStorage.removeItem(STORAGE_PREFIX + registryKey(target));

    const prefix = `${STORAGE_PREFIX}${registryKey(target)}/`;
    return storageKeys()
      .filter((key) => key.startsWith(prefix))
      .sort()
      .flatMap((key) => {
        try {
          const upload = JSON.parse(
            localStorage.getItem(key) ?? "null",
          ) as RememberedUpload | null;
          return upload?.id ? [upload] : [];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

const recordListeners = new Set<() => void>();
const recordsChanged = () => {
  for (const l of recordListeners) l();
};

/** Called when this tab remembers or forgets a session. Other tabs' changes
 * arrive as `storage` events instead. */
export function subscribeRecords(listener: () => void): () => void {
  recordListeners.add(listener);
  return () => recordListeners.delete(listener);
}

/** The remembered sessions of every registry of `workspace`, or of every
 * workspace when it is null, in key order. */
export function rememberedUploadsIn(
  workspace: string | null,
): { target: UploadTarget; upload: RememberedUpload }[] {
  try {
    return storageKeys()
      .sort()
      .flatMap((key) => {
        const [ws, registry, ...model] = key
          .slice(STORAGE_PREFIX.length)
          .split("/");
        // The earlier per-registry list has no model segment.
        if (!ws || !registry || model.length < 2) return [];
        if (workspace !== null && ws !== workspace) return [];
        try {
          const upload = JSON.parse(
            localStorage.getItem(key) ?? "null",
          ) as RememberedUpload | null;
          return upload?.id
            ? [{ target: { workspace: ws, registry }, upload }]
            : [];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

function rememberUpload(target: UploadTarget, upload: RememberedUpload) {
  try {
    localStorage.setItem(
      STORAGE_PREFIX + uploadKey(target, upload.name, upload.version),
      JSON.stringify(upload),
    );
  } catch {
    // Storage full or disabled: the session can still be finished in this tab.
  }
  recordsChanged();
}

/**
 * The unfinished session that a new upload of `name:version` would leave
 * unreachable, if any. `unfinished` is what the server confirmed, when read;
 * until then the remembered records decide. A version held by a task is
 * `uploadBusy` instead, and an empty version never collides.
 */
export function unfinishedConflict(
  target: UploadTarget,
  name: string,
  version: string,
  unfinished: UnfinishedUpload[] | undefined,
): RememberedUpload | null {
  const n = name.trim().toLowerCase();
  const v = version.trim().toLowerCase();
  if (!n || !v || uploadBusy(target, n, v)) return null;

  const candidates = unfinished
    ? unfinished.map((u) => u.remembered)
    : rememberedUploads(target);
  return (
    candidates.find(
      (u) => u.name.toLowerCase() === n && u.version.toLowerCase() === v,
    ) ?? null
  );
}

export function forgetUpload(target: UploadTarget, id: string) {
  let forgot = false;
  try {
    for (const upload of rememberedUploads(target)) {
      if (upload.id !== id) continue;
      localStorage.removeItem(
        STORAGE_PREFIX + uploadKey(target, upload.name, upload.version),
      );
      forgot = true;
    }
  } catch {
    // Storage disabled: nothing was remembered.
  }
  if (forgot) recordsChanged();
}

export type UnfinishedUpload = {
  remembered: RememberedUpload;
  session: UploadSession;
};

/**
 * The sessions this browser started on the registry and did not finish, as the
 * server sees them now. Sessions the server no longer has, or that were
 * published meanwhile, are forgotten; one that cannot be read is left out
 * this time. Aborting `signal` stops the reads with `UploadAbortedError`.
 */
export async function readUnfinishedUploads(
  api: UploadApi,
  target: UploadTarget,
  signal?: AbortSignal,
  deps?: SessionReadDeps,
): Promise<UnfinishedUpload[]> {
  const found = await Promise.all(
    rememberedUploads(target).map(async (remembered) => {
      try {
        const session = await readSession(
          api,
          target,
          remembered.id,
          signal,
          deps,
        );
        if (session.phase === "completed") {
          forgetUpload(target, remembered.id);
          return null;
        }
        return { remembered, session };
      } catch (err) {
        if (err instanceof UploadAbortedError) throw err;
        if (err instanceof UploadRequestError && err.status === 404) {
          forgetUpload(target, remembered.id);
        }
        return null;
      }
    }),
  );

  return found.filter((u): u is UnfinishedUpload => u !== null);
}

const tasks = new Map<string, ModelUploadTask>();
/** Stops each task's activity reports. */
const reporters = new Map<ModelUploadTask, () => void>();
const listeners = new Set<() => void>();
let snapshots = new Map<string, ModelUploadTask[]>();
const notify = () => {
  snapshots = new Map();
  for (const l of listeners) l();
};

export function subscribeTasks(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The tasks of a registry in the order they started. The same array is
 * returned until a task is added or dropped. */
export function tasksFor(target: UploadTarget): ModelUploadTask[] {
  const key = registryKey(target);
  let list = snapshots.get(key);
  if (!list) {
    list = [...tasks.values()].filter((t) => registryKey(t.target) === key);
    snapshots.set(key, list);
  }
  return list;
}

const ended = (task: ModelUploadTask) => {
  const { phase, failure } = task.getState();
  return (
    phase === "completed" ||
    phase === "cancelled" ||
    failure?.failure.kind === "gone"
  );
};

/** Whether a task holds this model version and has not ended: a second
 * upload of it is refused. Paused and failed tasks still hold their session. */
export function uploadBusy(
  target: UploadTarget,
  name: string,
  version: string,
): boolean {
  const task = tasks.get(uploadKey(target, name, version));
  return !!task && !ended(task);
}

/** The sessions that tasks of this tab hold, ended or not. */
export function heldSessions(): Set<string> {
  return new Set([...tasks.values()].map((t) => t.getState().id));
}

/** Whether any task is transferring or completing, to warn before unload. */
export function anyTaskActive(): boolean {
  return [...tasks.values()].some((t) => t.active);
}

export class UploadBusyError extends Error {
  constructor(name: string, version: string) {
    super(`${name}:${version} is already being uploaded.`);
  }
}

/**
 * Starts a task for a session and keeps it until dismissed. The session is
 * forgotten from storage once it ends: published, cancelled or gone. Throws
 * `UploadBusyError` when another task holds the same model version.
 */
export function startTask(
  target: UploadTarget,
  session: UploadSession,
  files: File[],
  root: string,
  deps: UploadTaskDeps,
): ModelUploadTask {
  const key = uploadKey(target, session.name, session.version);
  const previous = tasks.get(key);
  if (previous && !ended(previous)) {
    throw new UploadBusyError(session.name, session.version);
  }
  if (previous) {
    reporters.get(previous)?.();
    reporters.delete(previous);
    tasks.delete(key);
  }

  const task = new ModelUploadTask(target, session, files, deps);
  task.subscribe(() => {
    if (ended(task)) forgetUpload(target, session.id);
  });
  tasks.set(key, task);
  // After the task holds it, so record listeners do not see it as left behind.
  rememberUpload(target, {
    id: session.id,
    name: session.name,
    version: session.version,
    root,
  });
  reporters.set(task, reportUploadActivity(task));
  notify();
  void task.start(session);

  return task;
}

/** Drops a task that has ended, or one the user leaves behind (a paused or
 * failed task stays remembered and can be continued later). */
export function dismissTask(task: ModelUploadTask): void {
  for (const [key, t] of tasks) {
    if (t !== task) continue;
    if (task.active) task.pause();
    tasks.delete(key);
    reporters.get(task)?.();
    reporters.delete(task);
    // Ended tasks stay among the recent ones; a task left behind unfinished is
    // listed on the registry page instead.
    if (!ended(task) && task.getState().phase !== "failed") {
      activity.remove(uploadActivityId(task.getState().id));
    }
    notify();
  }
}
