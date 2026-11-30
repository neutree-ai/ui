import { formatTick } from "./model-usage-display-date";

/** The fields of one usage record that the detail table shows. */
type DetailFact = {
  date: string;
  endpoint_type: string | null;
  endpoint_name: string | null;
  model_name: string | null;
  usage: number | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  requests?: number;
  who: { key: string };
};

/** Detail records newest day first, then larger usage first within a day. */
export function sortUsageDetails<T extends Pick<DetailFact, "date" | "usage">>(
  facts: readonly T[],
): T[] {
  return [...facts].sort(
    (a, b) => b.date.localeCompare(a.date) || (b.usage ?? 0) - (a.usage ?? 0),
  );
}

/**
 * One detail row: the day as M/D, whether the endpoint is external or
 * internal (null for an unknown type), endpoint and model (null when blank)
 * and the counts, a missing split counting as zero.
 */
export function usageDetailRow<T extends DetailFact>(fact: T, index: number) {
  const type = fact.endpoint_type;
  return {
    key: `${fact.date}-${fact.who.key}-${fact.endpoint_name}-${fact.model_name}-${index}`,
    day: formatTick(fact.date),
    who: fact.who as T["who"],
    endpointKind:
      type === "external-endpoint"
        ? ("external" as const)
        : type === "endpoint"
          ? ("internal" as const)
          : null,
    endpoint: fact.endpoint_name || null,
    model: fact.model_name || null,
    requests: fact.requests ?? 0,
    prompt: fact.prompt_tokens ?? 0,
    completion: fact.completion_tokens ?? 0,
    total: fact.usage ?? 0,
  };
}
