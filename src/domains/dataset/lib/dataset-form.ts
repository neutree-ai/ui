import type { AITraceFilterOptions } from "@/foundation/ai-traces/ai-traces";
import {
  presetWindow,
  refreshedWindow,
  type TimeWindow,
} from "@/foundation/role/time-window";
import type { AccessLogSource, Dataset } from "../types";

const DEFAULT_MAX_REQUESTS = 1_000;
const MAX_REQUESTS_LIMIT = 5_000;

/** The access-log filters; "" leaves one out. */
const FILTERS = ["endpoint_type", "endpoint", "api_key_id", "model"] as const;

/** Filters that name something in the workspace, cleared when it changes. */
export const WORKSPACE_FILTERS = ["endpoint", "api_key_id", "model"] as const;

/** Filters whose choices come from the access log. */
const NAME_FILTERS = ["endpoint", "model"] as const;

export type NameFilters = Record<(typeof NAME_FILTERS)[number], string>;

export type DatasetFormValues = {
  metadata: { name: string; workspace: string };
  window: TimeWindow;
  /** A number input holds text while it is edited. */
  max_requests: number | string;
} & Record<(typeof FILTERS)[number], string>;

export const emptyDatasetFormValues = (
  workspace: string,
): DatasetFormValues => ({
  metadata: { name: "", workspace },
  endpoint_type: "",
  endpoint: "",
  api_key_id: "",
  model: "",
  window: presetWindow({ minutes: 60 }),
  max_requests: DEFAULT_MAX_REQUESTS,
});

export const isValidMaxRequests = (value: number | string): boolean => {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= MAX_REQUESTS_LIMIT;
};

/**
 * The names picked before the key or the time range changed that are still
 * picked and that the access log no longer lists. A cut list proves nothing.
 */
export const unlistedNames = (
  before: NameFilters,
  now: NameFilters,
  options: AITraceFilterOptions,
) => {
  const listed = {
    endpoint:
      options.endpoints_truncated ||
      options.endpoints.some(({ name }) => name === now.endpoint),
    model: options.models_truncated || options.models.includes(now.model),
  };
  return NAME_FILTERS.filter(
    (key) => now[key] && now[key] === before[key] && !listed[key],
  );
};

/** The dataset to create. "Last ..." ranges end at the moment of submit. */
export const toDatasetPayload = (values: DatasetFormValues) => {
  const { start, end } = refreshedWindow(values.window);
  const access_log: AccessLogSource = {
    start_time: start,
    end_time: end,
    max_requests: Number(values.max_requests),
  };
  for (const key of FILTERS) if (values[key]) access_log[key] = values[key];
  return {
    api_version: "v1",
    kind: "Dataset",
    metadata: values.metadata as Dataset["metadata"],
    spec: { source_type: "access-log", access_log, cancel: false },
  } satisfies Partial<Dataset>;
};
