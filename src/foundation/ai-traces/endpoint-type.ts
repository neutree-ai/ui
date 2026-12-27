import type { TFunction } from "i18next";
import type { SearchFilterOption } from "@/foundation/type/SearchFilter";
import type { AITraceEndpointOption } from "./ai-traces";

/** The `endpoint_type` values the access log records. */
export const ENDPOINT_TYPES = ["endpoint", "external-endpoint"] as const;

const LABEL_KEYS: Record<string, string> = {
  endpoint: "ai_traces.endpointTypes.endpoint",
  "external-endpoint": "ai_traces.endpointTypes.externalEndpoint",
};

/** The name of the kind a type stands for; an unknown type as recorded. */
export const endpointTypeLabel = (
  type: string | null | undefined,
  t: TFunction,
): string => {
  const key = type ? LABEL_KEYS[type] : undefined;
  return key ? t(key) : (type ?? "");
};

/** Endpoint names are unique only within a type, so each option shows its type. */
export const endpointNameOptions = (
  endpoints: AITraceEndpointOption[] | undefined,
  t: TFunction,
): SearchFilterOption[] =>
  (endpoints ?? []).map(({ name, type }) => ({
    value: name,
    tag: endpointTypeLabel(type, t),
  }));
