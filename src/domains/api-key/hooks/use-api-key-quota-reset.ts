import { useCustomMutation, useInvalidate } from "@refinedev/core";
import { useCallback } from "react";

// reset_api_key_quota zeroes the current period's usage of the whole key or of
// one model. The caller owns the notifications, so refine's are off.
export function useApiKeyQuotaReset() {
  const { mutateAsync } = useCustomMutation();
  const invalidate = useInvalidate();

  return useCallback(
    async (apiKeyId: string, model?: string) => {
      await mutateAsync({
        url: "/rpc/reset_api_key_quota",
        method: "post",
        values: { p_id: apiKeyId, p_model: model ?? null },
        successNotification: false,
        errorNotification: false,
      });
      // The list shows each key's consumption too.
      await invalidate({ resource: "api_keys", invalidates: ["list"] });
    },
    [mutateAsync, invalidate],
  );
}
