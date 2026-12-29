import { Badge } from "@/components/ui/badge";
import { ApiKeyLink } from "@/foundation/api-key-reference/ApiKeyLink";
import { useTranslation } from "@/foundation/lib/i18n";
import { isBuiltinDataset, sourceFilters } from "../lib/dataset";
import type { Dataset } from "../types";
import { DatasetEndpoint } from "./DatasetEndpoint";

/**
 * Where the requests come from: built in, or the access log and each chosen
 * filter, the kind before the name.
 */
export function DatasetSource({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();
  if (isBuiltinDataset(dataset))
    return <Badge variant="outline">{t("datasets.source.builtin")}</Badge>;

  // The spaces between flex items take no room; they keep copied text apart.
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1">
      <span className="whitespace-nowrap">
        {t("datasets.source.accessLog")}
      </span>
      {sourceFilters(dataset, t).map(({ kind, label, value }) => (
        <span
          key={kind}
          className="inline-flex min-w-0 max-w-full items-center gap-1"
        >
          {" "}
          <span className="shrink-0 whitespace-nowrap">· {label}</span>{" "}
          {value && (
            <span className="min-w-0">
              {kind === "apiKey" ? (
                <ApiKeyLink
                  id={value}
                  workspace={dataset.metadata.workspace}
                  variant="inline"
                  idWhenMissing={false}
                />
              ) : kind === "endpoint" ? (
                <DatasetEndpoint dataset={dataset} />
              ) : (
                <span className="block truncate" title={value}>
                  {value}
                </span>
              )}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
