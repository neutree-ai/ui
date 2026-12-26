import dayjs from "dayjs";
import { displayName } from "@/foundation/role/display-name";
import type {
  Benchmark,
  BenchmarkDatasetRef,
  BenchmarkEndpointRef,
  LevelSpec,
} from "../types";
import { LIMITS } from "./thresholds";

const DEFAULT_CONCURRENCIES = [1, 8, 32, 64];
const DEFAULT_TIMEOUT_MINUTES = 30;
const PREFERRED_DATASET = "fixed-1k-128";
const TEXT_GENERATION = "text-generation";
/** Leaves room for the time in a suggested name. */
const NAME_PREFIX_LENGTH = 50;

export type LevelInput = {
  concurrency: number;
  /** Null follows the concurrency. */
  requests: number | null;
};

export type BenchmarkFormValues = {
  metadata: { name: string; workspace: string };
  endpoint: string;
  dataset: string;
  levels: LevelInput[];
  /** A number input holds text while it is edited. */
  timeout_minutes: number | string;
};

export const emptyBenchmarkFormValues = (
  workspace: string,
): BenchmarkFormValues => ({
  metadata: { name: "", workspace },
  endpoint: "",
  dataset: "",
  levels: DEFAULT_CONCURRENCIES.map((concurrency) => ({
    concurrency,
    requests: null,
  })),
  timeout_minutes: DEFAULT_TIMEOUT_MINUTES,
});

export const requestsOf = ({ concurrency, requests }: LevelInput): number =>
  requests ?? Math.max(20, concurrency * 10);

export const totalRequests = (levels: LevelInput[]): number =>
  levels.reduce((total, level) => total + requestsOf(level), 0);

const highest = (levels: LevelInput[]): number =>
  Math.max(0, ...levels.map(({ concurrency }) => concurrency));

export const canAddLevel = (levels: LevelInput[]): boolean =>
  levels.length < LIMITS.levels && highest(levels) < LIMITS.concurrency;

/** Adds a level at twice the highest concurrency. */
export const withNextLevel = (levels: LevelInput[]): LevelInput[] => [
  ...levels,
  {
    concurrency: Math.min(
      LIMITS.concurrency,
      Math.max(1, Math.round(highest(levels)) * 2),
    ),
    requests: null,
  },
];

const isWholeWithin = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

type Problem = { key: string; concurrency?: number };

/** The first reason the levels cannot be sent; null when they can. */
export const levelsProblem = (levels: LevelInput[]): Problem | null => {
  if (levels.some((l) => !isWholeWithin(l.concurrency, 1, LIMITS.concurrency)))
    return { key: "benchmarks.validation.concurrency" };
  if (new Set(levels.map((l) => l.concurrency)).size < levels.length)
    return { key: "benchmarks.validation.concurrencyTwice" };
  const bad = levels.find(
    (l) => !isWholeWithin(requestsOf(l), l.concurrency, LIMITS.requests),
  );
  if (bad)
    return {
      key: "benchmarks.validation.requests",
      concurrency: bad.concurrency,
    };
  if (totalRequests(levels) > LIMITS.totalRequests)
    return { key: "benchmarks.validation.totalRequests" };
  return null;
};

export const isValidTimeout = (value: number | string): boolean =>
  value !== "" && isWholeWithin(Number(value), 1, LIMITS.timeoutMinutes);

/** The benchmark to create, its levels from low to high. */
export const toBenchmarkPayload = ({
  metadata,
  endpoint,
  dataset,
  levels,
  timeout_minutes,
}: BenchmarkFormValues) =>
  ({
    api_version: "v1",
    kind: "Benchmark",
    metadata: metadata as Benchmark["metadata"],
    spec: {
      endpoint,
      dataset,
      levels: levels
        .map(
          (level): LevelSpec => ({
            concurrency: level.concurrency,
            requests: requestsOf(level),
          }),
        )
        .sort((a, b) => a.concurrency - b.concurrency),
      level_timeout_seconds: Number(timeout_minutes) * 60,
      cancel: false,
    },
  }) satisfies Partial<Benchmark>;

/** A name from the endpoint and the time, such as `chat-1222-0930`. */
const suggestedName = (endpoint: string, now: Date): string => {
  const prefix = endpoint
    .slice(0, NAME_PREFIX_LENGTH)
    .replace(/[^a-z0-9]+$/, "");
  return `${prefix}-${dayjs(now).format("MMDD-HHmm")}`;
};

/** The name after an endpoint is picked; null keeps what the user wrote. */
export const nextName = (
  current: string,
  suggestion: string,
  endpoint: string,
  now = new Date(),
): string | null =>
  !current || current === suggestion ? suggestedName(endpoint, now) : null;

/** Text generation, as the gateway reads it: an empty task counts too. */
const generatesText = ({ spec }: BenchmarkEndpointRef): boolean =>
  !!spec.model && (!spec.model.task || spec.model.task === TEXT_GENERATION);

export const endpointOptions = (endpoints: BenchmarkEndpointRef[]) =>
  endpoints.filter(generatesText).map(({ metadata, spec }) => ({
    label: metadata.name,
    value: metadata.name,
    description: spec.model?.name,
  }));

/** The dataset to start from: the first built-in one, or else any. */
export const defaultDataset = (datasets: BenchmarkDatasetRef[]): string =>
  (
    datasets.find(({ metadata }) => metadata.name === PREFERRED_DATASET) ??
    datasets[0]
  )?.metadata.name ?? "";

export const datasetOptions = (
  datasets: BenchmarkDatasetRef[],
  describe: (summary: {
    requests: number;
    input: number;
    output: number;
  }) => string,
) =>
  datasets.map(({ metadata, status }) => {
    const summary = status?.summary;
    return {
      label: displayName(metadata),
      value: metadata.name,
      description: summary
        ? describe({
            requests: summary.requests,
            input: Math.round(summary.input_tokens.p50),
            output: Math.round(summary.output_tokens.p50),
          })
        : undefined,
    };
  });
