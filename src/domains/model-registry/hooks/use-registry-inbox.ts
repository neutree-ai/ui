import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useInvalidateRegistryModels } from "@/domains/model-registry/hooks/use-invalidate-registry-models";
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
import { registryProblemText } from "@/domains/model-registry/lib/registry-problems";
import type { ModelRegistry } from "@/domains/model-registry/types";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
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

/** Imports one inbox directory. On success the directory is dropped from the
 * cached listing instead of walking NFS again, and a toast names the stored
 * `name:version` with any warnings. The toast lives here, not with the caller,
 * because dropping the row unmounts the caller's panel. */
export const useImportFromRegistryInbox = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const invalidateModels = useInvalidateRegistryModels();

  return useMutation<InboxImportResult, RegistryModelError, ImportVariables>({
    mutationFn: ({ workspace, registry, dir, body }) =>
      importFromRegistryInbox(workspace, registry, dir, body),
    onSuccess: (result, { workspace, registry, dir }) => {
      const warnings = result.warnings ?? [];

      toast.success(
        t("model_registries.inbox.success", {
          tag: `${result.name}:${result.version}`,
        }),
        warnings.length
          ? {
              description: warnings
                .map((w) => registryProblemText(w, t))
                .join("; "),
            }
          : undefined,
      );
      queryClient.setQueryData<InboxEntry[]>(
        inboxKey(workspace, registry),
        (list) => list?.filter((e) => e.name !== dir),
      );
      invalidateModels(workspace, registry);
    },
  });
};

/** What the registry page offers for an inbox import, for the signed-in user.
 * Import takes `model:push` in the registry's workspace. */
export const useInboxEntryPoint = (
  workspace: string,
  registry: ModelRegistry | undefined,
): InboxEntryPoint => {
  const hasInbox = !!registry && registryHasInbox(registry);
  const { allowed } = useHasWorkspacePermission("model:push", workspace, {
    enabled: hasInbox && !!workspace,
  });

  return registry ? inboxEntryPoint(registry, allowed) : { kind: "hidden" };
};
