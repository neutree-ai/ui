export type ApiKeySearchCandidate = {
  id: string;
  metadata?: {
    name?: string | null;
    display_name?: string | null;
  } | null;
  spec?: {
    description?: string | null;
  } | null;
};

/**
 * Local case-insensitive substring match for API key filter pickers across
 * display name, technical name, description and id.
 */
export function matchesApiKeyQuery(
  apiKey: ApiKeySearchCandidate,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;

  const fields = [
    apiKey.metadata?.display_name,
    apiKey.metadata?.name,
    apiKey.spec?.description,
    apiKey.id,
  ];
  return fields.some(
    (field) =>
      typeof field === "string" && field.toLowerCase().includes(needle),
  );
}

/** Label props extracted from an API key candidate for ApiKeyLabel. */
export function apiKeyFilterLabelProps(apiKey: ApiKeySearchCandidate) {
  return {
    name: apiKey.metadata?.name || apiKey.id,
    displayName: apiKey.metadata?.display_name ?? undefined,
    description: apiKey.spec?.description ?? undefined,
  };
}
