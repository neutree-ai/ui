import type { Level } from "../types";
import {
  countsForConclusion,
  finishedRequests,
  type MeasuredLevel,
  successRatio,
} from "./levels";
import { LIMITS, NEAR_TOP_RATIO } from "./thresholds";

/** Numbers of a sentence, not yet formatted. Waits are in milliseconds. */
export type SentenceValues = {
  concurrency?: number;
  speed?: number;
  wait?: number;
  higher?: number;
  higherWait?: number;
  finished?: number;
  requests?: number;
  failedRatio?: number;
};

export type Sentence = { key: string; values: SentenceValues };

export type Conclusion = {
  sentences: Sentence[];
  /** One for each level that does not count. */
  notes: Sentence[];
  /** The concurrency after which the speed no longer rises, if one is known. */
  turningPoint: number | null;
};

const sentence = (key: string, values: SentenceValues = {}): Sentence => ({
  key: `benchmarks.conclusion.${key}`,
  values,
});

const note = (level: Level): Sentence => {
  const { concurrency, requests } = level;
  if (level.state === "timed_out")
    return sentence("timedOut", {
      concurrency,
      requests,
      finished: finishedRequests(level),
    });
  if (level.state === "failed") return sentence("allFailed", { concurrency });
  if (level.state === "completed")
    return sentence("partlyFailed", {
      concurrency,
      failedRatio: 1 - (successRatio(level) ?? 0),
    });
  return sentence("notFinished", { concurrency });
};

const speedAndWait = (level: MeasuredLevel): SentenceValues => ({
  concurrency: level.concurrency,
  speed: level.output_tokens_per_second,
  wait: level.ttft_ms.p50,
});

/** What the levels say about the endpoint. `levels` go from low to high. */
export const conclude = (levels: Level[]): Conclusion => {
  const counted = levels.filter(countsForConclusion);
  const notes = levels.filter((level) => !countsForConclusion(level)).map(note);

  if (counted.length === 0)
    return { sentences: [sentence("none")], notes, turningPoint: null };

  const lowest = counted[0];
  const highest = counted[counted.length - 1];
  if (counted.length === 1)
    return {
      sentences: [sentence("single", speedAndWait(lowest))],
      notes,
      turningPoint: null,
    };

  const top = Math.max(...counted.map((l) => l.output_tokens_per_second));
  const turning =
    counted.find((l) => l.output_tokens_per_second >= top * NEAR_TOP_RATIO) ??
    highest;

  if (turning === highest) {
    // A higher level that went wrong means the speed is not simply still rising.
    if (levels[levels.length - 1] !== highest)
      return {
        sentences: [sentence("highestNormal", speedAndWait(highest))],
        notes,
        turningPoint: null,
      };
    const canGoHigher = highest.concurrency < LIMITS.concurrency;
    return {
      sentences: [
        sentence("rising", {
          ...speedAndWait(highest),
          wait: lowest.ttft_ms.p50,
          higherWait: highest.ttft_ms.p50,
        }),
        ...(canGoHigher ? [sentence("tryHigher")] : []),
      ],
      notes,
      turningPoint: null,
    };
  }

  return {
    sentences: [
      sentence("turning", {
        ...speedAndWait(turning),
        higher: highest.concurrency,
        higherWait: highest.ttft_ms.p50,
      }),
    ],
    notes,
    turningPoint: turning.concurrency,
  };
};
