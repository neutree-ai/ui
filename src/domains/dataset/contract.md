# Dataset contract

A dataset is a set of requests to send to a model. Its requests have a shape (input length, output length, shared
prefix, optional send time) and a text filled from a public corpus. It never holds text that users sent.

Backend: table `api.datasets`, resource route `/api/v1/datasets` (GET, POST, PATCH), and two preview routes. Built-in
datasets are created by the control plane, one row per workspace. Others are built from an endpoint's access log by a
job that the Dataset controller owns; the UI never shows that job. Refine resource `datasets`: workspaced,
`idColumnName: "metadata->name"`, unique on `(workspace, name)`. Shared mechanics: `src/foundation/contract.md`.
The backend is not merged yet; every fact below is from the API design unless tagged.

## Type

UI type: `src/domains/dataset/types.ts`. Nothing is secret. Only `spec.cancel` changes after create.

| path | type | required / default | owner | rule |
|---|---|---|---|---|
| `metadata.name` | string | yes | user | name rule of `RESOURCE_NAME_PATTERN`; for a built-in one, its name in the catalog |
| `metadata.display_name` | string / null | no | server for built-in ones | shown instead of the name (from user) |
| `metadata.workspace` | string | yes; current if valid | user | immutable |
| `spec.source_type` | `access-log` / `builtin` | yes; form sends `access-log` | user | `builtin` only by the control plane, 10373 |
| `spec.access_log.endpoint` | string | yes | user | name of an Endpoint in the same workspace; external endpoints are not supported |
| `spec.access_log.start_time`, `.end_time` | RFC 3339 | yes; last hour | user | start before end, 10370 |
| `spec.access_log.max_requests` | int | no; 1,000 | user | 1 to 5,000, 10370 |
| `spec.cancel` | bool | false | user | only false to true, 10372 |
| `status.phase` | see Phases | absent until the controller runs | server | user writes are refused, 10373 |
| `status.reason` | string | absent | server | see Failure reasons |
| `status.error_message` | string / null | absent | server | while building: a problem that is retried; when failed: the detail |
| `status.last_transition_time` | timestamp | absent | server | |
| `status.summary` | object / null | absent until Ready | server | see Summary |
| `status.job_id`, `.content_sha256`, `.content_size` | | | server | never shown, so not in the UI type |

A built-in dataset has no `spec.access_log`.

## Phases

`Pending` (no job yet) -> `Building` (job created, queueing included) -> `Ready` / `Failed` / `Cancelled`; the last
three are final. `Deleted` belongs to soft delete. An absent phase means the controller has not seen the row and reads
as `Pending` (decided by agent). Tones: Pending notice, Building outstanding, Ready positive, Failed serious,
Cancelled and Deleted neutral (`lib/phases.ts`).

### Failure reasons

`InvalidSource`, `NotConfigured`, `NoMatchingRequests`, `ContentTooLarge`, `JobFailed`. Each has a sentence that says
what happened and what to do (`lib/failure.ts`); an unlisted reason reads as a generic failure. `Cancelled` is the
reason of a cancelled dataset and is not shown: the phase says it.

## Summary

The list and the overview read only this. Lengths are tokens, counted with one reference tokenizer, so another model
sees slightly different lengths.

- `requests`: number of requests.
- `input_tokens`, `output_tokens`: `{mean, p50, p90, max}`. Shown as average, "half are within", "90% are within" and
  longest. The median is the one figure for the list and the headline.
- `input_histogram`, `output_histogram`: `{edges, counts}`, logarithmic bins. Bin i counts lengths in
  `[edges[i], edges[i+1])`, so there is one more edge than counts; anything else is not drawn. When every
  request has the same length (mean equals max), a sentence replaces the chart.
- `shared_prefix_ratio`: 0 to 1, or null when no request has prefix information. The part of all input that already
  appeared at the beginning of an earlier request. It is an upper bound for a cache of unlimited size, not a measured
  hit rate. Null reads as "Unknown", 0 as 0%.
