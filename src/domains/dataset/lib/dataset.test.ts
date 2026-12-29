import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { makeBuiltinDataset, makeDataset } from "../testing/builders";
import {
  canCancelDataset,
  endpointResource,
  failureOf,
  histogramBars,
  isUnfinished,
  isUniformLength,
  shownStatus,
  sourceFilters,
} from "./dataset";

describe("isUnfinished", () => {
  it.each([
    [undefined, true],
    ["Pending", true],
    ["Building", true],
    ["Ready", false],
    ["Failed", false],
    ["Cancelled", false],
  ] as const)("phase %s -> %s", (phase, expected) => {
    expect(isUnfinished({ status: phase ? { phase } : null })).toBe(expected);
  });
});

it.each([
  [null, "Pending"],
  [{ phase: "Building" } as const, "Building"],
])("shows status %o as %s", (status, phase) => {
  expect(shownStatus({ status }).phase).toBe(phase);
});

describe("cancel", () => {
  const building = { status: { phase: "Building" } } as const;

  it.each([
    { name: "a building dataset", dataset: makeDataset(building), can: true },
    { name: "a ready dataset", dataset: makeDataset(), can: false },
    {
      name: "one already being cancelled",
      dataset: makeDataset({ ...building, spec: { cancel: true } }),
      can: false,
    },
    {
      name: "a built-in dataset",
      dataset: { ...makeBuiltinDataset(), status: null },
      can: false,
    },
  ])("$name -> $can", ({ dataset, can }) => {
    expect(canCancelDataset(dataset)).toBe(can);
  });
});

describe("histogramBars", () => {
  it("reads each bin as the lengths it includes", () => {
    expect(histogramBars({ edges: [1, 2, 4], counts: [5, 6] })).toEqual([
      { from: 1, to: 1, count: 5 },
      { from: 2, to: 3, count: 6 },
    ]);
  });

  it.each([null, undefined, { edges: [1, 2], counts: [1, 2] }])(
    "draws nothing for %o",
    (histogram) => {
      expect(histogramBars(histogram)).toEqual([]);
    },
  );
});

it.each([
  [{ mean: 128, p50: 128, p90: 128, max: 128 }, true],
  [{ mean: 127.9, p50: 128, p90: 128, max: 128 }, false],
  [undefined, false],
])("isUniformLength(%o) -> %s", (stats, expected) => {
  expect(isUniformLength(stats)).toBe(expected);
});

describe("failureOf", () => {
  it.each([
    ["NoMatchingRequests", "datasets.failure.noMatchingRequests"],
    ["SomethingNew", "datasets.failure.unknown"],
    [undefined, "datasets.failure.unknown"],
  ])("reason %s -> %s", (reason, textKey) => {
    const status = { phase: "Failed", reason, error_message: "why" } as const;
    expect(failureOf({ status })).toEqual({ textKey, detail: "why" });
  });

  it("is null for a cancelled dataset", () => {
    expect(
      failureOf({ status: { phase: "Cancelled", reason: "Cancelled" } }),
    ).toBeNull();
  });
});

it.each([
  ["endpoint", "endpoints"],
  ["external-endpoint", "external_endpoints"],
  [undefined, null],
])("endpointResource(%s) -> %s", (type, resource) => {
  expect(endpointResource(type)).toBe(resource);
});

it.each([
  [{}, []],
  [
    { endpoint_type: "external-endpoint" },
    [["ai_traces.endpointTypes.externalEndpoint", null]],
  ],
  [{ endpoint: "chat" }, [["ai_traces.endpointTypes.endpoint", "chat"]]],
  [
    {
      model: "qwen",
      endpoint_type: "external-endpoint",
      endpoint: "hosted",
      api_key_id: "k1",
    },
    [
      ["ai_traces.filters.apiKey", "k1"],
      ["ai_traces.endpointTypes.externalEndpoint", "hosted"],
      ["ai_traces.filters.model", "qwen"],
    ],
  ],
])("source filters of %o -> %o", (access_log, filters) => {
  const dataset = makeDataset({ spec: { access_log: access_log as never } });
  const t = ((key: string) => key) as TFunction;
  expect(
    sourceFilters(dataset, t).map(({ label, value }) => [label, value]),
  ).toEqual(filters);
});
