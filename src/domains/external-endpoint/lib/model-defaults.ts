import type {
  Schema,
  SchemaProperty,
} from "@/foundation/scene/use-variables-input";
import type { ModelRoute, UpstreamProtocol } from "../types";
import { targetProvider } from "./model-route-view";
import { resolveUpstreamProtocols } from "./upstream-protocols";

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

/** Suggested for every target; the gateway converts these between protocols. */
const commonParameters: Schema = {
  temperature: { type: "float" },
  top_p: { type: "float" },
  max_tokens: { type: "integer" },
  reasoning_effort: { type: "string" },
};

/** Suggested only when every target speaks the protocol. */
const protocolParameters: Record<UpstreamProtocol, Schema> = {
  "openai.chat": {
    presence_penalty: { type: "float" },
    frequency_penalty: { type: "float" },
    seed: { type: "integer" },
    response_format: { type: "object" },
  },
  "openai.responses": {
    text: { type: "object" },
    reasoning: { type: "object" },
  },
  "anthropic.messages": {
    top_k: { type: "integer" },
    thinking: { type: "object" },
    output_config: { type: "object" },
  },
};

/** Configured parameters that draw a warning when a target speaks the protocol. */
const unsupportedParameters: Record<UpstreamProtocol, string[]> = {
  "openai.chat": [],
  "openai.responses": ["stop", "stop_sequences"],
  "anthropic.messages": Object.keys(protocolParameters["openai.chat"]),
};

/** The protocols of each target whose upstream is chosen. */
export const routeTargetProtocols = (
  providers: { value: string; protocols?: UpstreamProtocol[] }[],
  targets: ModelRoute["targets"],
) =>
  targets.flatMap((target) => {
    const protocols = targetProvider(providers, target)?.protocols;
    return protocols ? [protocols] : [];
  });

/** Whether a suggested parameter's own input can show the stored value unchanged. */
function fitsInput(key: string, type: SchemaProperty["type"], stored: unknown) {
  if (key === "reasoning_effort")
    return reasoningEffortOptions.some(({ value }) => value === stored);
  switch (type) {
    case "integer":
      return Number.isInteger(stored);
    case "float":
      return typeof stored === "number";
    default:
      return !!stored && typeof stored === "object" && !Array.isArray(stored);
  }
}

/**
 * The parameters to suggest: the common ones and those of the protocols every
 * target speaks (OpenAI Chat while no target is chosen). A parameter whose
 * stored value does not fit its input is left out, so it is edited as JSON.
 */
export function parameterSchema(
  defaults: Defaults,
  targetProtocols: UpstreamProtocol[][],
): Schema {
  const spoken = targetProtocols.length
    ? targetProtocols
    : [resolveUpstreamProtocols()];
  const schema = { ...commonParameters };
  for (const [id, parameters] of Object.entries(protocolParameters)) {
    if (spoken.every((ids) => ids.includes(id as UpstreamProtocol)))
      Object.assign(schema, parameters);
  }
  return Object.fromEntries(
    Object.entries(schema).filter(([key, { type }]) => {
      const stored = defaults?.[key];
      return stored === undefined || fitsInput(key, type, stored);
    }),
  );
}

export function incompatibleConfiguredParameters(
  defaults: Defaults,
  targetProtocols: UpstreamProtocol[][],
) {
  const unsupported = new Set(
    targetProtocols.flat().flatMap((id) => unsupportedParameters[id] ?? []),
  );
  return Object.keys(defaults ?? {}).filter((key) => unsupported.has(key));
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
