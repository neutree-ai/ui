import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import {
  makeBenchmark,
  makeLevel,
  makeLevels,
  makeUnmeasuredLevel,
} from "../testing/builders";
import type { Level } from "../types";
import {
  datasetLabel,
  peakThroughput,
  resultParts,
  runStage,
  statusText,
} from "./benchmark";
import { hasTooManyFailures, levelOutcome, topSpeed } from "./levels";

const t = ((key: string, values?: { number: number; total: number }) =>
  values ? `${key}:${values.number}/${values.total}` : key) as TFunction;

const running = (levels?: Level[]) =>
  makeBenchmark({ status: { phase: "Running", levels } });
const waiting = makeUnmeasuredLevel({ concurrency: 8 });

describe("status text", () => {
  it.each([
    [
      "no status",
      makeBenchmark({ status: null }),
      "status.phases.benchmark.Pending",
    ],
    ["no level started", running([waiting]), "benchmarks.stage.preparing"],
    [
      "second level running",
      running([makeLevel(), { ...waiting, state: "running" }]),
      "benchmarks.stage.level:2/2",
    ],
    [
      "between two levels",
      running([makeLevel(), waiting]),
      "benchmarks.stage.level:2/2",
    ],
    ["every level ended", running([makeLevel()]), "benchmarks.stage.finishing"],
    [
      "cancel requested",
      makeBenchmark({ status: { phase: "Pending" }, cancel: true }),
      "benchmarks.stage.cancelling",
    ],
    [
      "cancelled",
      makeBenchmark({ status: { phase: "Cancelled" }, cancel: true }),
      "status.phases.benchmark.Cancelled",
    ],
  ])("%s -> %s", (_, benchmark, text) => {
    expect(statusText(benchmark, t)).toBe(text);
  });
});

it("has no stage once it is final", () => {
  expect(runStage(makeBenchmark())).toBeNull();
});

describe("result parts", () => {
  const failed = makeUnmeasuredLevel({ state: "failed", failed: 20 });
  const parts = (
    phase: "Running" | "Failed" | "Succeeded",
    levels: Level[],
  ) => {
    const { table, charts } = resultParts(
      makeBenchmark({ status: { phase, levels } }),
    );
    return { table, charts };
  };

  it.each([
    {
      name: "a first level that runs",
      given: parts("Running", [{ ...waiting, state: "running", succeeded: 3 }]),
      table: false,
      charts: false,
    },
    {
      name: "a level that ended",
      given: parts("Running", [makeLevel(), waiting]),
      table: true,
      charts: true,
    },
    {
      name: "nothing but failures",
      given: parts("Failed", [failed, { ...waiting, state: "incomplete" }]),
      table: true,
      charts: false,
    },
    {
      name: "no level that ran",
      given: parts("Failed", [{ ...waiting, state: "incomplete" }]),
      table: false,
      charts: false,
    },
    {
      name: "a single level",
      given: parts("Succeeded", [makeLevel()]),
      table: true,
      charts: false,
    },
  ])("$name -> table $table, charts $charts", ({ given, table, charts }) => {
    expect(given).toEqual({ table, charts });
  });
});

it("has a peak only after a successful run", () => {
  const levels = makeLevels(1000, 3000, 2000);
  const peak = (phase: "Succeeded" | "Failed" | "Running") =>
    peakThroughput(makeBenchmark({ status: { phase, levels } }));
  expect(peak("Succeeded")).toBe(3000);
  expect(peak("Failed")).toBeNull();
  expect(peak("Running")).toBeNull();
});

it("takes the highest speed from the levels that count only", () => {
  const timedOut = makeLevel({ state: "timed_out", speed: 9000 });
  expect(topSpeed([...makeLevels(1000, 3000, 2000), timedOut])).toBe(3000);
  expect(topSpeed([timedOut])).toBeNull();
  expect(topSpeed(null)).toBeNull();
});

it.each([
  {
    name: "99% succeeded",
    level: { succeeded: 99, failed: 1 },
    flagged: false,
  },
  { name: "98% succeeded", level: { succeeded: 98, failed: 2 }, flagged: true },
  {
    name: "timed out",
    level: { state: "timed_out" as const, succeeded: 50, failed: 50 },
    flagged: false,
  },
])(
  "flags a completed level with too many failures: $name -> $flagged",
  ({ level, flagged }) => {
    expect(hasTooManyFailures(makeLevel(level))).toBe(flagged);
  },
);

it("tells a level that was cut short from one that never ran", () => {
  const outcome = (succeeded: number) =>
    levelOutcome(makeUnmeasuredLevel({ state: "incomplete", succeeded }))?.key;
  expect(outcome(5)).toBe("benchmarks.outcome.incomplete");
  expect(outcome(0)).toBe("benchmarks.outcome.notRun");
});

it("names the dataset as it was at the start", () => {
  const dataset = { name: "fixed-1k-128", display_name: "Fixed 1K" };
  expect(datasetLabel(makeBenchmark({ status: { dataset } }))).toBe("Fixed 1K");
  expect(datasetLabel(makeBenchmark({ status: null }))).toBe("fixed-1k-128");
});
