import { describe, expect, it } from "vitest";
import {
  makeLevel,
  makeLevels,
  makeUnmeasuredLevel,
} from "../testing/builders";
import type { Level } from "../types";
import { type Conclusion, conclude } from "./conclusion";

const names = ({ sentences }: Conclusion) =>
  sentences.map(({ key }) => key.replace("benchmarks.conclusion.", ""));
const noteNames = ({ notes }: Conclusion) =>
  notes.map(({ key }) => key.replace("benchmarks.conclusion.", ""));

const timedOut = (concurrency: number): Level =>
  makeLevel({
    concurrency,
    state: "timed_out",
    requests: 640,
    succeeded: 490,
    failed: 10,
    speed: 9000,
  });

describe("the sentence", () => {
  it("cannot tell when no level counts", () => {
    const result = conclude([timedOut(1)]);
    expect(names(result)).toEqual(["none"]);
    expect(result.turningPoint).toBeNull();
  });

  it("gives the figures of the only level that counts", () => {
    const result = conclude([
      makeLevel({ concurrency: 8, speed: 1200, wait: 300 }),
      timedOut(32),
    ]);
    expect(names(result)).toEqual(["single"]);
    expect(result.sentences[0].values).toEqual({
      concurrency: 8,
      speed: 1200,
      wait: 300,
    });
  });

  it("compares the first and the last wait while the speed still rises", () => {
    const result = conclude(makeLevels(1000, 2000, 3000, 4000));
    expect(names(result)).toEqual(["rising", "tryHigher"]);
    expect(result.sentences[0].values).toEqual({
      concurrency: 64,
      speed: 4000,
      wait: 100,
      higherWait: 400,
    });
    expect(result.turningPoint).toBeNull();
  });

  it("names the turning point and what the highest level costs", () => {
    const result = conclude(makeLevels(1000, 3000, 3800, 4000));
    expect(names(result)).toEqual(["turning"]);
    expect(result.sentences[0].values).toEqual({
      concurrency: 32,
      speed: 3800,
      wait: 300,
      higher: 64,
      higherWait: 400,
    });
    expect(result.turningPoint).toBe(32);
  });
});

describe("the turning point", () => {
  it.each([
    { name: "exactly 90%", speeds: [900, 1000], turningPoint: 1 },
    { name: "just below 90%", speeds: [899, 1000], turningPoint: null },
    { name: "speed falls", speeds: [500, 1000, 700], turningPoint: 8 },
    { name: "no difference", speeds: [1000, 1000, 1000], turningPoint: 1 },
  ])("$name -> $turningPoint", ({ speeds, turningPoint }) => {
    expect(conclude(makeLevels(...speeds)).turningPoint).toBe(turningPoint);
  });

  it("ignores the speed of a level that does not count", () => {
    const result = conclude([...makeLevels(1000, 1050), timedOut(32)]);
    expect(result.turningPoint).toBe(1);
  });
});

describe("when the speed rises up to the highest level that counts", () => {
  it.each([
    { name: "timed out", last: timedOut(64) },
    {
      name: "had failures",
      last: makeLevel({ concurrency: 64, succeeded: 900, failed: 100 }),
    },
    {
      name: "failed completely",
      last: makeUnmeasuredLevel({ concurrency: 64, state: "failed" }),
    },
  ])("does not say it still rises if a higher level $name", ({ last }) => {
    const result = conclude([...makeLevels(1000, 2000), last]);
    expect(names(result)).toEqual(["highestNormal"]);
    expect(result.sentences[0].values).toEqual({
      concurrency: 8,
      speed: 2000,
      wait: 200,
    });
    expect(result.notes).toHaveLength(1);
    expect(result.turningPoint).toBeNull();
  });

  it("still says it rises if only a lower level does not count", () => {
    const [first, second, third] = makeLevels(1000, 2000, 3000);
    const result = conclude([first, { ...second, state: "timed_out" }, third]);
    expect(names(result)).toEqual(["rising", "tryHigher"]);
  });

  it("does not advise to go above the highest concurrency allowed", () => {
    const last = makeLevel({ concurrency: 500, speed: 9000 });
    expect(names(conclude([...makeLevels(1000, 2000), last]))).toEqual([
      "rising",
    ]);
  });
});

describe("which levels count", () => {
  it.each([
    { name: "99% succeeded", level: { succeeded: 990, failed: 10 }, note: [] },
    {
      name: "less than 99% succeeded",
      level: { succeeded: 989, failed: 11 },
      note: ["partlyFailed"],
    },
    { name: "timed out", level: { state: "timed_out" }, note: ["timedOut"] },
  ] as const)("$name -> $note", ({ level, note }) => {
    expect(noteNames(conclude([makeLevel(level)]))).toEqual(note);
  });

  it("says why each of the others does not", () => {
    const result = conclude([
      makeLevel({ concurrency: 1 }),
      timedOut(8),
      makeLevel({ concurrency: 32, succeeded: 880, failed: 120 }),
      makeUnmeasuredLevel({ concurrency: 64, state: "failed", failed: 20 }),
      makeUnmeasuredLevel({ concurrency: 128, state: "incomplete" }),
    ]);
    expect(noteNames(result)).toEqual([
      "timedOut",
      "partlyFailed",
      "allFailed",
      "notFinished",
    ]);
    expect(result.notes[0].values).toEqual({
      concurrency: 8,
      finished: 500,
      requests: 640,
    });
    expect(result.notes[1].values.failedRatio).toBeCloseTo(0.12);
  });
});
