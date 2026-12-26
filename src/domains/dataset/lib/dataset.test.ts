import { describe, expect, it } from "vitest";
import { makeBuiltinDataset, makeDataset } from "../testing/builders";
import {
  canCancelDataset,
  cancelPayload,
  endpointResource,
  failureOf,
  histogramBars,
  isUnfinished,
  isUniformLength,
  shownStatus,
  sourceKind,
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

  it("sends the whole spec back, because PATCH replaces it", () => {
    const dataset = makeDataset(building);
    expect(cancelPayload(dataset)).toEqual({
      spec: { ...dataset.spec, cancel: true },
    });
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
  [{ source_type: "builtin" }, "builtin"],
  [{ access_log: { endpoint: "chat", api_key_id: "k1" } }, "endpoint"],
  [{ access_log: { api_key_id: "k1" } }, "apiKey"],
  [{ access_log: { model: "qwen" } }, "accessLog"],
] as const)("source of %o -> %s", (spec, kind) => {
  expect(sourceKind(makeDataset({ spec: spec as never }))).toBe(kind);
});
