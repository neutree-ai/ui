# Benchmark contract

A benchmark answers one question about one endpoint: how fast it is at different concurrencies, and where it starts to
slow down. It sends the requests of a dataset, one level (a concurrency) after another, from low to high.

Backend: table `api.benchmarks`, resource route `/api/v1/benchmarks` (GET, POST, PATCH). A controller runs it with a job
that the UI never shows. Refine resource `benchmarks`: workspaced, `idColumnName: "metadata->name"`, unique on
`(workspace, name)`. Shared mechanics: `src/foundation/contract.md`. The backend is not merged yet; every fact below is
from the API design unless tagged.

## Type

UI type: `src/domains/benchmark/types.ts`. Nothing is secret. Only `spec.cancel` changes after create, so there is no
edit.

| path | type | required / default | owner | rule |
|---|---|---|---|---|
| `metadata.name` | string | yes; form suggests one | user | name rule of `RESOURCE_NAME_PATTERN` |
| `metadata.workspace` | string | yes; current if valid | user | immutable |
| `spec.endpoint` | string | yes | user | name of an Endpoint in the same workspace |
| `spec.dataset` | string | yes; form picks `fixed-1k-128` | user | name of a Ready Dataset in the same workspace |
| `spec.levels[]` | array | yes; form sends 1, 8, 32, 64 | user | 1 to 10, `concurrency` strictly increasing |
| `spec.levels[].concurrency` | int | yes | user | 1 to 500 |
| `spec.levels[].requests` | int | concurrency x 10, at least 20 | user | 1 to 5,000, not below the concurrency; all levels together at most 20,000 |
| `spec.level_timeout_seconds` | int | 1,800 | user | 60 to 14,400 |
| `spec.cancel` | bool | false | user | only false to true, 10385 |
| `status.phase` | see Phases | absent until the controller runs | server | |
| `status.reason` / `.error_message` | string / null | absent | server | while unfinished, the message is a problem that is retried |
| `status.start_time` / `.completion_time` | timestamp | absent | server | not shown (decided by agent) |
| `status.target` / `.dataset` | object | absent until Running | server | snapshots taken at the start; see Snapshots |
| `status.levels[]` | array | absent until Running | server | progress and result, one per `spec.levels` |
| `status.job_id` | | | server | never shown, so not in the UI type |

The API has no default `levels`. The form always sends `requests`, because it shows the total before the user submits.

## Phases

`Pending` -> `Running` (job created, queueing and preparation included) -> `Succeeded` / `Failed` / `Cancelled`; the
last three are final. `Deleted` belongs to soft delete. An absent phase reads as `Pending` (decided by agent). Tones:
Pending notice, Running outstanding, Succeeded positive, Failed serious, Cancelled and Deleted neutral
(`lib/phases.ts`).

`Succeeded` only means that at least one level had a successful request. Levels may still have timed out or failed.

What an unfinished benchmark is doing (`lib/benchmark.ts:runStage`), used by the list chip and the progress block:
cancelling (`spec.cancel` set), preparing (no level started), running level k of n (the running level, or the next
waiting one between two levels), finishing (every level ended, phase not final yet; on screen "Processing"). The
progress block shows the stage and, while a level runs, its progress only.

### Failure reasons

`InvalidTarget`, `NotConfigured`, `DatasetUnavailable`, `RequestsTooLong`, `EndpointUnreachable`,
`NoSuccessfulRequests`, `JobFailed`. Each has a sentence that says what happened and what to do (`lib/failure.ts`); an
unlisted reason reads as a generic failure.

## Levels

- `state`: `waiting`, `running`, `completed`, `timed_out`, `failed` (no request succeeded), `incomplete` (the benchmark
  ended before this level did).
- `succeeded`, `failed`: updated while running; their sum is the number of finished requests. The success rate is
  `succeeded / (succeeded + failed)`; requests dropped by a timeout are not in it.
- `output_tokens_per_second`: on screen "Output throughput".
- `ttft_ms`: `{mean, p50, p90, p99}`, on screen TTFT.
- `tpot_ms`: same shape, on screen TPOT.
- `requests_per_second` ("Request throughput"), `input_tokens_mean`, `output_tokens_mean`, `duration_seconds` (not
  shown).
- `cache_hit_ratio`: 0 to 1, null when the engine does not report it; null shows the empty value, and the column's
  tooltip says what it means.
- `skipped_too_long`: dataset rows left out because they exceed the model's length. The same for every level, so it is
  said once (decided by agent: the largest value).
- `error`: the most frequent failure, `{status, message, count}`, or null.

Metric fields are written when a level ends, and are null when no request succeeded.

The charts show TTFT P50; the results table shows every figure, P99 included whatever the number of samples. In the
summary and the charts, times below 1 second are in milliseconds, others in seconds; the table heads TTFT and TPOT
"(ms)" and its cells are bare milliseconds, one decimal below 10 (from user). A share is never rounded to 0% or 100%
unless it is exactly that (decided by agent).

## Summary

