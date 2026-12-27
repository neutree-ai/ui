import { describe, expect, it } from "vitest";
import {
  makeLevel,
  makeLevels,
  makeUnmeasuredLevel,
} from "../testing/builders";
import type { Level } from "../types";
import { summarize } from "./summary";

const timedOut = (concurrency: number): Level =>
  makeLevel({
    concurrency,
    state: "timed_out",
    requests: 640,
    succeeded: 490,
    failed: 10,
    speed: 9000,
  });

describe("the turning point", () => {
  it.each([
    { name: "exactly 90%", speeds: [900, 1000], at: 1, above: null },
    { name: "just below 90%", speeds: [899, 1000], at: null, above: 8 },
    { name: "speed falls", speeds: [500, 1000, 700], at: 8, above: null },
    { name: "no difference", speeds: [1000, 1000, 1000], at: 1, above: null },
    { name: "still rising", speeds: [1000, 2000, 3000], at: null, above: 32 },
    { name: "one level", speeds: [1000], at: null, above: null },
  ])("$name -> at $at, at or above $above", ({ speeds, at, above }) => {
    expect(summarize(makeLevels(...speeds))).toMatchObject({
      turningPoint: at,
      risingUntil: above,
    });
  });

  it("gives the peak and the TTFT P50 at the turning point", () => {
    expect(summarize(makeLevels(1000, 3000, 3800, 4000))).toEqual({
      peak: 4000,
      turningPoint: 32,
      risingUntil: null,
      turningTtft: 300,
      excluded: [],
    });
  });

  it("ignores a level that does not count", () => {
    const result = summarize([...makeLevels(1000, 1050), timedOut(32)]);
    expect(result).toMatchObject({ peak: 1050, turningPoint: 1 });
  });

  it("lies at or above the highest level that counts when a higher one went wrong", () => {
    const result = summarize([...makeLevels(1000, 2000), timedOut(64)]);
    expect(result).toMatchObject({
      peak: 2000,
      turningPoint: null,
      risingUntil: 8,
      turningTtft: null,
    });
  });

  it("has no figures when no level counts", () => {
    expect(summarize([timedOut(1)])).toEqual({
      peak: null,
      turningPoint: null,
      risingUntil: null,
      turningTtft: null,
      excluded: [1],
    });
  });
});

it("lists the levels that timed out or had failures", () => {
  const result = summarize([
    makeLevel({ concurrency: 1 }),
    makeLevel({ concurrency: 4, succeeded: 990, failed: 10 }),
    timedOut(8),
    makeLevel({ concurrency: 32, succeeded: 880, failed: 120 }),
    makeUnmeasuredLevel({ concurrency: 64, state: "failed", failed: 20 }),
    makeUnmeasuredLevel({ concurrency: 128, state: "incomplete" }),
  ]);
  expect(result.excluded).toEqual([8, 32, 64]);
});
