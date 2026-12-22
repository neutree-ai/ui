import { ApiKeyLabel } from "@/domains/api-key/components/ApiKeyLabel";
import {
  apiKeyLabelProps,
  apiKeySearchTexts,
} from "@/domains/api-key/lib/api-key-label";
import type { ApiKeySummary } from "@/domains/api-key/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { SearchFilter } from "@/foundation/type/SearchFilter";

/** The access log's API key filter: found by name or description, picked by id. */
export const ApiKeyFilter = ({
  value,
  onChange,
  apiKeys,
}: {
  /** Selected API key id; "" means all API keys. */
  value: string;
  onChange: (value: string) => void;
  /** API keys, in display order. */
  apiKeys: ApiKeySummary[];
}) => {
  const { t } = useTranslation();
  return (
    <SearchFilter
      className="w-[200px]"
      data-testid="api-key-filter"
      label={t("ai_traces.filters.apiKey")}
      allLabel={t("ai_traces.filters.allApiKeys")}
      searchPlaceholder={t("ai_traces.filters.apiKeySearch")}
      emptyLabel={t("ai_traces.filters.apiKeyEmpty")}
      options={apiKeys.map((apiKey) => ({
        value: apiKey.id,
        searchTexts: apiKeySearchTexts(apiKey),
        content: <ApiKeyLabel {...apiKeyLabelProps(apiKey)} />,
        selectedContent: (
          <ApiKeyLabel {...apiKeyLabelProps(apiKey)} variant="inline" />
        ),
      }))}
      value={value}
      onChange={onChange}
    />
  );
};
