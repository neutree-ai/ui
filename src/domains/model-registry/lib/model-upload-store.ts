import { uploadTag } from "@/domains/model-registry/lib/model-upload";
import { reportUploadActivity } from "@/domains/model-registry/lib/model-upload-activity";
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

/** Tasks outlive the dialog that starts them; their sessions are remembered in
 * localStorage so a reload can offer to continue them with the files picked
 * again, since a page cannot keep access to them. */

const STORAGE_PREFIX = "neutree:model-uploads:";

/** What is remembered about an unfinished session. */
export type RememberedUpload = {
  id: string;
  name: string;
  version: string;
  /** The directory that was picked, to say which one to pick again. */
  root: string;
};

type ModelVersion = Pick<RememberedUpload, "name" | "version">;

const registryKey = (target: UploadTarget) =>
  `${target.workspace}/${target.registry}`;

// The server stores name and version lowercased, so "Qwen:V1" is qwen:v1.
const uploadKey = (target: UploadTarget, { name, version }: ModelVersion) =>
  `${registryKey(target)}/${name.toLowerCase()}/${version.toLowerCase()}`;

/** The localStorage key of a session's record. */
export const storageKey = (target: UploadTarget, upload: ModelVersion) =>
  STORAGE_PREFIX + uploadKey(target, upload);

function parseRecord(value: string | null): RememberedUpload | null {
  try {
    const upload = JSON.parse(value ?? "null") as RememberedUpload | null;
    return upload?.id ? upload : null;
  } catch {
    return null;
  }
}

/** Every remembered session, in key order. */
function readRecords(): { target: UploadTarget; upload: RememberedUpload }[] {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    return keys.sort().flatMap((key) => {
      const [workspace, registry] = key.slice(STORAGE_PREFIX.length).split("/");
      const upload = parseRecord(localStorage.getItem(key));
      return workspace && registry && upload
        ? [{ target: { workspace, registry }, upload }]
        : [];
    });
  } catch {
    return [];
  }
}

export function rememberedUploads(target: UploadTarget): RememberedUpload[] {
  const key = registryKey(target);
  return readRecords()
    .filter((r) => registryKey(r.target) === key)
    .map((r) => r.upload);
}

/** The remembered sessions of every registry of `workspace`, or of every
 * workspace when it is null, in key order. */
export function rememberedUploadsIn(
  workspace: string | null,
): { target: UploadTarget; upload: RememberedUpload }[] {
  return readRecords().filter(
    (r) => workspace === null || r.target.workspace === workspace,
  );
}

const recordListeners = new Set<() => void>();
const recordsChanged = () => {
  for (const l of recordListeners) l();
};
const onStorage = (e: StorageEvent) => {
  if (e.key === null || e.key.startsWith(STORAGE_PREFIX)) recordsChanged();
};

