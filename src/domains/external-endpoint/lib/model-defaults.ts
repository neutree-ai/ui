import type { Schema } from "@/foundation/scene/use-variables-input";
import type { ModelRoute, UpstreamProtocol, UpstreamSpec } from "../types";
import { deriveUpstreamType } from "./derive-upstream-type";
import { resolveUpstreamProtocols } from "./get-upstream-model-request";

type Defaults = ModelRoute["default_parameters"];

const reserved = new Set([
  "model",
  "stream",
  "messages",
  "input",
  "stream_options",
  "n",
  "conversation",
  "previous_response_id",
  "item_reference",
  "background",
  "store",
  "tools",
]);

export function parameterKeyError(key: string) {
  if (!key.trim()) return "external_endpoints.validation.parameterNameRequired";
  if (reserved.has(key.toLowerCase()))
    return "external_endpoints.validation.reservedParameter";
}

export function parameterValueError(value: unknown): string | undefined {
  if (
    typeof value === "number" &&
    (!Number.isFinite(value) ||
      (Number.isInteger(value) && !Number.isSafeInteger(value)))
  ) {
    return "external_endpoints.validation.unsafeParameterNumber";
  }
  if (
    value &&
    typeof value === "object" &&
    Object.values(value).some(parameterValueError)
  ) {
    return "external_endpoints.validation.unsafeParameterNumber";
  }
}

export const reasoningEffortOptions = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
].map((value) => ({ label: value, value }));

const chatParameters: Schema = {
  presence_penalty: { type: "float" },
  frequency_penalty: { type: "float" },
  seed: { type: "integer" },
  response_format: { type: "object" },
};

const anthropicParameters: Schema = {
  top_k: { type: "integer" },
  thinking: { type: "object" },
  output_config: { type: "object" },
};

const responsesParameters: Schema = {
  text: { type: "object" },
  reasoning: { type: "object" },
};

export function routeTargetProtocols(
  targets: ModelRoute["targets"],
  upstreams: UpstreamSpec[],
) {
  const protocols: UpstreamProtocol[][] = [];
  for (const { upstream } of targets) {
    if (!upstream) continue;
    const entry = upstreams.find((row) => row.name === upstream);
    if (!entry) continue;
    protocols.push(
      deriveUpstreamType(entry) === "endpoint_ref"
        ? ["openai.chat"]
        : resolveUpstreamProtocols(entry.upstream?.supported_protocols),
    );
  }
  return protocols;
}

// Suggestions never coerce a provider-specific value to fit a control.
export function parameterSchema(
  defaults: Defaults,
  protocols: UpstreamProtocol[][],
): Schema {
  const schema: Schema = {
    temperature: { type: "float" },
    top_p: { type: "float" },
    max_tokens: { type: "integer" },
    reasoning_effort: { type: "string" },
  };
  if (protocols.every((ids) => ids.includes("openai.chat")))
    Object.assign(schema, chatParameters);
  if (
    protocols.length > 0 &&
    protocols.every((ids) => ids.includes("anthropic.messages"))
  )
    Object.assign(schema, anthropicParameters);
  if (
    protocols.length > 0 &&
    protocols.every((ids) => ids.includes("openai.responses"))
  )
    Object.assign(schema, responsesParameters);
  for (const [key, { type }] of Object.entries(schema)) {
    const stored = defaults?.[key];
    if (stored === undefined) continue;
    const matches =
      type === "string"
        ? reasoningEffortOptions.some(({ value }) => value === stored)
        : type === "integer"
          ? Number.isInteger(stored)
          : type === "object"
            ? Boolean(
                stored && typeof stored === "object" && !Array.isArray(stored),
              )
            : typeof stored === "number";
    if (!matches) delete schema[key];
  }
  return schema;
}

export function incompatibleConfiguredParameters(
  defaults: Defaults,
  protocols: UpstreamProtocol[][],
) {
  const selected = protocols.flat();
  return Object.keys(defaults ?? {}).filter(
    (key) =>
      (selected.includes("anthropic.messages") &&
        Object.hasOwn(chatParameters, key)) ||
      (selected.includes("openai.responses") &&
        (key === "stop" || key === "stop_sequences")),
  );
}

export function parameterSummary(defaults: Defaults) {
  const entries = Object.entries(defaults ?? {});
  const pills = entries.slice(0, 2).map(([key, value]) => {
    const text = Array.isArray(value)
      ? "[…]"
      : value !== null && typeof value === "object"
        ? "{…}"
        : String(value);
    return `${key}: ${text}`;
  });
  return { pills, remaining: entries.length - pills.length };
}
