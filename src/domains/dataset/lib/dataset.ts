import type { CrudSort } from "@refinedev/core";
import type { Dataset, LengthHistogram, LengthStats } from "../types";
import { failureTextKey } from "./failure";

export const isBuiltinDataset = (dataset: Pick<Dataset, "spec">): boolean =>
  dataset.spec.source_type === "builtin";

/** Still being built, or not yet seen by the controller (no phase). */
export const isUnfinished = (dataset: Pick<Dataset, "status">): boolean => {
  const phase = dataset.status?.phase;
  return !phase || phase === "Pending" || phase === "Building";
};

/** The status to show: a dataset without a phase waits for the controller. */
export const shownStatus = ({ status }: Pick<Dataset, "status">) =>
  status?.phase ? status : ({ ...status, phase: "Pending" } as const);

/** What an unfinished dataset is doing: a cancel takes a moment to apply. */
export const buildState = ({ spec }: Pick<Dataset, "spec">) =>
  spec.cancel ? "cancelling" : "building";

export const canCancelDataset = (dataset: Dataset): boolean =>
  !isBuiltinDataset(dataset) && isUnfinished(dataset) && !dataset.spec.cancel;

/** `spec` is replaced whole on PATCH, so a cancel sends all of it back. */
export const cancelPayload = (dataset: Dataset) => ({
  spec: { ...dataset.spec, cancel: true },
});

/** The resource an access-log endpoint type names; null when unknown. */
export const endpointResource = (type: string | null | undefined) =>
  type === "endpoint"
    ? "endpoints"
    : type === "external-endpoint"
      ? "external_endpoints"
      : null;

/** What the source column names: the endpoint first, then the API key. */
export const sourceKind = (
  dataset: Pick<Dataset, "spec">,
): "builtin" | "endpoint" | "apiKey" | "accessLog" => {
  if (isBuiltinDataset(dataset)) return "builtin";
  const source = dataset.spec.access_log;
  if (source?.endpoint) return "endpoint";
  return source?.api_key_id ? "apiKey" : "accessLog";
};

/** The list searches what it shows: the display name, or the name. */
export const DATASET_SEARCH_FIELDS = [
  "metadata->>name",
  "metadata->>display_name",
] as const;

/**
 * The list's order: built-in datasets first, then the newest. `id` keeps pages
 * apart when rows were created together. It must also stay last: the table
 * keeps the other sorters when the last one is a column the user sorts by.
 */
export const datasetSorters: CrudSort[] = [
  { field: "spec->>source_type", order: "desc" },
  { field: "metadata->creation_timestamp", order: "desc" },
  { field: "id", order: "desc" },
];

/** The one length every request has; null when lengths differ. */
export const uniformLength = (
  stats: LengthStats | null | undefined,
): number | null => (stats && stats.mean === stats.max ? stats.max : null);

/** Lengths from `from` to `to`, both included. */
export type HistogramBar = { from: number; to: number; count: number };

/** Histogram bars; none when the edges and counts do not match. */
export const histogramBars = (
  histogram: LengthHistogram | null | undefined,
): HistogramBar[] => {
  const { edges = [], counts = [] } = histogram ?? {};
  if (edges.length !== counts.length + 1) return [];
  return counts.map((count, index) => ({
    from: edges[index],
    to: edges[index + 1] - 1,
    count,
  }));
};

export const isReadyDataset = (dataset: Pick<Dataset, "status">): boolean =>
  dataset.status?.phase === "Ready";

/** Why a dataset ended without contents; null when nobody failed. */
export const failureOf = ({ status }: Pick<Dataset, "status">) =>
  status?.phase === "Failed"
    ? { textKey: failureTextKey(status.reason), detail: status.error_message }
    : null;
