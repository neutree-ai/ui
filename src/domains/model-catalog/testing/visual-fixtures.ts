import type {
  ModelCatalog,
  ModelCatalogSpec,
} from "@/domains/model-catalog/types";
import {
  fixtureMetadata,
  VISUAL_WORKSPACE,
} from "@/foundation/testing/visual-fixtures";
import type { Metadata } from "@/foundation/types/basic-types";
import type { ModelSpec, ResourceSpec } from "@/foundation/types/serving-types";

const model = (
  name: string,
  overrides: Partial<ModelSpec> = {},
): ModelSpec => ({
  registry: "registry-a",
  name,
  file: "",
  version: "",
  task: "text-generation",
  ...overrides,
});

const resources = ({
  gpu = null,
  cpu = null,
  memory = null,
}: Partial<Pick<ResourceSpec, "gpu" | "cpu" | "memory">>): ResourceSpec => ({
  gpu,
  cpu,
  memory,
  accelerator: null,
});

// The phase enum is not exported; the server's word is what a fixture states.
const READY = {
  phase: "Ready",
  last_transition_time: "2026-03-01T08:05:00Z",
} as unknown as ModelCatalog["status"];

const EMPTY_SPEC: ModelCatalogSpec = {
  model: null,
  engine: { engine: "vllm", version: "0.31.0" },
  resources: null,
  replicas: { num: 1 },
  deployment_options: null,
  variables: null,
  env: null,
};

const catalog = (
  id: number,
  name: string,
  spec: Partial<ModelCatalogSpec>,
  metadata: Partial<Metadata> = {},
): ModelCatalog => ({
  id,
  api_version: "v1",
  kind: "ModelCatalog",
  metadata: fixtureMetadata(name, { workspace: VISUAL_WORKSPACE, ...metadata }),
  spec: { ...EMPTY_SPEC, ...spec },
  status: READY,
});

/** A plain catalog with a top-level model, its info, arguments and env. */
export const plainCatalog = catalog(1, "catalog-plain", {
  model: model("chat-model", {
    version: "v2",
    info: {
      parameter_count: "7000000000",
      quantization: "AWQ",
      context_length: "32768",
      architecture: "LlamaForCausalLM",
    },
  }),
  resources: resources({ gpu: 1, cpu: 4, memory: 16 }),
  variables: { engine_args: { max_model_len: 8192 } },
  env: { HF_HUB_OFFLINE: "1" },
});

/**
 * A recipe whose `default` variant is not listed first: the variants differ in
 * model, GPU/CPU/memory and minimum VRAM, the default overrides the base
 * arguments and env, and the hardware annotation has blanks to trim.
 */
export const recipeCatalog = catalog(
  2,
  "catalog-recipe",
  {
    base: {
      engine_args: { max_model_len: 16384, gpu_memory_utilization: 0.9 },
      env: { HF_HUB_OFFLINE: "1", VLLM_LOGGING_LEVEL: "INFO" },
    },
    variants: {
      fp8: {
        description: "One GPU, FP8 weights",
        model: model("chat-model-fp8", { info: { quantization: "FP8" } }),
        resources: resources({ gpu: 1, cpu: 8, memory: 32 }),
        vram_minimum_gb: 24,
      },
      default: {
        description: "Two GPUs, full precision",
        model: model("chat-model-bf16", {
          info: {
            parameter_count: "14000000000",
            context_length: "131072",
            architecture: "Qwen2ForCausalLM",
          },
        }),
        resources: resources({ gpu: 2, cpu: 16, memory: 64 }),
        vram_minimum_gb: 48,
        engine_args: { tensor_parallel_size: 2, max_model_len: 32768 },
        env: { VLLM_LOGGING_LEVEL: "DEBUG" },
      },
      cpu: {
        model: model("chat-model-gguf", { registry: "" }),
        resources: resources({ cpu: 32 }),
      },
    },
    features: [
      {
        name: "prefix-caching",
        display_name: "Prefix caching",
        group: "Performance",
        description: "Reuse the KV cache across requests sharing a prefix.",
        default: true,
        engine_args: { enable_prefix_caching: true },
      },
      {
        name: "tool-parser",
        display_name: "Tool calling",
        type: "select",
        default_option: "hermes",
        options: {
          hermes: { engine_args: { tool_call_parser: "hermes" } },
          llama3: { engine_args: { tool_call_parser: "llama3_json" } },
        },
      },
    ],
  },
  {
    annotations: {
      "recipe.vllm.ai/hardware-verified": "NVIDIA A100, NVIDIA L40S , ,",
    },
  },
);

/** A recipe without a `default` variant: the card shows the first variant's model. */
const variantsOnlyCatalog = catalog(3, "catalog-variants", {
  variants: {
    small: {
      model: model("embed-small", { task: "text-embedding" }),
      resources: resources({ gpu: 1 }),
    },
    large: {
      model: model("embed-large", { task: "text-embedding" }),
      resources: resources({ gpu: 2 }),
    },
  },
});

/** A recipe with one variant, which shows no variant count. */
const singleVariantCatalog = catalog(4, "catalog-single", {
  variants: {
    default: {
      model: model("embed-model", {
        task: "text-embedding",
        info: { parameter_count: "335000000" },
      }),
      resources: resources({ cpu: 4, memory: 8 }),
    },
  },
});

export const modelCatalogs: ModelCatalog[] = [
  plainCatalog,
  recipeCatalog,
  variantsOnlyCatalog,
  singleVariantCatalog,
];

/** The engine a catalog's edit page offers versions of. */
export const catalogEngines = [
  {
    id: 1,
    api_version: "v1",
    kind: "Engine",
    metadata: fixtureMetadata("vllm", { workspace: VISUAL_WORKSPACE }),
    spec: {
      versions: [
        { version: "0.31.0", supported_tasks: ["text-generation"] },
        { version: "0.32.0", supported_tasks: ["text-generation"] },
      ],
      supported_tasks: ["text-generation", "text-embedding"],
    },
    status: { phase: "Created" },
  },
];
