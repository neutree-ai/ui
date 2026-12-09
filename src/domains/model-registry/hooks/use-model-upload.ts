import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import {
  registryAcceptsUploads,
  type UploadEntryPoint,
  uploadEntryPoint,
} from "@/domains/model-registry/lib/model-upload";
import {
  anyTaskActive,
  forgetUpload,
  type RememberedUpload,
  rememberedUploads,
  startTask,
  subscribeTasks,
  taskFor,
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

/** The upload task of a registry, kept across dialog and page changes. */
export const useUploadTask = (
  target: UploadTarget,
): ModelUploadTask | undefined =>
  useSyncExternalStore(subscribeTasks, () => taskFor(target));

const idleSubscribe = () => () => {};
const noState = () => null;

export const useUploadTaskState = (
  task: ModelUploadTask | undefined,
): UploadTaskState | null =>
  useSyncExternalStore(
    task ? task.subscribe : idleSubscribe,
    task ? task.getState : noState,
  );

type CreateVariables = {
  target: UploadTarget;
  body: CreateUploadBody;
  files: File[];
  root: string;
};

/** Creates a session for a picked directory and starts uploading it. */
export const useCreateUpload = () =>
  useMutation<ModelUploadTask, UploadRequestError, CreateVariables>({
    mutationFn: async ({ target, body, files, root }) => {
      const session = await uploadApi.create(target, body);
      return startTask(target, session, files, root, { api: uploadApi });
    },
  });

/** Continues a remembered session with the files picked again (none when the
 * session already holds every file). */
export const continueUpload = (
  target: UploadTarget,
  session: UploadSession,
  files: File[],
  root: string,
) => startTask(target, session, files, root, { api: uploadApi });

export type UnfinishedUpload = {
  remembered: RememberedUpload;
  session: UploadSession;
};

const unfinishedKey = (target: UploadTarget) => [
  "model-uploads-unfinished",
  target.workspace,
  target.registry,
];

/**
 * The sessions this browser started on the registry and did not finish, as the
 * server sees them now. Sessions the server no longer has, or that were
 * published meanwhile, are forgotten.
 */
export const useUnfinishedUploads = (target: UploadTarget, enabled: boolean) =>
  useQuery<UnfinishedUpload[]>({
    queryKey: unfinishedKey(target),
    enabled,
    staleTime: 0,
    cacheTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const found = await Promise.all(
        rememberedUploads(target).map(async (remembered) => {
          try {
            const session = await uploadApi.get(target, remembered.id);
            if (session.phase === "completed") {
              forgetUpload(target, remembered.id);
              return null;
            }
            return { remembered, session };
          } catch (err) {
            if (err instanceof UploadRequestError && err.status === 404) {
              forgetUpload(target, remembered.id);
            }
            return null;
          }
        }),
      );

      return found.filter((u): u is UnfinishedUpload => u !== null);
    },
  });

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
