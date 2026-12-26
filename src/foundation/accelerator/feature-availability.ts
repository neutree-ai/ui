import { compareVersions } from "compare-versions";
import type { FeatureCompatibility } from "@/foundation/types/resource-types";

type Cluster = {
  spec: {
    type: string;
    accelerator_virtualization?: { enabled?: boolean } | null;
  };
  status: { version?: string } | null;
};

export function acceleratorFeatureAvailability(
  cluster: Cluster,
  rule?: FeatureCompatibility,
) {
  if (!rule?.cluster_types.includes(cluster.spec.type)) return "hidden";
  try {
    const version = cluster.status?.version?.trim() ?? "";
    if (compareVersions(version, rule.min_cluster_version) < 0)
      return "upgrade";
  } catch {
    return "unknown";
  }
  if (
    rule.requires_virtualization &&
    !cluster.spec.accelerator_virtualization?.enabled
  )
    return "disabled";
  return "enabled";
}
