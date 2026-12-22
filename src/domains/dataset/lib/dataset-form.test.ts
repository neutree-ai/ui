import { afterEach, expect, it, vi } from "vitest";
import {
  emptyDatasetFormValues,
  isValidMaxRequests,
  toDatasetPayload,
} from "./dataset-form";

afterEach(() => {
  vi.useRealTimers();
});

it.each([
  [1, true],
  ["5000", true],
  [0, false],
  [5001, false],
  [1.5, false],
  ["", false],
])("isValidMaxRequests(%o) -> %s", (value, expected) => {
  expect(isValidMaxRequests(value)).toBe(expected);
});

it("ends the default last hour at the moment of submit", () => {
  vi.useFakeTimers({ now: new Date("2026-12-01T10:00:00Z") });
  const values = emptyDatasetFormValues("default");
  vi.setSystemTime(new Date("2026-12-01T10:20:00Z"));

  expect(
    toDatasetPayload({
      ...values,
      metadata: { name: "morning", workspace: "default" },
      endpoint: "chat",
      api_key_id: "k1",
      max_requests: "200",
    }),
  ).toEqual({
    api_version: "v1",
    kind: "Dataset",
    metadata: { name: "morning", workspace: "default" },
    spec: {
      source_type: "access-log",
      access_log: {
        endpoint: "chat",
        api_key_id: "k1",
        start_time: "2026-12-01T09:20:00.000Z",
        end_time: "2026-12-01T10:20:00.000Z",
        max_requests: 200,
      },
      cancel: false,
    },
  });
});

it("leaves out the filters that are not chosen", () => {
  const { spec } = toDatasetPayload(emptyDatasetFormValues("default"));
  expect(Object.keys(spec.access_log).sort()).toEqual([
    "end_time",
    "max_requests",
    "start_time",
  ]);
});
