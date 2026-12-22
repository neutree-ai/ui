import type { BaseStatus, Metadata } from "@/foundation/types/basic-types";

type DatasetPhase =
  | "Pending"
  | "Building"
  | "Ready"
  | "Failed"
  | "Cancelled"
  | "Deleted";

/** Which access-log requests to use; an unset filter matches every request. */
export type AccessLogSource = {
  endpoint_type?: string | null;
  endpoint?: string | null;
  api_key_id?: string | null;
  model?: string | null;
  start_time: string;
  end_time: string;
  max_requests?: number | null;
};

export type DatasetSpec = {
  source_type: "access-log" | "builtin";
  access_log?: AccessLogSource | null;
  cancel?: boolean | null;
};

/** Token counts over a dataset's requests. */
export type LengthStats = {
  mean: number;
  p50: number;
  p90: number;
  max: number;
};

/** Bin i counts lengths in `[edges[i], edges[i + 1])`. */
export type LengthHistogram = {
  edges: number[];
  counts: number[];
};

export type DatasetSummary = {
  requests: number;
  input_tokens: LengthStats;
  output_tokens: LengthStats;
  input_histogram: LengthHistogram;
  output_histogram: LengthHistogram;
  /** Null when no request has prefix information. */
  shared_prefix_ratio: number | null;
  prefix_unknown_requests: number;
  // Absent on built-in datasets.
  covered_start?: string | null;
  covered_end?: string | null;
  truncated?: boolean | null;
  excluded_requests?: number | null;
};

type DatasetStatus = BaseStatus<DatasetPhase> & {
  reason?: string | null;
  summary?: DatasetSummary | null;
};

export type Dataset = {
  id: number;
  api_version: "v1";
  kind: "Dataset";
  metadata: Metadata;
  spec: DatasetSpec;
  status: DatasetStatus | null;
};

/** One request as the preview routes return it. */
export type DatasetRequest = {
  index: number;
  /** Milliseconds from the first request. */
  timestamp_ms: number | null;
  input_tokens: number;
  output_tokens: number;
  /** Null without prefix information. */
  shared_prefix_tokens: number | null;
  text_preview: string;
};

export type DatasetRequestPage = {
  total: number;
  items: DatasetRequest[];
};

export type DatasetRequestDetail = Omit<DatasetRequest, "text_preview"> & {
  text: string;
};
