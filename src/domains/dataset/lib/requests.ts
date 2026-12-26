import type { Dataset, DatasetRequest } from "../types";

/** The preview route of a dataset's requests. */
export const requestsUrl = ({ metadata }: Dataset): string =>
  `/datasets/${encodeURIComponent(metadata.workspace ?? "")}/${encodeURIComponent(metadata.name)}/requests`;

/** Milliseconds from the first request as `HH:mm:ss.SSS`. */
export const formatOffset = (ms: number | null | undefined): string | null => {
  if (ms == null) return null;
  const pad = (value: number, length = 2) =>
    String(Math.floor(value)).padStart(length, "0");
  const clock = [ms / 3_600_000, (ms / 60_000) % 60, (ms / 1000) % 60];
  return `${clock.map((part) => pad(part)).join(":")}.${pad(ms % 1000, 3)}`;
};

/** People count requests from 1; the API counts from 0. */
export const requestNumber = ({ index }: Pick<DatasetRequest, "index">) =>
  index + 1;

export const hasSendTime = (requests: DatasetRequest[]): boolean =>
  requests.some(({ timestamp_ms }) => timestamp_ms != null);

/** The route of one request with its complete text. */
export const requestUrl = (dataset: Dataset, request: DatasetRequest | null) =>
  `${requestsUrl(dataset)}/${request?.index}`;
