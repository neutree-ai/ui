import { ShowButton } from "@/foundation/scene/ShowButton";
import type { Benchmark } from "../types";

/** The endpoint that is measured. */
export function EndpointLink({ benchmark }: { benchmark: Benchmark }) {
  const { endpoint } = benchmark.spec;
  return (
    <ShowButton
      resource="endpoints"
      recordItemId={endpoint}
      meta={{ workspace: benchmark.metadata.workspace }}
      variant="link"
      className="h-auto p-0"
    >
      {endpoint}
    </ShowButton>
  );
}
