import { type ComponentProps, forwardRef } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { SearchFilter } from "@/foundation/type/SearchFilter";
import { ApiKeyLabel } from "./ApiKeyLabel";
import {
  type ApiKeySummary,
  apiKeyLabelProps,
  apiKeySearchTexts,
} from "./api-key-label";
import { type FoundApiKeys, offeredApiKeys } from "./named-api-keys";

type Props = Omit<
  ComponentProps<typeof SearchFilter>,
  | "ref"
  | "options"
  | "label"
  | "allLabel"
  | "searchPlaceholder"
  | "emptyLabel"
  | "notice"
> & {
  /** The keys the caller may see by name, in display order. */
  apiKeys: ApiKeySummary[];
  /** The keys found in the access log; undefined while unknown. */
  found: FoundApiKeys | undefined;
};

/** Picks one API key found in the access log, or all. Its search follows `apiKeySearchTexts`. */
export const ApiKeyFilter = forwardRef<HTMLButtonElement, Props>(
  ({ apiKeys, found, className, ...props }, ref) => {
    const { t } = useTranslation();
    return (
      <SearchFilter
        data-testid="api-key-filter"
        {...props}
        ref={ref}
        className={cn("w-[200px]", className)}
        label={t("ai_traces.filters.apiKey")}
        allLabel={t("ai_traces.filters.allApiKeys")}
        searchPlaceholder={t("ai_traces.filters.apiKeySearch")}
        emptyLabel={t("ai_traces.filters.apiKeyEmpty")}
        notice={
          found?.api_key_ids_truncated
            ? t("ai_traces.filters.optionsTruncated")
            : undefined
        }
        options={offeredApiKeys(apiKeys, found, props.value).map((apiKey) => ({
          value: apiKey.id,
          searchOnly: apiKey.searchOnly,
          searchTexts: apiKeySearchTexts(apiKey),
          content: <ApiKeyLabel {...apiKeyLabelProps(apiKey)} />,
          selectedContent: (
            <ApiKeyLabel {...apiKeyLabelProps(apiKey)} variant="inline" />
          ),
        }))}
      />
    );
  },
);
