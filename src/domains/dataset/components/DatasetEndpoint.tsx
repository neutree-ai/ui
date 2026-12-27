import { ShowButton } from "@/foundation/scene/ShowButton";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { endpointResource } from "../lib/dataset";
import type { Dataset } from "../types";

/** The chosen endpoint, linked when its type says which kind it is. */
export function DatasetEndpoint({ dataset }: { dataset: Dataset }) {
  const source = dataset.spec.access_log;
  const endpoint = source?.endpoint;
  if (!endpoint) return <EmptyValue />;
  const resource = endpointResource(source.endpoint_type);
  if (!resource) return endpoint;
  return (
    <ShowButton
      resource={resource}
      recordItemId={endpoint}
      meta={{ workspace: dataset.metadata.workspace }}
      variant="link"
      className="h-auto p-0"
    >
      {endpoint}
    </ShowButton>
  );
}
