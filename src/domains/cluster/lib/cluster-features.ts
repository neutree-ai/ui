import { compareVersions } from "compare-versions";
import type { Cluster } from "@/domains/cluster/types";
import type {
  Feature,
  FeatureCompatibility,
} from "@/foundation/types/system-types";
import { isAcceleratorVirtualizationEnabled } from "./accelerator-virtualization";

// Only features with a cluster setting require an explicit opt-in.
const explicitClusterFeatures = new Map<Feature, (cluster: Cluster) => boolean>(
  [["accelerator_virtualization", isAcceleratorVirtualizationEnabled]],
);

export function isFeatureEnabled(cluster: Cluster, feature: Feature): boolean {
  return explicitClusterFeatures.get(feature)?.(cluster) ?? true;
}

export function getFeatureAvailability(
  cluster: Cluster,
  rule?: FeatureCompatibility,
) {
  if (!rule?.cluster_types.includes(cluster.spec.type)) return "hidden";
  try {
    // A requested upgrade does not make the feature available until it runs.
    const version = cluster.status?.version?.trim() ?? "";
    if (compareVersions(version, rule.min_cluster_version) < 0)
      return "upgrade";
  } catch {
    return "unknown";
  }
  for (const feature of rule.require_features ?? []) {
    if (!isFeatureEnabled(cluster, feature)) return "disabled";
  }
  return "enabled";
}
