import type { TFunction } from "i18next";
import { formatTimestamp } from "@/foundation/role/Timestamp";
import { type DetailField, field } from "@/foundation/scene/detail-field";
import { DatasetSource } from "../components/DatasetSource";
import { TokenCount } from "../components/TokenCount";
import type { Dataset, DatasetRequest, LengthStats } from "../types";
import { formatOffset } from "./requests";

const SECOND = "YYYY-MM-DD HH:mm:ss";

/** `start` to `end` in local time; null when either is missing. */
const timeSpan = (
  start: string | null | undefined,
  end: string | null | undefined,
  t: TFunction,
) =>
  start && end
    ? t("datasets.values.timeSpan", {
        start: formatTimestamp(start, SECOND),
        end: formatTimestamp(end, SECOND),
      })
    : null;

/** The time the kept requests span. */
const coveredSpan = ({ status }: Dataset, t: TFunction) =>
  timeSpan(status?.summary?.covered_start, status?.summary?.covered_end, t);

/** Said when the maximum cut the requested range short. */
export const truncatedNotice = (dataset: Dataset, t: TFunction) =>
  dataset.status?.summary?.truncated
    ? t("datasets.notices.truncated", { span: coveredSpan(dataset, t) })
    : null;

export const datasetHeaderFields: DetailField<Dataset>[] = [
  field("datasets.fields.source", {
    render: (dataset) => <DatasetSource dataset={dataset} />,
  }),
];

/** What the user asked for, known before the dataset is built. */
export const requestedSourceFields: DetailField<Dataset>[] = [
  field("datasets.fields.endpoint", {
    render: (dataset) => <DatasetSource dataset={dataset} />,
  }),
  field(
    "datasets.fields.requestedRange",
    ({ spec }, t) =>
      timeSpan(spec.access_log?.start_time, spec.access_log?.end_time, t),
    { span: 2 },
  ),
  field(
    "datasets.fields.maxRequests",
    ({ spec }) => spec.access_log?.max_requests,
  ),
];

/** What was asked for and what was found in the access log. */
export const accessLogSourceFields: DetailField<Dataset>[] = [
  ...requestedSourceFields,
  field(
    "datasets.fields.excludedRequests",
    ({ status }) => status?.summary?.excluded_requests,
  ),
  field("datasets.fields.coveredRange", coveredSpan, { span: 2 }),
];

const length = (label: string, key: keyof LengthStats) =>
  field<LengthStats | undefined>(label, {
    render: (stats) => <TokenCount value={stats?.[key]} />,
  });

export const lengthFields = [
  length("datasets.lengths.mean", "mean"),
  length("datasets.lengths.p50", "p50"),
  length("datasets.lengths.p90", "p90"),
  length("datasets.lengths.max", "max"),
];

const sendTime = field<DatasetRequest>(
  "datasets.requests.sendTime",
  ({ timestamp_ms }) => formatOffset(timestamp_ms),
);

/** One request's figures; the send time only when it has one. */
export const requestFields = (
  request: DatasetRequest,
): DetailField<DatasetRequest>[] => [
  field("datasets.lengths.input", {
    render: (now) => <TokenCount value={now.input_tokens} />,
  }),
  field("datasets.lengths.output", {
    render: (now) => <TokenCount value={now.output_tokens} />,
  }),
  field("datasets.requests.sharedPrefix", {
    render: (now) => <TokenCount value={now.shared_prefix_tokens} />,
  }),
  ...(request.timestamp_ms == null ? [] : [sendTime]),
];
