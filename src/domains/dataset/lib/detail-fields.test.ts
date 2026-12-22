import type { TFunction } from "i18next";
import { expect, it } from "vitest";
import { fieldKeys, fieldValue } from "@/foundation/testing/detail-fields";
import { makeDataset, makeSummary } from "../testing/builders";
import type { DatasetRequest } from "../types";
import {
  accessLogSourceFields,
  requestedSourceFields,
  requestFields,
  truncatedNotice,
} from "./detail-fields";

const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key}:${Object.values(values).join(",")}` : key) as TFunction;

const withSource = (filters: object) =>
  makeDataset({
    spec: {
      access_log: {
        start_time: "2026-12-01T10:00:00Z",
        end_time: "2026-12-01T11:00:00Z",
        max_requests: 1000,
        ...filters,
      },
    },
  });

// Tests run with TZ=UTC.
it("reads the requested and the covered time apart", () => {
  const dataset = makeDataset();
  const fields = accessLogSourceFields(dataset);
  expect(fieldValue(fields, "requestedRange", dataset)).toBe(
    "datasets.values.timeSpan:2026-12-01 10:00:00,2026-12-01 11:00:00",
  );
  expect(fieldValue(fields, "coveredRange", dataset)).toBe(
    "datasets.values.timeSpan:2026-12-01 10:00:00,2026-12-01 10:59:00",
  );
  expect(fieldValue(fields, "excludedRequests", dataset)).toBe(3);
});

it.each([
  [{}, ["requestedRange", "maxRequests"]],
  [
    { endpoint_type: "endpoint", model: "qwen", api_key_id: "k1" },
    ["endpointType", "model", "apiKey", "requestedRange", "maxRequests"],
  ],
])("lists only the chosen filters of %o", (filters, keys) => {
  expect(fieldKeys(requestedSourceFields(withSource(filters)))).toEqual(keys);
});

it("says so only when the maximum was reached", () => {
  const withSummary = (truncated: boolean) =>
    makeDataset({
      status: { phase: "Ready", summary: makeSummary({ truncated }) },
    });
  expect(truncatedNotice(withSummary(true), t)).toBe(
    "datasets.notices.truncated",
  );
  expect(truncatedNotice(withSummary(false), t)).toBeNull();
});

it.each([
  [null, ["input", "output", "sharedPrefix"]],
  [0, ["input", "output", "sharedPrefix", "sendTime"]],
])("with send time %s lists %o", (timestamp_ms, keys) => {
  expect(fieldKeys(requestFields({ timestamp_ms } as DatasetRequest))).toEqual(
    keys,
  );
});
