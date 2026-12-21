import {
  presetWindow,
  refreshedWindow,
  type TimeWindow,
} from "@/foundation/role/time-window";
import type { Dataset } from "../types";

const DEFAULT_MAX_REQUESTS = 1_000;
const MAX_REQUESTS_LIMIT = 5_000;

export type DatasetFormValues = {
  metadata: { name: string; workspace: string };
  endpoint: string;
  window: TimeWindow;
  /** A number input holds text while it is edited. */
  max_requests: number | string;
};

export const emptyDatasetFormValues = (
  workspace: string,
): DatasetFormValues => ({
  metadata: { name: "", workspace },
  endpoint: "",
  window: presetWindow({ minutes: 60 }),
  max_requests: DEFAULT_MAX_REQUESTS,
});

export const isValidMaxRequests = (value: number | string): boolean => {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= MAX_REQUESTS_LIMIT;
};

/** The dataset to create. "Last ..." ranges end at the moment of submit. */
export const toDatasetPayload = ({
  metadata,
  endpoint,
  window,
  max_requests,
}: DatasetFormValues) => {
  const { start, end } = refreshedWindow(window);
  return {
    api_version: "v1",
    kind: "Dataset",
    metadata: metadata as Dataset["metadata"],
    spec: {
      source_type: "access-log",
      access_log: {
        endpoint,
        start_time: start,
        end_time: end,
        max_requests: Number(max_requests),
      },
      cancel: false,
    },
  } satisfies Partial<Dataset>;
};
