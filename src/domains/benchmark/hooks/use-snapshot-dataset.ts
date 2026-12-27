import { useList } from "@refinedev/core";
import { hasSameContents, snapshotFilters } from "../lib/snapshot";
import type { Benchmark, BenchmarkDatasetRef } from "../types";

/**
 * Whether the dataset a benchmark used can still be opened: one of that name
 * exists with the same contents. Undefined until it is known.
 */
export const useSnapshotDataset = ({
  metadata,
  status,
}: Benchmark): boolean | undefined => {
  const snapshot = status?.dataset;
  const { data } = useList<BenchmarkDatasetRef>({
    resource: "datasets",
    meta: {
      workspaced: true,
      workspace: metadata.workspace,
      select: "metadata,status",
    },
    filters: snapshotFilters(snapshot),
    pagination: { mode: "off" },
    queryOptions: { enabled: !!snapshot },
    errorNotification: false,
  });
  return data?.data.some((dataset) => hasSameContents(dataset, snapshot));
};
