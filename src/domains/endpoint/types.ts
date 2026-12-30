import type { ModelRegistryVisibility } from "@/foundation/model-reference/model-registry-visibility";
import type { RecipeFeature } from "@/foundation/recipe/types";
import type { BaseStatus, Metadata } from "@/foundation/types/basic-types";
import type {
  ClusterNodeSpec,
  ClusterResourceInfo,
  EndpointResourceStatus,
} from "@/foundation/types/resource-types";
import type {
  DeploymentOptions,
  EndpointEngineSpec,
  ModelSpec,
  ReplicaSpec,
  ResourceSpec,
} from "@/foundation/types/serving-types";

export type {
  DeploymentOptions,
  EndpointEngineSpec,
  ModelSpec,
  ReplicaSpec,
  ResourceSpec,
} from "@/foundation/types/serving-types";

enum EndpointPhase {
  PENDING = "Pending",
  DEPLOYING = "Deploying",
  MODELDOWNLOADING = "ModelDownloading",
  RUNNING = "Running",
  PAUSED = "Paused",
  DELETING = "Deleting",
  FAILED = "Failed",
  DELETED = "Deleted",
}

export type EndpointPlacement = {
  node_selector?: Record<string, string>;
  device_selector?: { node: string; ids: string[] }[];
};

export type EndpointSpec = {
  placement?: EndpointPlacement | null;
  kv_cache?: {
    provider: string;
    options?: { timeout_seconds?: number; [key: string]: unknown };
  } | null;
  cluster: string;
  /**
   * Nullable: an engine that brings its own workload (Flex) deploys with no
   * model at all, and the API then omits `spec.model` entirely — see
   * `engineNeedsModelSpec`. Every reader has to handle the absence.
   */
  model: ModelSpec | null;
  engine: EndpointEngineSpec;
  resources: ResourceSpec | null;
  replicas: ReplicaSpec | null;
  deployment_options: DeploymentOptions | null;
  variables: Record<string, unknown> | null;
  env: Record<string, string> | null;
};

export type EndpointStatus = BaseStatus<EndpointPhase> & {
  kv_cache?: { provider: string; details: Record<string, unknown> } | null;
  service_url: string | null;
  served_models?: string[] | null;
  resources?: EndpointResourceStatus | null;
  model_download_completed_hash?: string | null;
};

export type Endpoint = {
  id: number;
  api_version: "v1";
  kind: "Endpoint";
  metadata: Metadata;
  spec: EndpointSpec;
  status: EndpointStatus | null;
};

// ---------------------------------------------------------------------------
// Minimal cross-domain ref types used by endpoint form hook.
// These keep the endpoint domain free of direct imports from cluster/engine/etc.
// ---------------------------------------------------------------------------

/** Minimal cluster shape needed by endpoint form */
export type EndpointClusterRef = {
  metadata: Metadata;
  spec: {
    nodes?: ClusterNodeSpec[] | null;
    type: string;
    /** The image registry this cluster pulls workload images from. */
    image_registry?: string;
    cache?: { provider: string; options: Record<string, unknown> };
    accelerator_virtualization?: { enabled?: boolean } | null;
  };
  status: {
    version?: string;
    cache?: EndpointClusterCacheStatus | null;
    component_status?: Record<string, unknown> | null;
    ready_nodes?: number;
    desired_nodes?: number;
    resource_info?: ClusterResourceInfo | null;
    /**
     * The virtualization resource keys the cluster's accelerator virtualization
     * mode supports (e.g. ["virtualization.memory_mib", "virtualization.core_percent"]).
     * Mirrors the backend AcceleratorVirtualizationStatus.supported_resources;
     * the UI gates virtualization inputs on this list only.
     */
    accelerator_virtualization?: {
      supported_resources?: string[];
    } | null;
  } | null;
};

/** Minimal engine shape needed by endpoint form */
export type EndpointEngineRef = {
  metadata: Metadata;
  spec: {
    versions: EndpointEngineVersionRef[];
    /** Nullable: composite-type fallback stores this as NULL when unset. */
    supported_tasks: string[] | null;
  };
};

export type EndpointEngineVersionRef = {
  version: string;
  values_schema?: Record<string, unknown>;
  supported_tasks?: string[];
  images?: Record<
    string,
    {
      image_name?: string;
      tag?: string;
    }
  >;
};

type EndpointClusterCacheCondition = {
  type: string;
  status: string;
  reason?: string;
  message?: string;
};

type EndpointClusterCacheDetails = {
  current?: {
    enabled?: boolean;
    version?: string;
    l1_size_gib?: number;
    target_nodes?: string[];
  };
  nodes?: Array<{
    name?: string;
    runtime?: string;
    cache?: string;
    capacity_bytes?: number;
  }>;
  [key: string]: unknown;
};

export type EndpointClusterCacheStatus = {
  provider?: string;
  phase?: string;
  error_message?: string | null;
  conditions?: EndpointClusterCacheCondition[];
  details?: EndpointClusterCacheDetails | null;
};

/** Minimal model catalog shape needed by endpoint form */
export type EndpointModelCatalogRef = {
  id: number;
  metadata: Metadata;
  spec: {
    model: ModelSpec;
    engine: EndpointEngineSpec;
    resources: ResourceSpec | null;
    replicas: ReplicaSpec | null;
    deployment_options: DeploymentOptions | null;
    variables: Record<string, unknown> | null;
    env?: Record<string, string> | null;
    // Recipe extension — present on Recipe MCs.
    base?: {
      engine_args?: Record<string, unknown> | null;
      env?: Record<string, string> | null;
    } | null;
    variants?: Record<
      string,
      {
        model?: ModelSpec | null;
        resources?: ResourceSpec | null;
        engine_args?: Record<string, unknown> | null;
        env?: Record<string, string> | null;
        description?: string;
        vram_minimum_gb?: number | null;
      }
    > | null;
    features?: RecipeFeature[] | null;
  };
};

/** Minimal model registry shape — the name, plus what the picker has to say
 * about whether the registry can be used. */
export type EndpointModelRegistryRef = {
  metadata: Metadata;
  /**
   * Whether the registry's models are already on local storage. Optional
   * because it is a computed field the request has to name — see
   * MODEL_REGISTRY_SELECT.
   */
  visibility?: ModelRegistryVisibility;
  /** Carries the phase the availability rules read; `*` in the select brings
   * it along already. */
  status?: { phase?: string } | null;
};
