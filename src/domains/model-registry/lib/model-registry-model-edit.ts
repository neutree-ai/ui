import type { PatchRegistryModelBody } from "@/foundation/model-reference/registry-models";
import { modelFieldSource } from "@/foundation/types/model-types";
import type { ModelInfo } from "@/foundation/types/serving-types";

/**
 * The model edit dialog's form: a model's alias and the info fields a user
 * fills in by hand.
 *
 * Only hand-filled values are loaded. A value the server parsed out of the
 * checkpoint stays out of the form: echoing it back would have the server
 * record it as hand-filled. Parsed values are shown as placeholders instead.
 */

type TextFieldKey =
  | "parameter_count"
  | "architecture"
  | "parameter_dtype"
  | "quantization"
  | "context_length";

type NumberFieldKey =
  | "quantization_bits"
  | "max_position_embeddings"
  | "num_hidden_layers"
  | "num_attention_heads"
  | "num_key_value_heads"
  | "head_dim"
  | "num_experts"
  | "num_experts_per_token";

export const MODEL_INFO_TEXT_FIELDS: { key: TextFieldKey; labelKey: string }[] =
  [
    { key: "parameter_count", labelKey: "parameterCount" },
    { key: "architecture", labelKey: "architecture" },
    { key: "parameter_dtype", labelKey: "parameterDtype" },
    { key: "quantization", labelKey: "quantization" },
    { key: "context_length", labelKey: "contextLength" },
  ];

export const MODEL_INFO_NUMBER_FIELDS: {
  key: NumberFieldKey;
  labelKey: string;
}[] = [
  { key: "quantization_bits", labelKey: "quantizationBits" },
  { key: "max_position_embeddings", labelKey: "maxPositionEmbeddings" },
  { key: "num_hidden_layers", labelKey: "numHiddenLayers" },
  { key: "num_attention_heads", labelKey: "numAttentionHeads" },
  { key: "num_key_value_heads", labelKey: "numKeyValueHeads" },
  { key: "head_dim", labelKey: "headDim" },
  { key: "num_experts", labelKey: "numExperts" },
  { key: "num_experts_per_token", labelKey: "numExpertsPerToken" },
];

/** The MoE select's value for "not filled in by hand". */
export const MOE_UNSET = "unset";

type ModelEditState = {
  alias: string;
  fields: Record<string, string>;
  isMoe: string;
};

/** Loads the info fields from the values the server attributes to a person. */
function manualInfoState(info: ModelInfo | null | undefined) {
  const fields: Record<string, string> = {};

  for (const { key } of [
    ...MODEL_INFO_TEXT_FIELDS,
    ...MODEL_INFO_NUMBER_FIELDS,
  ]) {
    const value = info?.[key];
    fields[key] =
      modelFieldSource(info, key) === "manual" && value != null
        ? String(value)
        : "";
  }

  const isMoe =
    modelFieldSource(info, "is_moe") === "manual" && info?.is_moe != null
      ? String(info.is_moe)
      : MOE_UNSET;

  return { fields, isMoe };
}

/** The form's starting state: the current alias and the hand-filled fields. */
export function modelEditInitialState(
  info: ModelInfo | null | undefined,
  alias: string | undefined,
): ModelEditState {
  return { alias: alias ?? "", ...manualInfoState(info) };
}

/**
 * A field's current value, whoever established it, shown as a placeholder so
 * the user sees what they would override.
 */
export function modelInfoPlaceholder(
  info: ModelInfo | null | undefined,
  key: TextFieldKey | NumberFieldKey,
): string {
  const value = info?.[key];

  return value == null || value === "" ? "" : String(value);
}

/** The hand-filled info: trimmed non-blank text, numeric numbers, MoE when set. */
function buildInfo(state: Pick<ModelEditState, "fields" | "isMoe">) {
  const info: ModelInfo = {};

  for (const { key } of MODEL_INFO_TEXT_FIELDS) {
    const value = state.fields[key]?.trim();
    if (value) {
      info[key] = value;
    }
  }

  for (const { key } of MODEL_INFO_NUMBER_FIELDS) {
    const value = state.fields[key]?.trim();
    if (value && !Number.isNaN(Number(value))) {
      info[key] = Number(value);
    }
  }

  if (state.isMoe !== MOE_UNSET) {
    info.is_moe = state.isMoe === "true";
  }

  return info;
}

/**
 * The PATCH body: the trimmed alias when it differs from the current one, and
 * the whole hand-filled info when it differs from the loaded one. Empty when
 * nothing changed.
 */
export function modelEditPatch(
  state: ModelEditState,
  info: ModelInfo | null | undefined,
  alias: string | undefined,
): PatchRegistryModelBody {
  const body: PatchRegistryModelBody = {};
  const nextInfo = buildInfo(state);

  if (state.alias.trim() !== (alias ?? "")) {
    body.alias = state.alias.trim();
  }

  if (
    JSON.stringify(nextInfo) !==
    JSON.stringify(buildInfo(manualInfoState(info)))
  ) {
    body.info = nextInfo;
  }

  return body;
}
