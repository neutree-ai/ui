import type { Schema } from "@/foundation/scene/use-variables-input";
import type { ModelRoute } from "../types";

type Defaults = ModelRoute["default_parameters"];

const reserved = new Set([
  "model",
  "stream",
  "messages",
  "input",
  "stream_options",
  "conversation",
  "previous_response_id",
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

// Suggestions never coerce a provider-specific value to fit a control.
export function parameterSchema(defaults: Defaults): Schema {
  const schema: Schema = {
    temperature: { type: "float" },
    top_p: { type: "float" },
    max_tokens: { type: "integer" },
    presence_penalty: { type: "float" },
    frequency_penalty: { type: "float" },
    seed: { type: "integer" },
    reasoning_effort: { type: "string" },
  };
  for (const [key, { type }] of Object.entries(schema)) {
    const stored = defaults?.[key];
    if (stored === undefined) continue;
    const matches =
      type === "string"
        ? reasoningEffortOptions.some(({ value }) => value === stored)
        : type === "integer"
          ? Number.isInteger(stored)
          : typeof stored === "number";
    if (!matches) delete schema[key];
  }
  return schema;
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
