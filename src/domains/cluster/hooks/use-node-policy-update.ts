import {
  useCustomMutation,
  useDataProvider,
  useInvalidate,
} from "@refinedev/core";
import { useState } from "react";
import { toast } from "sonner";
import type { nodePolicyUpdate } from "@/domains/cluster/lib/device-cordon";
import type { Cluster } from "@/domains/cluster/types";
import { getErrorMessage } from "@/foundation/scene/error-message";

export function useNodePolicyUpdate(cluster: Cluster, onClose: () => void) {
  const provider = useDataProvider();
  const invalidate = useInvalidate();
  const { mutateAsync } = useCustomMutation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function update(
    build: (latest: Cluster) => ReturnType<typeof nodePolicyUpdate> | null,
    success: string,
    conflict: string,
  ) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const { data: latest } = await provider().getOne<Cluster>({
        resource: "clusters",
        id: cluster.id,
      });
      const request = latest && build(latest);
      if (!request) throw new Error(conflict);
      const result = await mutateAsync({
        ...request,
        method: "patch",
        meta: { headers: { Prefer: "return=representation" } },
        successNotification: false,
        errorNotification: false,
      });
      if (!Array.isArray(result.data) || result.data.length !== 1)
        throw new Error(conflict);
      toast.success(success);
      onClose();
    } catch (cause) {
      setError(getErrorMessage(cause, conflict));
    } finally {
      setSaving(false);
      await invalidate({
        resource: "clusters",
        id: cluster.metadata.name,
        invalidates: ["list", "detail"],
      });
    }
  }

  return { update, saving, error };
}
