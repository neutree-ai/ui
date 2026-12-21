import { describe, expect, it } from "vitest";
import type { BenchmarkDatasetRef, BenchmarkEndpointRef } from "../types";
import {
  canAddLevel,
  defaultDataset,
  emptyBenchmarkFormValues,
  endpointOptions,
  isValidTimeout,
  type LevelInput,
  levelsProblem,
  nextName,
  requestsOf,
  toBenchmarkPayload,
  totalRequests,
  withNextLevel,
} from "./benchmark-form";

const levels = (...concurrencies: number[]): LevelInput[] =>
  concurrencies.map((concurrency) => ({ concurrency, requests: null }));

it("sends the defaults as they are, 1,060 requests in all", () => {
  const values = emptyBenchmarkFormValues("default");
  expect(totalRequests(values.levels)).toBe(1060);
  expect(toBenchmarkPayload(values).spec).toMatchObject({
    levels: [
      { concurrency: 1, requests: 20 },
      { concurrency: 8, requests: 80 },
      { concurrency: 32, requests: 320 },
      { concurrency: 64, requests: 640 },
    ],
    level_timeout_seconds: 1800,
    cancel: false,
  });
});

it("sends levels from low to high and keeps a number the user entered", () => {
  const spec = toBenchmarkPayload({
    ...emptyBenchmarkFormValues("default"),
    levels: [...levels(16), { concurrency: 2, requests: 50 }],
  }).spec;
  expect(spec.levels).toEqual([
    { concurrency: 2, requests: 50 },
    { concurrency: 16, requests: 160 },
  ]);
});

describe("levels", () => {
  it.each([
    { name: "the largest single level", given: levels(500), problem: null },
    { name: "zero", given: levels(0), problem: "concurrency" },
    { name: "501", given: levels(501), problem: "concurrency" },
    { name: "a fraction", given: levels(1.5), problem: "concurrency" },
    {
      name: "a duplicate",
      given: levels(8, 1, 8),
      problem: "concurrencyTwice",
    },
    {
      name: "fewer requests than the concurrency",
      given: [{ concurrency: 8, requests: 7 }],
      problem: "requests",
    },
    {
      name: "5,001 requests",
      given: [{ concurrency: 8, requests: 5001 }],
      problem: "requests",
    },
    {
      name: "20,000 requests in all",
      given: levels(1, 2, 3, 4).map((l) => ({ ...l, requests: 5000 })),
      problem: null,
    },
    {
      name: "more than 20,000 requests in all",
      given: levels(500, 499, 498, 497, 100),
      problem: "totalRequests",
    },
  ])("$name -> $problem", ({ given, problem }) => {
    expect(levelsProblem(given)?.key ?? null).toBe(
      problem && `benchmarks.validation.${problem}`,
    );
  });

  it("adds one at twice the highest, up to 500", () => {
    const next = (...from: number[]) =>
      withNextLevel(levels(...from)).at(-1)?.concurrency;
    expect(next(64, 8)).toBe(128);
    expect(next(300)).toBe(500);
    expect(canAddLevel(levels(500))).toBe(false);
    expect(canAddLevel(levels(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))).toBe(false);
  });

  it("follows the concurrency, with at least 20 requests", () => {
    expect(levels(1, 2, 3).map(requestsOf)).toEqual([20, 20, 30]);
  });
});

it.each([
  [1, true],
  [240, true],
  [0, false],
  [241, false],
  ["", false],
  ["1.5", false],
])("time limit %s -> %s", (value, valid) => {
  expect(isValidTimeout(value)).toBe(valid);
});

describe("name", () => {
  const now = new Date("2026-12-22T09:30:00Z");

  it.each([
    ["", "", "chat-1222-0930"],
    ["old-1222-0900", "old-1222-0900", "chat-1222-0930"],
    ["mine", "old-1222-0900", null],
  ])("%s after suggesting %s -> %s", (current, suggestion, expected) => {
    expect(nextName(current, suggestion, "chat", now)).toBe(expected);
  });

  it("stays valid for a long endpoint name", () => {
    const endpoint = `${"a".repeat(49)}-tail`;
    expect(nextName("", "", endpoint, now)).toBe(`${"a".repeat(49)}-1222-0930`);
  });
});

it("offers text generation endpoints, also without a task", () => {
  const endpoint = (name: string, model: unknown) =>
    ({ metadata: { name }, spec: { model } }) as BenchmarkEndpointRef;
  const options = endpointOptions([
    endpoint("chat", { name: "qwen", task: "text-generation" }),
    endpoint("old", { name: "qwen", task: "" }),
    endpoint("embed", { name: "bge", task: "text-embedding" }),
    endpoint("custom", null),
  ]);
  expect(options.map(({ value }) => value)).toEqual(["chat", "old"]);
});

it("starts from the short fixed dataset when there is one", () => {
  const datasets = (...names: string[]) =>
    names.map((name) => ({ metadata: { name } }) as BenchmarkDatasetRef);
  expect(defaultDataset(datasets("agent", "fixed-1k-128"))).toBe(
    "fixed-1k-128",
  );
  expect(defaultDataset(datasets("mine"))).toBe("mine");
  expect(defaultDataset([])).toBe("");
});
