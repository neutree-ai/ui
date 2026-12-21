import { Badge } from "@/components/ui/badge";
import { useTranslation } from "@/foundation/lib/i18n";
import { ShowButton } from "@/foundation/scene/ShowButton";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { isBuiltinDataset } from "../lib/dataset";
import type { Dataset } from "../types";

/** Where the requests come from: built in, or a link to the endpoint. */
export function DatasetSource({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();
  if (isBuiltinDataset(dataset))
    return <Badge variant="outline">{t("datasets.source.builtin")}</Badge>;

  const endpoint = dataset.spec.access_log?.endpoint;
  if (!endpoint) return <EmptyValue />;
  return (
    <ShowButton
      resource="endpoints"
      recordItemId={endpoint}
      meta={{ workspace: dataset.metadata.workspace }}
      variant="link"
      className="h-auto p-0"
    >
      {endpoint}
    </ShowButton>
  );
}
