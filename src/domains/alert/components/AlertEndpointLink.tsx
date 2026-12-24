import { alertEndpoint } from "@/domains/alert/lib/alert-display";
import type { Alert } from "@/domains/alert/types";
import { ShowButton } from "@/foundation/scene/ShowButton";
import { EmptyValue } from "@/foundation/type/EmptyValue";

/** A link to the endpoint the alert is about, or the empty marker. */
export function AlertEndpointLink({ alert }: { alert: Alert }) {
  const endpoint = alertEndpoint(alert);
  if (!endpoint) return <EmptyValue />;
  return (
    <ShowButton
      resource="endpoints"
      recordItemId={endpoint.name}
      meta={{ workspace: endpoint.workspace }}
      variant="link"
      className="h-auto p-0"
    >
      {endpoint.name}
    </ShowButton>
  );
}
