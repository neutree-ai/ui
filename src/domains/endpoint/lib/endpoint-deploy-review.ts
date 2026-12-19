import type { Endpoint } from "@/domains/endpoint/types";
import {
  kvCacheTimeoutSeconds,
  replicaCount,
} from "./endpoint-display-summary";

/** Whether the form has a model to estimate weights for. */
export const endpointHasModel = (values: Endpoint) =>
  Boolean(values.spec.model?.name);

/**
 * The review step's semantic summary values. Empty identities stay null so
 * their renderer can use the shared empty-value treatment; empty resources
 * show zero; the cache timeout is null while the cache is off.
 */
export function endpointReviewSummary(values: Endpoint) {
  const { model, cluster, resources, engine, kv_cache } = values.spec;
  return {
    model: model?.name || null,
    resources: {
      cluster: cluster || null,
      count: replicaCount(values.spec.replicas),
      cpu: resources?.cpu ?? 0,
      memory: resources?.memory ?? 0,
      gpu: resources?.gpu ?? 0,
    },
    engine: {
      engine: engine?.engine || null,
      version: engine?.version || null,
    },
    cacheTimeout: kv_cache ? kvCacheTimeoutSeconds(kv_cache) : null,
  };
}
