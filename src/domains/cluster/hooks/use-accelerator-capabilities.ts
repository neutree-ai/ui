import { useCustom } from "@refinedev/core";
import type { AcceleratorCapabilities } from "@/domains/cluster/types";

export function useAcceleratorCapabilities(enabled: boolean) {
  const { data, isError } = useCustom<AcceleratorCapabilities>({
    url: "/accelerators/capabilities",
    method: "get",
    queryOptions: { enabled, staleTime: 5 * 60 * 1000, retry: false },
    errorNotification: false,
  });
  return isError ? undefined : data?.data;
}
