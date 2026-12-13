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

/**
 * Upload tasks outlive the dialog that starts them: closing the dialog or
 * leaving the page keeps the transfer running, and reopening the dialog on the
 * registry shows it again. The sessions are also remembered in localStorage,
 * so after a reload the dialog can offer to continue them; the files must
 * then be picked again, since a page cannot keep access to them.
 */

const STORAGE_PREFIX = "neutree:model-uploads:";

/** What is remembered about an unfinished session. */
export type RememberedUpload = {
  id: string;
  name: string;
  version: string;
  /** The directory that was picked, to say which one to pick again. */
  root: string;
};

const keyOf = (target: UploadTarget) =>
  `${target.workspace}/${target.registry}`;

export function rememberedUploads(target: UploadTarget): RememberedUpload[] {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + keyOf(target));
    const list = raw ? (JSON.parse(raw) as RememberedUpload[]) : [];
    return Array.isArray(list) ? list.filter((u) => u?.id) : [];
  } catch {
    return [];
  }
}

function writeRemembered(target: UploadTarget, list: RememberedUpload[]) {
  try {
    const key = STORAGE_PREFIX + keyOf(target);
    if (list.length) localStorage.setItem(key, JSON.stringify(list));
    else localStorage.removeItem(key);
  } catch {
    // Storage full or disabled: the session can still be finished in this tab.
  }
}

function rememberUpload(target: UploadTarget, upload: RememberedUpload) {
  writeRemembered(target, [
    ...rememberedUploads(target).filter((u) => u.id !== upload.id),
    upload,
  ]);
}

export function forgetUpload(target: UploadTarget, id: string) {
  writeRemembered(
    target,
    rememberedUploads(target).filter((u) => u.id !== id),
  );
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
const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

export function subscribeTasks(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The task running for a registry, if any. One at a time per registry. */
export function taskFor(target: UploadTarget): ModelUploadTask | undefined {
  return tasks.get(keyOf(target));
}

/** Whether any task is transferring or completing, to warn before unload. */
export function anyTaskActive(): boolean {
  return [...tasks.values()].some((t) => t.active);
}

/**
 * Starts a task for a session and keeps it until dismissed. The session is
 * forgotten from storage once it ends: published, cancelled or gone.
 */
export function startTask(
  target: UploadTarget,
  session: UploadSession,
  files: File[],
  root: string,
  deps: UploadTaskDeps,
): ModelUploadTask {
  dismissTask(target);

  const task = new ModelUploadTask(target, session, files, deps);
  rememberUpload(target, {
    id: session.id,
    name: session.name,
    version: session.version,
    root,
  });
  task.subscribe(() => {
    const { phase, failure } = task.getState();
    if (
      phase === "completed" ||
      phase === "cancelled" ||
      failure?.failure.kind === "gone"
    ) {
      forgetUpload(target, session.id);
    }
  });
  tasks.set(keyOf(target), task);
  notify();
  void task.start(session);

  return task;
}

/** Drops a task that has ended, or one the user leaves behind (a paused or
 * failed task stays remembered and can be continued later). */
export function dismissTask(target: UploadTarget): void {
  const task = tasks.get(keyOf(target));
  if (!task) return;
  if (task.active) task.pause();
  tasks.delete(keyOf(target));
  notify();
}
