import { useCustomMutation, useInvalidate } from "@refinedev/core";
import { useCallback } from "react";
import { rotatedKeySecret } from "@/domains/api-key/lib/api-key-rotate-reset";

// rotate_api_key replaces the key's secret in place (same id, usage and logs).
// The caller owns the notifications, so refine's are off.
export function useApiKeyRotate() {
  const { mutateAsync } = useCustomMutation();
  const invalidate = useInvalidate();

  return useCallback(
    async (apiKeyId: string): Promise<string | null> => {
      const { data } = await mutateAsync({
        url: "/rpc/rotate_api_key",
        method: "post",
        values: { p_id: apiKeyId },
        successNotification: false,
        errorNotification: false,
      });
      await invalidate({
        resource: "api_keys",
        invalidates: ["list", "detail"],
      });
      return rotatedKeySecret(data);
    },
    [mutateAsync, invalidate],
  );
}
