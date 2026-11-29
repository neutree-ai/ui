import type { ModelRegistry } from "@/domains/model-registry/types";
import { registryContentsAreMeasured } from "@/foundation/model-reference/model-registry-visibility";

/**
 * What a registry's counters show: `notCounted` where the control plane does
 * not measure contents (decided by `visibility`, so an unselected one is not
 * read as public), `collecting` before the first measurement (never 0), else
 * the measured counters.
 */
export function registryStatsView(registry: ModelRegistry) {
  if (!registryContentsAreMeasured(registry.visibility)) {
    return { state: "notCounted" } as const;
  }
  const stats = registry.status?.stats;
  if (!stats) {
    return { state: "collecting" } as const;
  }
  return {
    state: "measured",
    modelCount: stats.model_count,
    storageBytes: stats.storage_bytes,
    updatedAt: stats.stats_updated_at,
  } as const;
}

/**
 * What the unreachable notice states: the server's error message and when it
 * last checked the registry (`last_checked_at`, not the transition time); null
 * when absent.
 */
export function registryOutageView(registry: ModelRegistry) {
  return {
    errorMessage: registry.status?.error_message || null,
    lastCheckedAt: registry.status?.last_checked_at || null,
  };
}
