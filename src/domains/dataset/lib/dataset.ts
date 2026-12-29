import type { CrudSort } from "@refinedev/core";
import type { TFunction } from "i18next";
import {
  ENDPOINT_TYPES,
  endpointTypeLabel,
} from "@/foundation/ai-traces/endpoint-type";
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

/** The resource an access-log endpoint type names; null when unknown. */
export const endpointResource = (type: string | null | undefined) =>
  type === "endpoint"
    ? "endpoints"
    : type === "external-endpoint"
      ? "external_endpoints"
      : null;

type SourceFilter = {
  kind: "apiKey" | "endpoint" | "model";
  label: string;
  /** Null for an endpoint type chosen without an endpoint. */
  value: string | null;
};

/**
 * The filters the source names, in the form's order; none means the whole
 * access log. A name without a type is an endpoint, as the API reads it.
 */
export const sourceFilters = (
  { spec: { access_log } }: Pick<Dataset, "spec">,
  t: TFunction,
): SourceFilter[] => {
  const { api_key_id, endpoint, endpoint_type, model } = access_log ?? {};
  const filters: SourceFilter[] = [];
  if (api_key_id)
    filters.push({
      kind: "apiKey",
      label: t("ai_traces.filters.apiKey"),
      value: api_key_id,
    });
  if (endpoint || endpoint_type)
    filters.push({
      kind: "endpoint",
      label: endpointTypeLabel(endpoint_type || ENDPOINT_TYPES[0], t),
      value: endpoint || null,
    });
  if (model)
    filters.push({
      kind: "model",
      label: t("ai_traces.filters.model"),
      value: model,
    });
  return filters;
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

/** Every request has the same length, so there is no distribution to show. */
export const isUniformLength = (
  stats: LengthStats | null | undefined,
): boolean => stats != null && stats.mean === stats.max;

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