- `prefix_unknown_requests`: requests without prefix information. Above 0 the ratio may be too low, and the overview
  says so; when the ratio is null the overview says it cannot be calculated.
- `covered_start`, `covered_end`: the time the kept requests really span. `truncated`: reading stopped at
  `max_requests`, so the most recent part of the range was kept. Absent on built-in datasets.
- `excluded_requests`: benchmark requests that were left out.

## Preview

Needs `dataset:read`; 409 unless `Ready`. Errors are `{code, message}` with the matching HTTP status. Contents never
change, so a page is cached for the session.

- `GET /datasets/:ws/:name/requests?offset=&limit=` -> `{total, items}`, `limit` at most 100.
- `GET /datasets/:ws/:name/requests/:index` -> one request with `text`, the complete text.

Item: `index` (0-based), `timestamp_ms` (milliseconds from the first request, or null), `input_tokens`,
`output_tokens`, `shared_prefix_tokens` (null without prefix information), `text_preview` (first 200 characters). A
request is sent as one user message. Text can be very long.

The request number on screen is `index + 1` (decided by agent). The send time column is left out when no request of the
page has one (decided by agent): three of the built-in datasets and the conversations have none.

## Scenes

- List: name (display name, with the technical name under it when they differ, because search matches the name),
  workspace, status with the error on hover, source, requests, median input and output length, shared prefix, created.
  Built-in datasets first, then newest first, sorted by the server; a sorted column replaces that order. Search `metadata->>name`. Row actions: cancel (while unfinished), delete; built-in rows have none.
  No batch delete: the shared checkbox column cannot leave built-in rows out. No edit. Built-in datasets are always
  there, so there is no empty text of its own.
- Show: header with status and source. While unfinished: progress, the retried problem if any, and the requested source,
  polled every 3 seconds until the phase is final. With `cancel` set it says that building is being stopped. Failed: reason sentence, detail, "New dataset". Cancelled: a note and
  "New dataset". Ready: tabs Overview and Requests (`?tab=requests`).
- Overview: what the dataset is, in one sentence; four headline figures; the source; two length charts.
- Create: name, workspace, endpoint, time range, maximum requests, and a note on what is kept. The time range is the
  access-log picker (`foundation/role/TimeRangePicker`). "Last ..." presets move up to the moment of submit.
- Cancel: PATCH of the whole `spec` with `cancel: true`; `spec` is a composite column that PostgREST replaces whole.
  A PATCH that matches no row is an error, not a success. On a dataset that is already final the server accepts it
  without effect, and the refetch shows the phase.
- Delete: shared soft delete, without the force option: deleting never waits for the job (decided by agent).
- YAML import and export: not offered. A built-in dataset cannot be created and an extracted one cannot be rebuilt
  once the logs expire (decided by agent).

## Built-in datasets

`fixed-1k-128`, `fixed-1k-1k`, `fixed-8k-1k`, `sharegpt`, `agent-toolcall`. A name's contents never change, so
`lib/intro.ts` keeps one sentence per name; an unlisted name gets a general sentence. The API returns no description.

## Permissions

`dataset:read` list, detail and preview; `dataset:create` and `endpoint:trace-read` create; `dataset:update` cancel;
`dataset:delete` delete. Reading a dataset needs no log permission. The role editor only names the access-log permission
that create needs: it is sensitive, so nothing selects it for the user (from user).

## Error mapping

Create (`lib/dataset-errors.ts`), shown above the form instead of a toast; a taken name (`23505`) is shown on the name.

| code | text |
|---|---|
| 10370 | the time range or the maximum is not valid |
| 10371 | names the missing access-log permission |
| 42501 | no permission to create datasets |

10372 and 10373 cannot come from the UI's own controls; they fall back to the server text.

## Gaps

1. The API serves neither the description nor the source and license of a built-in dataset.
