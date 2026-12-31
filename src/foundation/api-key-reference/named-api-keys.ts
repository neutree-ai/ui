import type { AITraceFilterOptions } from "@/foundation/ai-traces/ai-traces";
import { type ApiKeySummary, apiKeyLabelParts } from "./api-key-label";

/** A row of the get_api_key_names RPC. */
export type ApiKeyName = {
  id: string;
  workspace: string;
  name: string;
  display_name?: string | null;
};

export type NamedApiKey = ApiKeySummary & { readable: boolean };

const labelText = ({ metadata }: ApiKeySummary) =>
  apiKeyLabelParts({
    name: metadata?.name,
    displayName: metadata?.display_name,
  }).primary;

/**
 * The keys the caller can open and those they only see by name, sorted by
 * label. A key in both keeps the full record, which has its description.
 */
export const mergeNamedApiKeys = (
  readable: ApiKeySummary[],
  names: ApiKeyName[] = [],
): NamedApiKey[] => {
  const readableIds = new Set(readable.map(({ id }) => id));
  return [
    ...readable.map((key) => ({ ...key, readable: true })),
    ...names
      .filter(({ id }) => !readableIds.has(id))
      .map(({ id, name, display_name }) => ({
        id,
        metadata: { name, display_name: display_name ?? undefined },
        readable: false,
      })),
  ].sort((a, b) => labelText(a).localeCompare(labelText(b)));
};

export type FoundApiKeys = Pick<
  AITraceFilterOptions,
  "api_key_ids" | "api_key_ids_truncated"
>;

/**
 * The keys to offer: those found in the access log, and the selected one.
 * While the found keys are not known to be complete, the others can still be
 * reached by search, as an endpoint or model can by typing its name.
 */
export const offeredApiKeys = <T extends ApiKeySummary>(
  keys: T[],
  found: FoundApiKeys | undefined,
  selected: string | undefined,
): (T & { searchOnly: boolean })[] => {
  const ids = new Set(found?.api_key_ids);
  const complete = found?.api_key_ids_truncated === false;
  return keys
    .map((key) => ({
      ...key,
      searchOnly: !ids.has(key.id) && key.id !== selected,
    }))
    .filter(({ searchOnly }) => !(searchOnly && complete));
};
