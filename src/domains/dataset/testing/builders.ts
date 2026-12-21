import type { Dataset, DatasetSummary } from "../types";

/** Two requests with prefix information, drawn from the whole range. */
export const makeSummary = (
  overrides: Partial<DatasetSummary> = {},
): DatasetSummary => ({
  requests: 2,
  input_tokens: { mean: 1500, p50: 1000, p90: 1900, max: 2000 },
  output_tokens: { mean: 150, p50: 100, p90: 190, max: 200 },
  input_histogram: { edges: [512, 1024, 2048], counts: [1, 1] },
  output_histogram: { edges: [64, 128, 256], counts: [1, 1] },
  shared_prefix_ratio: 0.25,
  prefix_unknown_requests: 0,
  covered_start: "2026-12-01T10:00:00Z",
  covered_end: "2026-12-01T10:59:00Z",
  truncated: false,
  excluded_requests: 3,
  ...overrides,
});

type DatasetOverrides = {
  metadata?: Partial<Dataset["metadata"]>;
  spec?: Partial<Dataset["spec"]>;
  status?: Dataset["status"];
};

/** A ready dataset "morning" built from endpoint "chat" in "default". */
export const makeDataset = ({
  metadata,
  spec,
  status = { phase: "Ready", summary: makeSummary() },
}: DatasetOverrides = {}): Dataset => ({
  id: 1,
  api_version: "v1",
  kind: "Dataset",
  metadata: {
    name: "morning",
    workspace: "default",
    ...metadata,
  } as Dataset["metadata"],
  spec: {
    source_type: "access-log",
    access_log: {
      endpoint: "chat",
      start_time: "2026-12-01T10:00:00Z",
      end_time: "2026-12-01T11:00:00Z",
      max_requests: 1000,
    },
    cancel: false,
    ...spec,
  },
  status,
});

export const makeBuiltinDataset = (name = "sharegpt"): Dataset =>
  makeDataset({
    metadata: { name },
    spec: { source_type: "builtin", access_log: null },
  });
