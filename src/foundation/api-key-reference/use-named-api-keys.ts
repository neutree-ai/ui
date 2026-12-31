import { useCustom } from "@refinedev/core";
import { useMemo } from "react";
import { ALL_WORKSPACES } from "@/foundation/hooks/use-workspace";
import {
  type ApiKeyName,
  mergeNamedApiKeys,
  type NamedApiKey,
} from "./named-api-keys";
import { useApiKeys } from "./use-api-keys";

/**
 * The API keys of a workspace, or of all, that the caller may see by name.
 * `readable` marks the ones whose page the caller can open.
 */
export const useNamedApiKeys = (
  workspace: string | undefined,
): NamedApiKey[] => {
  const readable = useApiKeys(workspace);
  const { data } = useCustom<ApiKeyName[]>({
    url: "/rpc/get_api_key_names",
    method: "post",
    config: {
      payload: { p_workspace: workspace === ALL_WORKSPACES ? null : workspace },
    },
    queryOptions: {
      enabled: Boolean(workspace),
      // Every row that names a key mounts this query.
      staleTime: 60_000,
      // On by default in Refine's client; it would offer the keys of the
      // workspace that was left.
      keepPreviousData: false,
    },
    successNotification: false,
    errorNotification: false,
  });
  const names = data?.data;
  return useMemo(() => mergeNamedApiKeys(readable, names), [readable, names]);
};
