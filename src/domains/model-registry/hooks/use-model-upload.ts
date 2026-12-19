import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  registryAcceptsUploads,
  type UploadEntryPoint,
  uploadEntryPoint,
} from "@/domains/model-registry/lib/model-upload";
import {
  anyTaskActive,
  discardUpload,
  type RememberedUpload,
  readUnfinishedUploads,
  startTask,
  subscribeTasks,
  tasksFor,
  type UnfinishedUpload,
  UploadBusyError,
  uploadBusy,
} from "@/domains/model-registry/lib/model-upload-store";
import type {
  ModelUploadTask,
  UploadTaskState,
} from "@/domains/model-registry/lib/model-upload-task";
import {
  type CreateUploadBody,
  type UploadRequestError,
  type UploadSession,
  type UploadTarget,
  uploadApi,
} from "@/domains/model-registry/lib/model-uploads";
import type { ModelRegistry } from "@/domains/model-registry/types";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";

/** What the registry page offers for an upload, for the signed-in user. The
 * upload routes take `model:push` in the registry's workspace. */
export const useUploadEntryPoint = (
  workspace: string,
  registry: ModelRegistry | undefined,
): UploadEntryPoint => {
  const accepts = !!registry && registryAcceptsUploads(registry);
  const { allowed } = useHasWorkspacePermission("model:push", workspace, {
    enabled: accepts && !!workspace,
  });

  return registry ? uploadEntryPoint(registry, allowed) : { kind: "hidden" };
};

/** The upload tasks of a registry, kept across dialog and page changes. */
export const useUploadTasks = (target: UploadTarget): ModelUploadTask[] =>
  useSyncExternalStore(subscribeTasks, () => tasksFor(target));

const idleSubscribe = () => () => {};
const noState = () => null;

export const useUploadTaskState = (
  task: ModelUploadTask | undefined,
): UploadTaskState | null =>
  useSyncExternalStore(
    task ? task.subscribe : idleSubscribe,
    task ? task.getState : noState,
  );

function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) =>
      Object.is(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
      ),
    )
  );
}

/** What `select` picks from each task's state, in task order. The caller
 * re-renders only when a picked value changes (compared shallowly). */
export function useUploadTaskStates<T>(
  tasks: ModelUploadTask[],
  select: (state: UploadTaskState) => T,
): T[] {
  const cache = useRef<T[]>([]);
  const selectRef = useRef(select);
  selectRef.current = select;
  const subscribe = useCallback(
    (listener: () => void) => {
      const offs = tasks.map((t) => t.subscribe(listener));
      return () => {
        for (const off of offs) off();
      };
    },
    [tasks],
  );
  const snapshot = useCallback(() => {
    const next = tasks.map((t) => selectRef.current(t.getState()));
    const prev = cache.current;
    if (
      prev.length === next.length &&
      next.every((s, i) => shallowEqual(s, prev[i]))
    ) {
      return prev;
    }
    cache.current = next;
    return next;
  }, [tasks]);

  return useSyncExternalStore(subscribe, snapshot);
}

const heldBy = (s: UploadTaskState) => ({
  phase: s.phase,
  gone: s.failure?.failure.kind === "gone",
});

/** Whether a running task already holds this model version on the registry. */
export const useUploadBusy = (
  target: UploadTarget,
  name: string,
  version: string,
): boolean => {
  // Subscribed so the answer follows the tasks' phases.
  useUploadTaskStates(useUploadTasks(target), heldBy);
  return !!name && !!version && uploadBusy(target, name, version);
};

/** Starts a task for a session. Throws `UploadBusyError` when another task
 * holds the same model version. */
export const useStartUpload =
  () =>
  (target: UploadTarget, session: UploadSession, files: File[], root: string) =>
    startTask(target, session, files, root, { api: uploadApi });

type CreateVariables = {
  target: UploadTarget;
  body: CreateUploadBody;
  files: File[];
  root: string;
};

/** Creates a session for a picked directory and starts uploading it. */
export const useCreateUpload = () => {
  const start = useStartUpload();

  return useMutation<
    ModelUploadTask,
    UploadRequestError | UploadBusyError,
    CreateVariables
  >({
    mutationFn: async ({ target, body, files, root }) => {
      if (body.version && uploadBusy(target, body.name, body.version)) {
        throw new UploadBusyError(body.name, body.version);
      }
      const session = await uploadApi.create(target, body);
      return start(target, session, files, root);
    },
  });
};

const unfinishedKey = (target: UploadTarget, scope?: string) => [
  "model-uploads-unfinished",
  target.workspace,
  target.registry,
  ...(scope ? [scope] : []),
];

/**
 * The sessions this browser left unfinished on the registry and no task of
 * this tab holds, as the server sees them now. Each `scope` reads on its own,
 * so disabling one (closing the dialog) does not stop the other.
 */
export const useUnfinishedUploads = (
  target: UploadTarget,
  enabled: boolean,
  scope: "dialog" | "page",
) => {
  const queryClient = useQueryClient();
  const { workspace, registry } = target;
  const queryKey = useMemo(
    () => unfinishedKey({ workspace, registry }, scope),
    [workspace, registry, scope],
  );
  const tasks = useUploadTasks(target);
  const seenTasks = useRef(tasks);
  const held = useMemo(
    () => new Set(tasks.map((t) => t.getState().id)),
    [tasks],
  );
  const select = useCallback(
    (list: UnfinishedUpload[]) => list.filter((u) => !held.has(u.session.id)),
    [held],
  );

  useEffect(() => {
    if (!enabled) void queryClient.cancelQueries({ queryKey, exact: true });
  }, [enabled, queryClient, queryKey]);

  useEffect(() => {
    if (seenTasks.current === tasks) return;
    seenTasks.current = tasks;
    if (enabled) void queryClient.invalidateQueries({ queryKey, exact: true });
  }, [tasks, enabled, queryClient, queryKey]);

  return useQuery<UnfinishedUpload[]>({
    queryKey,
    enabled,
    staleTime: 0,
    cacheTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    select,
    queryFn: ({ signal }) =>
      readUnfinishedUploads(uploadApi, target, { signal, held }),
  });
};

/** Deletes a remembered session and what it holds. */
export const useDiscardUpload = () => {
  const queryClient = useQueryClient();

  return useMutation<
    void,
    UploadRequestError,
    { target: UploadTarget; upload: RememberedUpload }
  >({
    mutationFn: ({ target, upload }) =>
      discardUpload(uploadApi, target, upload),
    onSuccess: (_, { target }) => {
      queryClient.invalidateQueries({ queryKey: unfinishedKey(target) });
    },
  });
};

/** Asks before the page is closed or reloaded while an upload is running. */
export const useUploadUnloadWarning = (active: boolean) => {
  useEffect(() => {
    if (!active) return;

    const warn = (e: BeforeUnloadEvent) => {
      if (!anyTaskActive()) return;
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
};
