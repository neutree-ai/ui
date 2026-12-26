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

type Props = Omit<
  ComponentProps<typeof SearchFilter>,
  "ref" | "options" | "label" | "allLabel" | "searchPlaceholder" | "emptyLabel"
> & {
  /** API keys, in display order. */
  apiKeys: ApiKeySummary[];
};

/** Picks one API key of a workspace, or all. Its search follows `apiKeySearchTexts`. */
export const ApiKeyFilter = forwardRef<HTMLButtonElement, Props>(
  ({ apiKeys, className, ...props }, ref) => {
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
        options={apiKeys.map((apiKey) => ({
          value: apiKey.id,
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
