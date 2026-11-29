import type {
  Engine,
  EngineStatus,
  EngineVersion,
} from "@/domains/engine/types";
import {
  fixtureMetadata,
  VISUAL_WORKSPACE,
} from "@/foundation/testing/visual-fixtures";

// The phase enum is not exported; fixtures name phases by the server's word.
const phase = (value: string) => value as NonNullable<EngineStatus["phase"]>;

/**
 * A version as the API returns it: the UI type omits the per-accelerator
 * images and version tasks, and types `values_schema` narrower than the JSON
 * schema packages ship (see the contract).
 */
type ApiVersion = Omit<EngineVersion, "values_schema"> & {
  values_schema: Record<string, unknown> | null;
  images?: Record<string, { image_name: string; tag: string }>;
  supported_tasks?: string[];
};

function makeEngine(
  id: number,
  name: string,
  versions: ApiVersion[],
  options: {
    tasks?: string[] | null;
    status?: Engine["status"];
  } = {},
): Engine {
  return {
    id,
    api_version: "v1",
    kind: "Engine",
    metadata: fixtureMetadata(name, { workspace: VISUAL_WORKSPACE }),
    spec: {
      versions: versions as EngineVersion[],
      supported_tasks:
        options.tasks === undefined ? ["text-generation"] : options.tasks,
    },
    status:
      options.status === undefined
        ? { phase: phase("Created"), last_transition_time: null }
        : options.status,
  };
}

const images = (tag: string) => ({
  nvidia_gpu: { image_name: "neutree/engine-vllm", tag },
  amd_gpu: { image_name: "neutree/engine-vllm-rocm", tag },
  cpu: { image_name: "neutree/engine-vllm-cpu", tag },
});

/** A schema with every type the table renders: scalars, enums, unions, arrays and a nested object. */
const richSchema = {
  type: "object",
  required: ["model", "tensor_parallel_size"],
  additionalProperties: true,
  properties: {
    model: {
      type: "string",
      title: "Model",
      description: "Name or path of the model to serve.",
    },
    tensor_parallel_size: {
      type: "integer",
      default: 1,
      description: "Number of GPUs to shard the model across.",
    },
    gpu_memory_utilization: {
      type: "number",
      default: 0.9,
      description: "Fraction of GPU memory the engine may use.",
    },
    enforce_eager: {
      type: "boolean",
      default: false,
      description: "Disable CUDA graphs and always run eagerly.",
    },
    dtype: {
      type: "string",
      default: "auto",
      enum: ["auto", "half", "bfloat16", "float32"],
      description: "Data type for weights and activations.",
    },
    max_model_len: {
      type: ["integer", "null"],
      default: null,
      description:
        'Model context length. Example: {"max_model_len": 32768, "note": "[tokens]"}',
    },
    allowed_origins: {
      type: "array",
      items: { type: "string" },
      default: ["*"],
      description: "Origins allowed by CORS.",
    },
    rope_scaling: {
      type: "object",
      description: "RoPE scaling configuration.",
      required: ["factor"],
      properties: {
        type: { type: "string", enum: ["linear", "dynamic", "yarn"] },
        factor: { type: "number", default: 1 },
      },
    },
    lora_modules: {
      type: "array",
      description: "LoRA adapters to load at start-up.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          path: { type: "string" },
        },
      },
    },
  },
};

const smallSchema = {
  type: "object",
  properties: {
    model: { type: "string", description: "Model to serve." },
    port: { type: "integer", default: 8000 },
  },
};

/** Three releases returned oldest first, one with capabilities declared. */
export const vllmEngine = makeEngine(
  1,
  "vllm",
  [
    {
      version: "v0.8.5",
      values_schema: smallSchema,
      images: images("v0.8.5"),
      supported_tasks: ["text-generation"],
    },
    {
      version: "v0.11.0-rc1",
      values_schema: smallSchema,
      images: images("v0.11.0-rc1"),
    },
    {
      version: "v0.24.0",
      values_schema: richSchema,
      images: images("v0.24.0"),
      supported_tasks: ["text-generation", "text-embedding"],
      capabilities: {
        metrics_export: { enabled: true, port: 8000, path: "/metrics" },
        playground: { enabled: true, modes: ["chat", "embedding"] },
      },
    },
  ],
  { tasks: ["text-generation", "text-embedding"] },
);

/** A failed engine whose only version is a long debug tag, so its chip truncates. */
export const failedEngine = makeEngine(
  2,
  "sglang",
  [
    {
      version: "v0.4.3.post2-debug-20260501-backport-cuda12.8-fix-long-tag",
      values_schema: smallSchema,
      capabilities: { playground: { enabled: false } },
    },
  ],
  {
    status: {
      phase: phase("Failed"),
      error_message: "failed to pull image neutree/engine-sglang",
      last_transition_time: "2026-05-30T10:00:00Z",
    },
  },
);

/** A pending engine with no versions, tasks or schema yet. */
export const pendingEngine = makeEngine(3, "llama-cpp", [], {
  tasks: null,
  status: { phase: phase("Pending"), last_transition_time: null },
});

/** A deleted engine with a free-form tag next to real releases and no schema on one version. */
export const deletedEngine = makeEngine(
  4,
  "mineru",
  [
    { version: "qwen38", values_schema: null },
    {
      version: "v2.0.0",
      values_schema: smallSchema,
      capabilities: { playground: { enabled: true, modes: ["chat"] } },
    },
    { version: "v1.5.0", values_schema: {} },
  ],
  {
    tasks: ["document-extraction"],
    status: {
      phase: phase("Deleted"),
      last_transition_time: "2026-05-31T08:00:00Z",
    },
  },
);

/** A steady engine with no status reported and two versions. */
const embeddingEngine = makeEngine(
  5,
  "infinity",
  [
    {
      version: "0.0.70",
      values_schema: smallSchema,
      capabilities: { playground: { enabled: true, modes: ["rerank"] } },
    },
    { version: "0.0.76", values_schema: smallSchema },
  ],
  { tasks: ["text-embedding", "text-rerank"], status: null },
);

/** Every engine the list page shows, in API order. */
export const engines: Engine[] = [
  vllmEngine,
  embeddingEngine,
  deletedEngine,
  pendingEngine,
  failedEngine,
];
