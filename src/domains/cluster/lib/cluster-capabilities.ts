import { compareVersions } from "compare-versions";
import type { Cluster } from "@/domains/cluster/types";
import type {
  Capability,
  CapabilityRequirements,
} from "@/foundation/types/system-types";
import { isAcceleratorVirtualizationEnabled } from "./accelerator-virtualization";

// Enabling a prerequisite does not grant plugin support for the requested capability.
export function isCapabilityEnabled(
  cluster: Cluster,
  capability: Capability,
): boolean {
  return (
    capability !== "accelerator_virtualization" ||
    isAcceleratorVirtualizationEnabled(cluster)
  );
}

export function getCapabilityAvailability(
  cluster: Cluster,
  requirements?: CapabilityRequirements,
) {
  if (!requirements?.cluster_types.includes(cluster.spec.type)) return "hidden";
  try {
    // A requested upgrade does not make the capability available until it runs.
    const version = cluster.status?.version?.trim() ?? "";
    if (compareVersions(version, requirements.min_cluster_version) < 0)
      return "upgrade";
  } catch {
    return "unknown";
  }
  for (const dependency of requirements.requires ?? []) {
    if (!isCapabilityEnabled(cluster, dependency)) return "disabled";
  }
  return "enabled";
}
