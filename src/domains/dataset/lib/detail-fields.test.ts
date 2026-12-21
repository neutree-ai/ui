import type { TFunction } from "i18next";
import { expect, it } from "vitest";
import { fieldKeys, fieldValue } from "@/foundation/testing/detail-fields";
import { makeDataset, makeSummary } from "../testing/builders";
import type { DatasetRequest } from "../types";
import {
  accessLogSourceFields,
  requestFields,
  truncatedNotice,
} from "./detail-fields";

const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key}:${Object.values(values).join(",")}` : key) as TFunction;

// Tests run with TZ=UTC.
const COVERED =
  "datasets.values.timeSpan:2026-12-01 10:00:00,2026-12-01 10:59:00";

it("reads the requested and the covered time apart", () => {
  const dataset = makeDataset();
  expect(fieldValue(accessLogSourceFields, "requestedRange", dataset)).toBe(
    "datasets.values.timeSpan:2026-12-01 10:00:00,2026-12-01 11:00:00",
  );
  expect(fieldValue(accessLogSourceFields, "coveredRange", dataset)).toBe(
    COVERED,
  );
  expect(fieldValue(accessLogSourceFields, "excludedRequests", dataset)).toBe(
    3,
  );
});

it("names the covered time only when the maximum was reached", () => {
  const withSummary = (truncated: boolean) =>
    makeDataset({
      status: { phase: "Ready", summary: makeSummary({ truncated }) },
    });
  expect(truncatedNotice(withSummary(true), t)).toBe(
    `datasets.notices.truncated:${COVERED}`,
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
