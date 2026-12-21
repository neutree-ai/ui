import { ShowButton } from "@/foundation/scene/ShowButton";
import { datasetLabels } from "../lib/dataset";
import type { Dataset } from "../types";

/**
 * The list's name cell. The technical name is added when it differs, because
 * the search box matches the technical name only.
 */
export function DatasetName({ metadata }: { metadata: Dataset["metadata"] }) {
  const { label, technical } = datasetLabels(metadata);
  return (
    <div>
      <ShowButton
        resource="datasets"
        recordItemId={metadata.name}
        meta={{ workspace: metadata.workspace }}
        variant="link"
        className="h-auto p-0"
      >
        {label}
      </ShowButton>
      {technical && (
        <div className="text-xs text-muted-foreground">{technical}</div>
      )}
    </div>
  );
}
