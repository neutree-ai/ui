import { Badge } from "@/components/ui/badge";
import { ApiKeyLink } from "@/foundation/api-key-reference/ApiKeyLink";
import { useTranslation } from "@/foundation/lib/i18n";
import { sourceKind } from "../lib/dataset";
import type { Dataset } from "../types";
import { DatasetEndpoint } from "./DatasetEndpoint";

/**
 * Where the requests come from in one line: built in, the endpoint, the API
 * key, or the access log when neither is chosen.
 */
export function DatasetSource({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();
  switch (sourceKind(dataset)) {
    case "builtin":
      return <Badge variant="outline">{t("datasets.source.builtin")}</Badge>;
    case "endpoint":
      return <DatasetEndpoint dataset={dataset} />;
    case "apiKey":
      return (
        <ApiKeyLink
          id={dataset.spec.access_log?.api_key_id}
          workspace={dataset.metadata.workspace}
          variant="inline"
          idWhenMissing={false}
        />
      );
    default:
      return t("datasets.source.accessLog");
  }
}
