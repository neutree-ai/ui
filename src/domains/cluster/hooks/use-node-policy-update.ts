import {
  useCustomMutation,
  useDataProvider,
  useInvalidate,
} from "@refinedev/core";
import { useState } from "react";
import { toast } from "sonner";
import type { buildNodePolicyUpdate } from "@/domains/cluster/lib/node-policy";
import type { Cluster } from "@/domains/cluster/types";
import { getErrorMessage } from "@/foundation/scene/error-message";

export function useNodePolicyUpdate(cluster: Cluster, onClose: () => void) {
  const provider = useDataProvider();
  const invalidate = useInvalidate();
  const { mutateAsync } = useCustomMutation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function updateNodePolicy(
    buildUpdate: (
      latestCluster: Cluster,
    ) => ReturnType<typeof buildNodePolicyUpdate> | null,
    successMessage: string,
    conflictMessage: string,
  ) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const { data: latestCluster } = await provider().getOne<Cluster>({
        resource: "clusters",
        id: cluster.id,
      });
      const request = latestCluster && buildUpdate(latestCluster);
      if (!request) throw new Error(conflictMessage);
      const result = await mutateAsync({
        ...request,
        method: "patch",
        meta: { headers: { Prefer: "return=representation" } },
        successNotification: false,
        errorNotification: false,
      });
      if (!Array.isArray(result.data) || result.data.length !== 1)
        throw new Error(conflictMessage);
      toast.success(successMessage);
      onClose();
    } catch (cause) {
      setError(getErrorMessage(cause, conflictMessage));
    } finally {
      setSaving(false);
      await invalidate({
        resource: "clusters",
        id: cluster.metadata.name,
        invalidates: ["list", "detail"],
      });
    }
  }

  return { updateNodePolicy, saving, error };
}
