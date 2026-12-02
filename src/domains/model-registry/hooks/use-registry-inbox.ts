import { useInvalidate } from "@refinedev/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchRegistryInbox,
  type InboxEntry,
  type InboxImportBody,
  type InboxImportResult,
  importFromRegistryInbox,
} from "@/domains/model-registry/lib/model-registries";
import {
  type InboxEntryPoint,
  inboxEntryPoint,
  registryHasInbox,
} from "@/domains/model-registry/lib/model-registry-inbox";
import type { ModelRegistry } from "@/domains/model-registry/types";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";
import type { RegistryModelError } from "@/foundation/model-reference/registry-models";

const inboxKey = (workspace: string, registry: string) => [
  "registry-inbox",
  workspace,
  registry,
];

/**
 * Lists a registry's inbox. Each listing walks every directory on NFS (up to
 * 30s), so it is read when asked for, not on focus or in the background.
 */
export const useRegistryInbox = (
  workspace: string,
  registry: string,
  enabled: boolean,
) =>
  useQuery<InboxEntry[], RegistryModelError>({
    queryKey: inboxKey(workspace, registry),
    queryFn: ({ signal }) => fetchRegistryInbox(workspace, registry, signal),
    enabled: enabled && Boolean(workspace && registry),
    retry: false,
    staleTime: 0,
    cacheTime: 0,
    refetchOnWindowFocus: false,
  });

type ImportVariables = {
  workspace: string;
  registry: string;
  dir: string;
  body: InboxImportBody;
};

/**
 * Imports one inbox directory. On success the directory has left the inbox, so
 * it is dropped from the cached listing rather than walking NFS again, and a
 * version has joined the registry, so the models listing and the registry row
 * (its counters) are refetched. The counters themselves move on the control plane's
 * next measurement, not on this refetch.
 */
export const useImportFromRegistryInbox = () => {
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();

  return useMutation<InboxImportResult, RegistryModelError, ImportVariables>({
    mutationFn: ({ workspace, registry, dir, body }) =>
      importFromRegistryInbox(workspace, registry, dir, body),
    onSuccess: (_data, { workspace, registry, dir }) => {
      queryClient.setQueryData<InboxEntry[]>(
        inboxKey(workspace, registry),
        (list) => list?.filter((e) => e.name !== dir),
      );
      queryClient.invalidateQueries({
        queryKey: ["registry-models", workspace, registry],
      });
      invalidate({
        resource: "model_registries",
        invalidates: ["list", "detail"],
        id: registry,
      });
    },
  });
};

/** What the registry page offers for an inbox import, for the signed-in user.
 * Import takes `model:push` in the registry's workspace. */
export const useInboxEntryPoint = (
  workspace: string,
  registry: ModelRegistry,
): InboxEntryPoint => {
  const hasInbox = registryHasInbox(registry);
  const { allowed } = useHasWorkspacePermission(
    "model:push",
    hasInbox ? workspace : "",
  );

  return inboxEntryPoint(registry, allowed);
};
