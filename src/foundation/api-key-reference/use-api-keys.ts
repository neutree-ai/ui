import { useList } from "@refinedev/core";
import type { ApiKeySummary } from "./api-key-label";

const NO_KEYS: ApiKeySummary[] = [];

/** The API keys of a workspace that the caller can open. */
export const useApiKeys = (workspace: string | undefined) => {
  const { data } = useList<ApiKeySummary>({
    resource: "api_keys",
    pagination: { mode: "off" },
    meta: { workspace },
    queryOptions: { enabled: Boolean(workspace) },
  });
  return data?.data ?? NO_KEYS;
};
