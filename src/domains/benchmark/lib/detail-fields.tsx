import { type DetailField, field } from "@/foundation/scene/detail-field";
import { EndpointLink } from "../components/EndpointLink";
import type {
  Benchmark,
  BenchmarkSpec,
  DatasetSnapshot,
  TargetSnapshot,
} from "../types";
import { datasetLabel } from "./benchmark";

export const benchmarkHeaderFields: DetailField<Benchmark>[] = [
  field("benchmarks.fields.endpoint", {
    render: (benchmark) => <EndpointLink benchmark={benchmark} />,
  }),
  field("benchmarks.fields.dataset", datasetLabel),
];

const joined = (...parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(" ");

/** One replica's share, such as `8 CPU, 32 GiB, 1 x NVIDIA-L20`. */
const replicaResources = ({ resources }: TargetSnapshot): string[] => {
  if (!resources) return [];
  const { cpu, memory, gpu, accelerator } = resources;
  return [
    cpu ? `${cpu} CPU` : "",
    memory ? `${memory} GiB` : "",
    gpu ? `${gpu} × ${accelerator?.product || "GPU"}` : "",
  ].filter(Boolean);
};

/** The endpoint as it was when the benchmark started. */
export const targetFields: DetailField<TargetSnapshot>[] = [
  field("common.fields.model", ({ model, model_version }) =>
    joined(model, model_version),
  ),
  field("benchmarks.fields.servedModel", ({ served_model }) => served_model),
  field("common.fields.engine", ({ engine, engine_version }) =>
    joined(engine, engine_version),
  ),
  field("common.fields.cluster", ({ cluster }) => cluster),
  field("benchmarks.fields.replicas", ({ replicas }) => replicas),
  field("benchmarks.fields.replicaResources", replicaResources),
  field("benchmarks.fields.engineArgs", ({ engine_args }) => engine_args, {
    span: 2,
  }),
];

export const snapshotDatasetFields: DetailField<DatasetSnapshot>[] = [
  field(
    "benchmarks.fields.datasetRequests",
    ({ summary }) => summary?.requests,
  ),
  field(
    "benchmarks.fields.inputMedian",
    ({ summary }) => summary?.input_tokens?.p50,
  ),
  field(
    "benchmarks.fields.outputMedian",
    ({ summary }) => summary?.output_tokens?.p50,
  ),
];

/** What was sent: read from the spec, which does not change. */
export const loadFields: DetailField<BenchmarkSpec>[] = [
  field(
    "benchmarks.fields.levelRequests",
    ({ levels }, t) =>
      levels
        .map(({ concurrency, requests }) =>
          t("benchmarks.values.levelRequests", { concurrency, requests }),
        )
        .join(t("benchmarks.values.listGap")),
    { span: 2 },
  ),
  field("benchmarks.fields.levelTimeout", ({ level_timeout_seconds }, t) =>
    level_timeout_seconds
      ? t("benchmarks.values.minutes", {
          count: Math.round((level_timeout_seconds / 60) * 10) / 10,
        })
      : null,
  ),
];
