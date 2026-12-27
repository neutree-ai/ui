import { displayName } from "@/foundation/role/display-name";
import { ShowButton } from "@/foundation/scene/ShowButton";
import type { Dataset } from "../types";

/** The list's name cell: the name the user sees, linked to the detail. */
export function DatasetName({ metadata }: { metadata: Dataset["metadata"] }) {
  return (
    <ShowButton
      resource="datasets"
      recordItemId={metadata.name}
      meta={{ workspace: metadata.workspace }}
      variant="link"
      className="h-auto p-0"
    >
      {displayName(metadata)}
    </ShowButton>
  );
}
