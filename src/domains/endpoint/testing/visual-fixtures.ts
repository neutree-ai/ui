import type { Endpoint } from "@/domains/endpoint/types";
import type { AcceleratorSample } from "@/foundation/accelerator/accelerator-observations";
import {
  fixtureMetadata,
  unixSeconds,
  VISUAL_NOW,
  VISUAL_WORKSPACE,
} from "@/foundation/testing/visual-fixtures";
import type { DeviceAllocation } from "@/foundation/types/resource-types";
import { makeEndpoint } from "./builders";

const running = (endpoint: Endpoint, name: string): Endpoint => ({
  ...endpoint,
  metadata: fixtureMetadata(name, { workspace: VISUAL_WORKSPACE }),
  status: {
    phase: "Running",
    last_transition_time: "2026-05-30T10:00:00Z",
    service_url: null,
    error_message: null,
  } as unknown as Endpoint["status"],
});

/** A running vLLM 0.31.0 endpoint on cluster-a. */
export const chatEndpoint = running(makeEndpoint(), "endpoint-a");

/** A running endpoint whose engine names no version. */
export const unversionedEngineEndpoint = running(
  makeEndpoint({ spec: { engine: { engine: "vllm", version: "" } } }),
  "endpoint-b",
);

/** A paused endpoint that resumes to two replicas. */
export const pausedEndpoint: Endpoint = {
  ...running(
    makeEndpoint({ spec: { replicas: { num: 0 } } }),
    "endpoint-paused",
  ),
  metadata: fixtureMetadata("endpoint-paused", {
    workspace: VISUAL_WORKSPACE,
    labels: { "neutree.ai/last_replicas": "2" },
  }),
  status: {
    phase: "Paused",
    last_transition_time: "2026-05-30T10:00:00Z",
    service_url: null,
    error_message: null,
  } as unknown as Endpoint["status"],
};

/** What the edit wizard reads besides the endpoint: its cluster, engine and registry. */
export const endpointFormTables = {
  engines: [
    {
      id: 1,
      api_version: "v1",
      kind: "Engine",
      metadata: fixtureMetadata("vllm", { workspace: VISUAL_WORKSPACE }),
      spec: {
        versions: [{ version: "0.31.0", supported_tasks: ["text-generation"] }],
        supported_tasks: ["text-generation"],
      },
      status: { phase: "Created" },
    },
  ],
  model_registries: [
    {
      id: 1,
      api_version: "v1",
      kind: "ModelRegistry",
      metadata: fixtureMetadata("hf", { workspace: VISUAL_WORKSPACE }),
      spec: { type: "hugging-face", url: "https://huggingface.co" },
      status: { phase: "Connected" },
    },
  ],
  model_catalogs: [],
};

/** Registry model lookups the edit wizard makes for `hf/qwen`. */
export const endpointFormCustom = {
  "workspaces/default/model_registries/hf/models": [],
  "workspaces/default/model_registries/hf/models/qwen": {
    name: "qwen",
    versions: [],
  },
};

const OBSERVED_AT = unixSeconds(VISUAL_NOW) - 30;
const GPU_PRODUCT = "NVIDIA-H100-80GB-HBM3";
const GPU_MIB = 80 * 1024;

const gpuDevice = (
  index: number,
  memoryGiB: number,
  freeGiB: number,
): DeviceAllocation => ({
  uuid: `GPU-${index}`,
  order: index,
  product: GPU_PRODUCT,
  memory_mib: memoryGiB * 1024,
  core_units: 0,
  node_id: "node-a",
  allocatable: { memory_mib: GPU_MIB, core_units: 100 },
  available: { memory_mib: freeGiB * 1024, core_units: 100 },
});

const gpuEndpoint = (
  name: string,
  replicas: Array<{ id: number; devices: DeviceAllocation[] }>,
): Endpoint => {
  const endpoint = running(
    makeEndpoint({
      spec: {
        cluster: "cluster-g",
        resources: { cpu: 4, memory: 8, gpu: 1, accelerator: null },
        replicas: { num: replicas.length },
      },
    }),
    name,
  );
  return {
    ...endpoint,
    status: {
      ...endpoint.status,
      resources: {
        replicas: replicas.map(({ id, devices }) => ({
          instance_id: name,
          replica_id: `${name}-${id}`,
          node_id: "node-a",
          devices,
        })),
      },
    } as Endpoint["status"],
  };
};

/** One replica on one GPU (GPU-0). */
const gpuSingleEndpoint = gpuEndpoint("gpu-single", [
  { id: 0, devices: [gpuDevice(0, 40, 40)] },
]);
/** Four replicas sharing one GPU (GPU-1). */
const gpuSharedEndpoint = gpuEndpoint(
  "gpu-shared",
  [0, 1, 2, 3].map((id) => ({ id, devices: [gpuDevice(1, 16, 16)] })),
);
/** One replica across two GPUs (GPU-2, GPU-3). */
const gpuMultiEndpoint = gpuEndpoint("gpu-multi", [
  { id: 0, devices: [gpuDevice(2, 40, 40), gpuDevice(3, 40, 40)] },
]);
/** One replica across two GPUs, GPU-5 without a replica reading. */
const gpuMissingEndpoint = gpuEndpoint("gpu-missing", [
  { id: 0, devices: [gpuDevice(4, 40, 40), gpuDevice(5, 40, 40)] },
]);

export const gpuEndpoints = [
  gpuSingleEndpoint,
  gpuSharedEndpoint,
  gpuMultiEndpoint,
  gpuMissingEndpoint,
];

const replicaUtilization = (
  endpoint: string,
  replica: number,
  gpu: number,
  value: number,
): AcceleratorSample => ({
  metric: "neutree_endpoint_replica_accelerator_utilization_ratio",
  value,
  observed_at: OBSERVED_AT,
  labels: {
    node: "node-a",
    accelerator_uuid: `GPU-${gpu}`,
    endpoint,
    workspace: VISUAL_WORKSPACE,
    instance_id: endpoint,
    replica: `${endpoint}-${replica}`,
  },
});

/** Replica utilization: 75% alone; 20/45/75/30% shared; 50% and 75% across two GPUs; GPU-5 unsampled. */
export const gpuReplicaSamples: AcceleratorSample[] = [
  replicaUtilization("gpu-single", 0, 0, 0.75),
  ...[0.2, 0.45, 0.75, 0.3].map((value, replica) =>
    replicaUtilization("gpu-shared", replica, 1, value),
  ),
  replicaUtilization("gpu-multi", 0, 2, 0.5),
  replicaUtilization("gpu-multi", 0, 3, 0.75),
  replicaUtilization("gpu-missing", 0, 4, 0.6),
];

/** Device utilization of GPU-0..5, each above its busiest replica. */
export const gpuDeviceSamples: AcceleratorSample[] = [
  0.86, 0.92, 0.55, 0.8, 0.65, 0.4,
].map((value, gpu) => ({
  metric: "neutree_accelerator_utilization_ratio",
  value,
  observed_at: OBSERVED_AT,
  labels: { node: "node-a", accelerator_uuid: `GPU-${gpu}` },
}));
