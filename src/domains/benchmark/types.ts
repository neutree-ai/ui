import type { BaseStatus, Metadata } from "@/foundation/types/basic-types";
import type { ModelSpec, ResourceSpec } from "@/foundation/types/serving-types";

type BenchmarkPhase =
  | "Pending"
  | "Running"
  | "Succeeded"
  | "Failed"
  | "Cancelled"
  | "Deleted";

export type LevelSpec = { concurrency: number; requests: number };

export type BenchmarkSpec = {
  endpoint: string;
  dataset: string;
  levels: LevelSpec[];
  level_timeout_seconds?: number | null;
  cancel?: boolean | null;
};

type LevelState =
  | "waiting"
  | "running"
  | "completed"
  | "timed_out"
  | "failed"
  | "incomplete";

/** Milliseconds over the successful requests of a level. */
export type LatencyStats = {
  mean: number;
  p50: number;
  p90: number;
  p99: number;
};

/** One level's progress, then its result. Metrics are null until it ends. */
export type Level = LevelSpec & {
  state: LevelState;
  succeeded: number;
  failed: number;
  output_tokens_per_second?: number | null;
  requests_per_second?: number | null;
  ttft_ms?: LatencyStats | null;
  tpot_ms?: LatencyStats | null;
  input_tokens_mean?: number | null;
  output_tokens_mean?: number | null;
  /** Null when the engine does not report it. */
  cache_hit_ratio?: number | null;
  skipped_too_long?: number | null;
  /** The most frequent failure. */
  error?: LevelError | null;
};

export type LevelError = {
  status?: number | null;
  message: string;
  count: number;
};

/** The endpoint as it was when the benchmark started. */
export type TargetSnapshot = {
  cluster?: string | null;
  model?: string | null;
  model_version?: string | null;
  served_model?: string | null;
  engine?: string | null;
  engine_version?: string | null;
  engine_args?: Record<string, unknown> | null;
  replicas?: number | null;
  resources?: ResourceSpec | null;
};

type DatasetSummaryRef = {
  requests: number;
  input_tokens: { p50: number };
  output_tokens: { p50: number };
};

/** The dataset as it was when the benchmark started. */
export type DatasetSnapshot = {
  name: string;
  display_name?: string | null;
  content_sha256?: string | null;
  summary?: DatasetSummaryRef | null;
};

type BenchmarkStatus = BaseStatus<BenchmarkPhase> & {
  reason?: string | null;
  target?: TargetSnapshot | null;
  dataset?: DatasetSnapshot | null;
  levels?: Level[] | null;
};

export type Benchmark = {
  id: number;
  api_version: "v1";
  kind: "Benchmark";
  metadata: Metadata;
  spec: BenchmarkSpec;
  status: BenchmarkStatus | null;
};

// What the pages read of other kinds; domains do not import each other.

export type BenchmarkEndpointRef = {
  metadata: Metadata;
  spec: { model?: Pick<ModelSpec, "name" | "task"> | null };
};

export type BenchmarkDatasetRef = {
  metadata: Metadata;
  status: {
    content_sha256?: string | null;
    summary?: DatasetSummaryRef | null;
  } | null;
};