/** Called when this tab or another one remembers or forgets a session. */
export function subscribeRecords(listener: () => void): () => void {
  if (!recordListeners.size) window.addEventListener("storage", onStorage);
  recordListeners.add(listener);
  return () => {
    recordListeners.delete(listener);
    if (!recordListeners.size) {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function rememberUpload(target: UploadTarget, upload: RememberedUpload) {
  try {
    localStorage.setItem(storageKey(target, upload), JSON.stringify(upload));
  } catch {
    // Storage full or disabled: the session can still be finished in this tab.
  }
  recordsChanged();
}

/** Forgets a session's record, unless a newer session of the same version
 * has replaced it. */
export function forgetUpload(
  target: UploadTarget,
  upload: ModelVersion & { id: string },
) {
  try {
    const key = storageKey(target, upload);
    if (parseRecord(localStorage.getItem(key))?.id !== upload.id) return;
    localStorage.removeItem(key);
  } catch {
    // Storage disabled: nothing was remembered.
    return;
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

export type UnfinishedUpload = {
  remembered: RememberedUpload;
  session: UploadSession;
};

type ReadUnfinishedOptions = SessionReadDeps & {
  signal?: AbortSignal;
  /** Sessions a task holds, which are not read. */
  held?: ReadonlySet<string>;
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
  { signal, held = new Set(), ...deps }: ReadUnfinishedOptions = {},
): Promise<UnfinishedUpload[]> {
  const found = await Promise.all(
    rememberedUploads(target)
      .filter((remembered) => !held.has(remembered.id))
      .map(async (remembered) => {
        try {
          const session = await readSession(
            api,
            target,
            remembered.id,
            signal,
            deps,
          );
          if (session.phase === "completed") {
            forgetUpload(target, remembered);
            return null;
          }
          return { remembered, session };
        } catch (err) {
          if (err instanceof UploadAbortedError) throw err;
          if (err instanceof UploadRequestError && err.status === 404) {
            forgetUpload(target, remembered);
          }
          return null;
        }
      }),
  );

  return found.filter((u): u is UnfinishedUpload => u !== null);
}

/** Deletes a remembered session and what it holds, then forgets it. A session
 * the server no longer has counts as deleted. */
export async function discardUpload(
  api: UploadApi,
  target: UploadTarget,
  upload: ModelVersion & { id: string },
  files?: number,
): Promise<void> {
  try {
    await api.remove(target, upload.id, files);
  } catch (err) {
    if (!(err instanceof UploadRequestError && err.status === 404)) throw err;
  }
  forgetUpload(target, upload);
}

const tasks = new Map<string, ModelUploadTask>();
/** Stops each task's subscriptions and activity reports; `drop` also
 * removes its activity item. */
const teardowns = new Map<ModelUploadTask, (drop: boolean) => void>();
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
  const task = tasks.get(uploadKey(target, { name, version }));
  return !!task && !ended(task);
}

/** The sessions that tasks of this tab hold, ended or not. */
export function heldSessions(): Set<string> {
  return new Set([...tasks.values()].map((t) => t.getState().id));
}

/** Whether any task is transferring or completing. */
export function anyTaskActive(): boolean {
  return [...tasks.values()].some((t) => t.active);
}

const warnBeforeUnload = (e: BeforeUnloadEvent) => {
  e.preventDefault();
  e.returnValue = "";
};
let unloadWarning = false;

/** Asks before the tab is closed or reloaded while a task runs, whatever page
 * is shown. */
function syncUnloadWarning() {
  const active = anyTaskActive();
  if (active === unloadWarning) return;
  unloadWarning = active;
  if (active) window.addEventListener("beforeunload", warnBeforeUnload);
  else window.removeEventListener("beforeunload", warnBeforeUnload);
}

export class UploadBusyError extends Error {
  constructor(name: string, version: string) {
    super(`${uploadTag({ name, version })} is already being uploaded.`);
  }
}

export type StartTaskDeps = UploadTaskDeps & {
  /** Called once when the task publishes, whatever page is shown then. */
  onCompleted?: (target: UploadTarget) => void;
};

function dropTask(key: string, task: ModelUploadTask, drop: boolean) {
  tasks.delete(key);
  teardowns.get(task)?.(drop);
  teardowns.delete(task);
  syncUnloadWarning();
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
  { onCompleted, ...deps }: StartTaskDeps,
): ModelUploadTask {
  const key = uploadKey(target, session);
  const previous = tasks.get(key);
  if (previous && !ended(previous)) {
    throw new UploadBusyError(session.name, session.version);
  }
  if (previous) dropTask(key, previous, false);

  const task = new ModelUploadTask(target, session, files, deps);
  let completed = false;
  const off = task.subscribe(() => {
    syncUnloadWarning();
    if (ended(task)) forgetUpload(target, session);
    if (!completed && task.getState().phase === "completed") {
      completed = true;
      onCompleted?.(target);
    }
  });
  tasks.set(key, task);
  // After the task holds it, so record listeners do not see it as left behind.
  rememberUpload(target, {
    id: session.id,
    name: session.name,
    version: session.version,
    root,
  });
  const stopReport = reportUploadActivity(task);
  teardowns.set(task, (drop) => {
    off();
    stopReport({ drop });
  });
  notify();
  void task.start(session);
  syncUnloadWarning();

  return task;
}

/** Drops a task that has ended, or one the user leaves behind (a paused or
 * failed task stays remembered and can be continued later). */
export function dismissTask(task: ModelUploadTask): void {
  const key = uploadKey(task.target, task.getState());
  if (tasks.get(key) !== task) return;
  if (task.active) task.pause();
  // Ended and failed tasks stay among the recent activities; one left behind
  // unfinished is listed on the registry page instead.
  dropTask(key, task, !ended(task) && task.getState().phase !== "failed");
  notify();
}
