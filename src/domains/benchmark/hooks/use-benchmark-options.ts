import { useList } from "@refinedev/core";
import { isValidWorkspace } from "@/foundation/hooks/use-workspace";
import type { BenchmarkDatasetRef, BenchmarkEndpointRef } from "../types";

/** What can be benchmarked in a workspace, and with which datasets. */
export const useBenchmarkOptions = (workspace: string) => {
  const inPhase = (phase: string) => ({
    filters: [
      { field: "status->>phase", operator: "eq" as const, value: phase },
    ],
    sorters: [{ field: "metadata->>name", order: "asc" as const }],
    pagination: { mode: "off" as const },
    queryOptions: { enabled: isValidWorkspace(workspace) },
  });
  const endpoints = useList<BenchmarkEndpointRef>({
    resource: "endpoints",
    meta: { workspaced: true, workspace, select: "metadata,spec" },
    ...inPhase("Running"),
  });
  const datasets = useList<BenchmarkDatasetRef>({
    resource: "datasets",
    meta: { workspaced: true, workspace, select: "metadata,status" },
    ...inPhase("Ready"),
  });
  return { endpoints: endpoints.data?.data, datasets: datasets.data?.data };
};
