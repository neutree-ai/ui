import type { Benchmark, Level } from "../types";

type LevelOverrides = Omit<Partial<Level>, "ttft_ms"> & {
  /** Median wait for the first token. */
  wait?: number;
  speed?: number;
};

/** A completed level of 1,000 requests, all successful. */
export const makeLevel = ({
  wait = 100,
  speed = 1000,
  ...overrides
}: LevelOverrides = {}): Level => ({
  concurrency: 1,
  requests: 1000,
  state: "completed",
  succeeded: 1000,
  failed: 0,
  output_tokens_per_second: speed,
  requests_per_second: speed / 100,
  ttft_ms: { mean: wait, p50: wait, p90: wait * 2, p99: wait * 3 },
  tpot_ms: { mean: 20, p50: 20, p90: 25, p99: 30 },
  input_tokens_mean: 1024,
  output_tokens_mean: 128,
  cache_hit_ratio: 0.05,
  skipped_too_long: 0,
  error: null,
  ...overrides,
});

/** A level without results yet. */
export const makeUnmeasuredLevel = (overrides: Partial<Level> = {}): Level => ({
  concurrency: 1,
  requests: 20,
  state: "waiting",
  succeeded: 0,
  failed: 0,
  ...overrides,
});

/** Levels of concurrency 1, 8, 32 … with these speeds, waits rising. */
export const makeLevels = (...speeds: number[]): Level[] =>
  speeds.map((speed, index) =>
    makeLevel({
      concurrency: [1, 8, 32, 64][index],
      speed,
      wait: 100 * (index + 1),
    }),
  );

/** A benchmark "run" of endpoint "chat"; succeeded unless said otherwise. */
export const makeBenchmark = ({
  status,
  cancel = false,
}: {
  status?: Benchmark["status"];
  cancel?: boolean;
} = {}): Benchmark => ({
  id: 1,
  api_version: "v1",
  kind: "Benchmark",
  metadata: {
    name: "run",
    workspace: "default",
  } as Benchmark["metadata"],
  spec: {
    endpoint: "chat",
    dataset: "fixed-1k-128",
    levels: [
      { concurrency: 1, requests: 20 },
      { concurrency: 8, requests: 80 },
    ],
    level_timeout_seconds: 1800,
    cancel,
  },
  status:
    status === undefined
      ? { phase: "Succeeded", levels: makeLevels(1000, 2000) }
      : status,
});
