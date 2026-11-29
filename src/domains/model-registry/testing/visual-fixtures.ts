import type { ModelRegistry } from "@/domains/model-registry/types";
import { PRIVATE_MODEL_REGISTRY_TYPE } from "@/foundation/lib/constant";
import type { ModelRegistryVisibility } from "@/foundation/model-reference/model-registry-visibility";
import {
  fixtureMetadata,
  VISUAL_WORKSPACE,
} from "@/foundation/testing/visual-fixtures";
import type {
  ModelReference,
  RegistryModel,
  RegistryModelVersion,
} from "@/foundation/types/model-types";

const registry = (
  id: number,
  name: string,
  {
    type = PRIVATE_MODEL_REGISTRY_TYPE,
    url = "nfs://storage.example.com/models",
    visibility = "private",
    status,
  }: {
    type?: string;
    url?: string;
    visibility?: ModelRegistryVisibility;
    status: ModelRegistry["status"];
  },
): ModelRegistry => ({
  id,
  api_version: "v1",
  kind: "ModelRegistry",
  metadata: fixtureMetadata(name, { workspace: VISUAL_WORKSPACE }),
  spec: { type, url },
  status,
  visibility,
});

/** A private registry the control plane has measured. */
export const measuredRegistry = registry(1, "registry-a", {
  status: {
    phase: "Connected",
    last_transition_time: "2026-03-01T08:05:00Z",
    last_checked_at: "2026-06-01T11:50:00Z",
    stats: {
      model_count: 3,
      storage_bytes: 15_783_034_880,
      stats_updated_at: "2026-06-01T11:00:00Z",
    },
  },
});

/** A private registry before its first measurement. */
const collectingRegistry = registry(2, "registry-b", {
  status: { phase: "Connected", last_checked_at: "2026-06-01T11:50:00Z" },
});

/** A public registry, whose contents are not counted. */
export const publicRegistry = registry(3, "registry-hub", {
  type: "hugging-face",
  url: "https://hub.example.com",
  visibility: "public",
  status: { phase: "Connected", last_checked_at: "2026-06-01T11:50:00Z" },
});

/** A private registry that does not answer: an error message and when it was last checked. */
export const unreachableRegistry = registry(4, "registry-c", {
  status: {
    phase: "Failed",
    error_message:
      "dial tcp: lookup storage.example.com on 10.0.0.2:53: no such host",
    last_transition_time: "2026-05-30T09:00:00Z",
    last_checked_at: "2026-06-01T11:55:00Z",
  },
});

/** Every registry, in the order the list shows them. */
export const modelRegistries: ModelRegistry[] = [
  measuredRegistry,
  collectingRegistry,
  publicRegistry,
  unreachableRegistry,
];

const version = (
  name: string,
  overrides: Partial<RegistryModelVersion> = {},
): RegistryModelVersion => ({
  name,
  creation_time: "2026-05-10T08:00:00Z",
  size: "7.2 GB",
  ...overrides,
});

/**
 * The listing of the measured registry: versions with and without an alias,
 * one without a size and one without a creation time.
 */
export const privateRegistryModels: RegistryModel[] = [
  {
    name: "chat-model",
    versions: [
      version("v2", { alias: "chat" }),
      version("v1", {
        alias: "chat-legacy ",
        size: "",
        creation_time: "2026-04-01T08:00:00Z",
      }),
    ],
  },
  {
    name: "embed-model",
    versions: [version("latest", { size: "1.3 GB", creation_time: "" })],
  },
];

/** The listing of the public registry, which carries no alias. */
export const publicRegistryModels: RegistryModel[] = [
  {
    name: "tiny-chat",
    versions: [
      version("main", { size: "", creation_time: "2026-02-01T00:00:00Z" }),
    ],
  },
];

/**
 * `chat-model:v2` as the detail read answers it: some fields filled in by
 * hand, the rest parsed from the checkpoint, MoE left unset.
 */
export const chatModelV2: RegistryModelVersion = {
  ...version("v2", { alias: "chat" }),
  info: {
    parameter_count: "7B",
    architecture: "LlamaForCausalLM",
    parameter_dtype: "bfloat16",
    context_length: "32768",
    max_position_embeddings: 32768,
    num_hidden_layers: 32,
    num_attention_heads: 32,
    num_key_value_heads: 8,
    head_dim: 128,
    quantization_bits: 4,
    field_sources: {
      parameter_count: "manual",
      quantization_bits: "manual",
      architecture: "auto",
      parameter_dtype: "auto",
      context_length: "auto",
      max_position_embeddings: "auto",
      num_hidden_layers: "auto",
      num_attention_heads: "auto",
      num_key_value_heads: "auto",
      head_dim: "auto",
    },
  },
};

/**
 * `chat-model:v1`, whose stored alias carries a trailing space: saving the
 * dialog unchanged sends the trimmed alias, which the server refuses below.
 */
export const chatModelV1: RegistryModelVersion = {
  ...privateRegistryModels[0].versions[1],
  info: {
    architecture: "LlamaForCausalLM",
    field_sources: { architecture: "auto" },
  },
};

/** `tiny-chat:main` of the public registry; its alias is never shown. */
export const tinyChatMain: RegistryModelVersion = {
  ...publicRegistryModels[0].versions[0],
  alias: "hidden-alias",
  info: { parameter_count: "1.1B", field_sources: { parameter_count: "auto" } },
};

/** What blocks deleting `chat-model:v2`: a serving and a non-serving endpoint, and a catalog variant. */
export const chatModelReferences: ModelReference[] = [
  {
    kind: "Endpoint",
    workspace: VISUAL_WORKSPACE,
    name: "endpoint-a",
    phase: "Running",
  },
  {
    kind: "Endpoint",
    workspace: VISUAL_WORKSPACE,
    name: "endpoint-b",
    phase: "Deploying",
  },
  {
    kind: "ModelCatalog",
    workspace: VISUAL_WORKSPACE,
    name: "catalog-a",
    variant: "default",
  },
];
