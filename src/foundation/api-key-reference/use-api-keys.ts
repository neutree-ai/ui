import { useList } from "@refinedev/core";
import type { ApiKeySummary } from "./api-key-label";

/** The API keys of a workspace, to pick one or to name one by its id. */
export const useApiKeys = (workspace: string | undefined) => {
  const { data } = useList<ApiKeySummary>({
    resource: "api_keys",
    pagination: { mode: "off" },
    meta: { workspace },
    queryOptions: { enabled: Boolean(workspace) },
  });
  return data?.data ?? [];
};