`lib/summary.ts` turns the levels into three figures; `lib/thresholds.ts` holds the two fixed limits. A level counts
when it is `completed` and at least 99% of its requests succeeded.

- Peak throughput: the highest output throughput among the levels that count (also the list column).
- Turning point (on screen "Knee point"): the lowest concurrency that reaches 90% of the peak, shown as
  "Concurrency N". When that is the highest level that counts, throughput was still rising there (or a higher level
  went wrong), so the turning point lies at or above it: the figure reads "Concurrency ≥ N" (`risingUntil`). With no
  or one level that counts the figure is the empty value (from user: the 90% rule; decided by agent: "≥").
- TTFT P50 at the turning point; the empty value unless a turning point was found.

When a level that ran timed out, failed completely or had more than 1% failed requests, one line lists its
concurrency. The summary is shown for `Succeeded` only and is never stored.

## Snapshots

`target`: `cluster`, `model`, `model_version`, `served_model`, `engine`, `engine_version`, `engine_args` (object),
`replicas` (number), `resources` (same shape as Endpoint `spec.resources`; decided by agent, see Gaps).
`dataset`: `id`, `name`, `display_name`, `source_type`, `content_sha256`, `summary` (Dataset `status.summary` without the
histograms). The dataset is linked only when a dataset of that name still has the same `content_sha256`; otherwise
the name is plain text.

## Scenes

- List: name, workspace, status, endpoint, dataset, concurrencies, peak throughput, created. Newest first. The status
  chip shows the stage while running, and the retried problem on hover. Row actions: cancel (while unfinished),
  delete. Empty: "No benchmarks yet.". No edit, no batch delete.
- Show, unfinished: progress of the current level with "Cancel", the retried problem if any, then the levels that already
  ended as charts and table. Polled every 3 seconds until the phase is final.
- Show, `Succeeded`: summary; two charts (output throughput, TTFT P50) over the same evenly spaced concurrencies;
  "Results", one table: concurrency (fixed on the left while scrolling sideways), output throughput, request
  throughput, TTFT and TPOT (mean, P50, P90, P99 under a group head with the unit), mean input and output under
  "Mean length (tokens)", cache hit rate, success rate with the level's state and its most frequent error (fixed on
  the right, so the error stays reachable when the table scrolls); "Test conditions", closed. Figures are
  right-aligned. The row of the turning point is tinted and tagged "Knee point"; output throughput and TTFT P50, the
  two figures the summary is read from, are set heavier. The success rate of a completed level below 99% is in the
  notice tone (decided by agent).
- Show, `Failed` / `Cancelled`: the reason and the detail (failed only), "Create Benchmark", then the levels that ran.
  No summary.
- Charts: a dashed line labelled "Knee point" marks the turning point when there is one. A benchmark of one level has
  no charts: a single point says less than the table (decided by agent).
- Tooltips: only on the turning point (the rule, and what "≥" means) and the cache hit rate.
- Create: name, workspace, endpoint (with the note that the benchmark uses its compute), dataset, concurrencies;
  "Advanced settings" (closed): requests per level and timeout per level. Field notes give the limits only. The
  number of requests of all levels is shown at all times. Success opens the new benchmark.
- Cancel: as for Dataset, a PATCH of the whole `spec` with `cancel: true` (`foundation/scene/ResourceCancel.tsx`).
- Delete: shared soft delete, without the force option (decided by agent).
- YAML import and export: not offered (decided by agent).

## Create form

- Endpoint options: phase `Running` and a text generation model (task `text-generation`, or empty as the gateway reads
  it). Dataset options: phase `Ready`, with the number of requests and the median lengths.
- The name follows the endpoint (`<endpoint>-<MMDD-HHmm>`) until the user changes it (decided by agent).
- `requests` of a level follows its concurrency until the user enters a number; clearing the number restores the
  default. Concurrencies may be entered in any order and are sent sorted (decided by agent); duplicates are refused.
- The time limit is entered in minutes, 1 to 240, and sent in seconds (decided by agent).

## Permissions

`benchmark:read`, `benchmark:create`, `benchmark:update` (cancel), `benchmark:delete`. Creating also needs
`endpoint:read`, `dataset:read` and the right to call the endpoint's model. The role editor names them and selects none
of them for the user (from user).

## Error mapping

Create (`lib/benchmark-errors.ts`), shown above the form instead of a toast; a taken name (`23505`) is shown on the
name. The table is read before the name check, so a 409 of another code is never read as a taken name.

| code | text |
|---|---|
| 10380 | the settings are not valid; the hint names the field |
| 10381 | the endpoint is missing, not running, not text generation, or not readable by the user |
| 10382 | no permission to call the endpoint's model |
| 10383 | the dataset is missing, not Ready, or not readable by the user |
| 10384 | the endpoint is already being benchmarked; the hint is the name of that benchmark, shown as a link |
| 42501 | no permission to create benchmarks |

10385 and 10386 cannot come from the UI's own controls; they fall back to the server text.

## Gaps

1. The shape of `status.target.resources` is described in words only. The UI reads the shape of Endpoint
   `spec.resources`.
