import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  registryAcceptsUploads,
  type UploadEntryPoint,
  uploadEntryPoint,
} from "@/domains/model-registry/lib/model-upload";
import {
  anyTaskActive,
  forgetUpload,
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
  UploadRequestError,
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

/** The states of several tasks, in their order. */
export const useUploadTaskStates = (
  tasks: ModelUploadTask[],
): UploadTaskState[] => {
  const cache = useRef<UploadTaskState[]>([]);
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
    const next = tasks.map((t) => t.getState());
    const prev = cache.current;
    if (prev.length === next.length && next.every((s, i) => s === prev[i])) {
      return prev;
    }
    cache.current = next;
    return next;
  }, [tasks]);

  return useSyncExternalStore(subscribe, snapshot);
};

/** Whether a running task already holds this model version on the registry. */
export const useUploadBusy = (
  target: UploadTarget,
  name: string,
  version: string,
): boolean => {
  // Subscribed so the answer follows the tasks' phases.
  useUploadTaskStates(useUploadTasks(target));
  return !!name && !!version && uploadBusy(target, name, version);
};

type CreateVariables = {
  target: UploadTarget;
  body: CreateUploadBody;
  files: File[];
  root: string;
};

/** Creates a session for a picked directory and starts uploading it. */
export const useCreateUpload = () =>
  useMutation<
    ModelUploadTask,
    UploadRequestError | UploadBusyError,
    CreateVariables
  >({
    mutationFn: async ({ target, body, files, root }) => {
      if (body.version && uploadBusy(target, body.name, body.version)) {
        throw new UploadBusyError(body.name, body.version);
      }
      const session = await uploadApi.create(target, body);
      return startTask(target, session, files, root, { api: uploadApi });
    },
  });

/** Continues a remembered session with the files picked again (none when the
 * session already holds every file). Throws `UploadBusyError` when another
 * task holds the same model version. */
export const continueUpload = (
  target: UploadTarget,
  session: UploadSession,
  files: File[],
  root: string,
) => startTask(target, session, files, root, { api: uploadApi });

const unfinishedKey = (target: UploadTarget, scope?: string) => [
  "model-uploads-unfinished",
  target.workspace,
  target.registry,
  ...(scope ? [scope] : []),
];

/**
 * The sessions this browser started on the registry and did not finish, as the
 * server sees them now, read again when the registry's tasks change. Reads
 * wait out a slow or busy server; disabling the query (closing the dialog)
 * stops them. Each `scope` (the dialog, the page's banner) reads on its own,
 * so disabling one does not stop the other.
 */
export const useUnfinishedUploads = (
  target: UploadTarget,
  enabled: boolean,
  scope: "dialog" | "page",
) => {
  const queryClient = useQueryClient();
  const { workspace, registry } = target;
  const tasks = useUploadTasks(target);
  const seenTasks = useRef(tasks);

  useEffect(() => {
    if (!enabled) {
      void queryClient.cancelQueries({
        queryKey: unfinishedKey({ workspace, registry }, scope),
        exact: true,
      });
    }
  }, [enabled, queryClient, workspace, registry, scope]);

  useEffect(() => {
    if (seenTasks.current === tasks) return;
    seenTasks.current = tasks;
    if (enabled) {
      void queryClient.invalidateQueries({
        queryKey: unfinishedKey({ workspace, registry }, scope),
        exact: true,
      });
    }
  }, [tasks, enabled, queryClient, workspace, registry, scope]);

  return useQuery<UnfinishedUpload[]>({
    queryKey: unfinishedKey(target, scope),
    enabled,
    staleTime: 0,
    cacheTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => readUnfinishedUploads(uploadApi, target, signal),
  });
};

/** Deletes a remembered session and what it holds. */
export const useDiscardUpload = () => {
  const queryClient = useQueryClient();

  return useMutation<
    void,
    UploadRequestError,
    { target: UploadTarget; id: string }
  >({
    mutationFn: async ({ target, id }) => {
      try {
        await uploadApi.remove(target, id);
      } catch (err) {
        if (!(err instanceof UploadRequestError && err.status === 404)) {
          throw err;
        }
      }
      forgetUpload(target, id);
    },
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
