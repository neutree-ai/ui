# Dataset contract

A dataset is a set of requests to send to a model. Its requests have a shape (input length, output length, shared
prefix, optional send time) and a text filled from a public corpus. It never holds text that users sent. The UI does
not say how the text is made.

Backend: table `api.datasets`, resource route `/api/v1/datasets` (GET, POST, PATCH), and two preview routes. Built-in
datasets are created by the control plane, one row per workspace. Others are built from the workspace's access log by a
job that the Dataset controller owns; the UI never shows that job. Refine resource `datasets`: workspaced,
`idColumnName: "metadata->name"`, unique on `(workspace, name)`. Shared mechanics: `src/foundation/contract.md`.

## Type

UI type: `src/domains/dataset/types.ts`. Nothing is secret. Only `spec.cancel` changes after create.

| path | type | required / default | owner | rule |
|---|---|---|---|---|
| `metadata.name` | string | yes | user | name rule of `RESOURCE_NAME_PATTERN`; for a built-in one, its name in the catalog |
| `metadata.display_name` | string / null | no | server for built-in ones | shown instead of the name |
| `metadata.workspace` | string | yes; current if valid | user | immutable |
| `spec.source_type` | `access-log` / `builtin` | yes; form sends `access-log` | user | `builtin` only by the control plane, 10373 |
| `spec.access_log.endpoint_type` | `endpoint` / `external-endpoint` | no | user | as the access log records it |
| `spec.access_log.endpoint` | string | no | user | endpoint name as the access log records it |
| `spec.access_log.api_key_id` | UUID | no | user | an API key of the workspace |
| `spec.access_log.model` | string | no | user | request model as the access log records it |
| `spec.access_log.start_time`, `.end_time` | RFC 3339 | yes; last 24 hours | user | start before end, 10370 |
| `spec.access_log.max_requests` | int | no; 1,000 | user | 1 to 5,000, 10370 |
| `spec.cancel` | bool | false | user | only false to true, 10372 |
| `status.phase` | see Phases | absent until the controller runs | server | user writes are refused, 10373 |
| `status.reason` | string | absent | server | see Failure reasons |
| `status.error_message` | string / null | absent | server | while building: a problem that is retried; when failed: the detail |
| `status.last_transition_time` | timestamp | absent | server | |
| `status.summary` | object / null | absent until Ready | server | see Summary |
| `status.job_id`, `.content_sha256`, `.content_size` | | | server | never shown, so not in the UI type |

A built-in dataset has no `spec.access_log`. The four filters are optional and combine; a filter that is left out
is not sent, and none means every request of the workspace in the range. Only successful requests are used (server);
the form offers no status, request ID or finish reason filter.

## Phases

`Pending` (no job yet) -> `Building` (job created, queueing included) -> `Ready` / `Failed` / `Cancelled`; the last
three are final. `Deleted` belongs to soft delete. An absent phase means the controller has not seen the row and reads
as `Pending`. Tones: Pending notice, Building outstanding, Ready positive, Failed serious,
Cancelled and Deleted neutral (`lib/phases.ts`).

### Failure reasons

`InvalidSource`, `NotConfigured`, `NoMatchingRequests`, `ContentTooLarge`, `ImageNotFound` (the registry of the cluster
does not have the image of the build job), `JobFailed`. Each has a sentence that says what happened and what to do
(`lib/failure.ts`); an unlisted reason reads as a generic failure. `Cancelled` is the reason of a cancelled dataset and
is not shown: the phase says it.

## Summary

The list and the overview read only this. Lengths are tokens, counted with one reference tokenizer, so another model
sees slightly different lengths.

- `requests`: number of requests.
- `input_tokens`, `output_tokens`: `{mean, p50, p90, max}`, shown as Mean, P50, P90 and Max. P50 is the one figure
  for the list and the headline.
- `input_histogram`, `output_histogram`: `{edges, counts}`, logarithmic bins. Bin i counts lengths in
  `[edges[i], edges[i+1])`, so there is one more edge than counts; anything else is not drawn. When every
  request has the same length (mean equals max), there is no chart for it and the headline figure reads "Input length"
  or "Output length" instead of the P50.
- `shared_prefix_ratio`: 0 to 1, or null when no request has prefix information. The part of all input that already
  appeared at the beginning of an earlier request. It is an upper bound for a cache of unlimited size, not a measured
  hit rate. Null reads as the empty value, 0 as 0%.
- `prefix_unknown_requests`: requests without prefix information. Not shown.
- `covered_start`, `covered_end`: the time the kept requests really span. `truncated`: reading stopped at
  `max_requests`, so the most recent part of the range was kept. No notice says so: requests, maximum and covered
  time show it. Absent on built-in datasets.
- `excluded_requests`: benchmark requests that were left out.

## Preview

Needs `dataset:read`; 409 unless `Ready`. Errors are `{code, message}` with the matching HTTP status. Contents never
change, so a page is cached for the session.

- `GET /datasets/:ws/:name/requests?offset=&limit=` -> `{total, items}`, `limit` at most 100.
- `GET /datasets/:ws/:name/requests/:index` -> one request with `text`, the complete text.

Item: `index` (0-based), `timestamp_ms` (milliseconds from the first request, or null), `input_tokens`,
`output_tokens`, `shared_prefix_tokens` (null without prefix information), `text_preview` (first 200 characters). A
request is sent as one user message. Text can be very long.

The request number on screen is `index + 1`. The table heads name the unit ("(tokens)") and the
cells are bare numbers; the drawer shows each length with its unit. The send time column is left out when no request of the
page has one: three of the built-in datasets and the conversations have none.

## Scenes

Text rule: no explanation of product decisions, limits, inner workings or standard terms, no
reassurance, no tooltips. What stays: input limits, error causes with the next step, cancel and delete confirmations,
and facts that change how far a result can be trusted.

- List: name (the display name only), workspace, status with the error on hover, source, requests, input and output
  length P50, shared prefix, created. Source: the "Built-in" badge; else "Access log" and every chosen filter, the kind
  before the name: "Access log · API key my-key · Endpoint chat · Request model qwen". The order is the form's
  (`sourceFilters` in `lib/dataset.ts`); no filter reads "Access log" alone. The endpoint's kind is its type, "Endpoint"
  when no type is set, and a type without a name stands alone. The API key is the access log's `ApiKeyLink`: its name,
  a link when the reader can open the key and plain text otherwise, or the empty value when the reader may not see its
  name, as the access-log table does. In the list the filters wrap and
  a long name is cut, with the full name on hover.
  Built-in datasets first, then newest first, sorted by the server; a sorted column replaces that order. Search matches `metadata->>name` or
  `metadata->>display_name` (one PostgREST `or`, `TableSearch` with several fields), so the name the user sees is
  found. Row actions: cancel (while unfinished), delete; built-in rows have none. No batch delete: the shared
  checkbox column cannot leave built-in rows out. No edit. Built-in datasets are always there, so there is no empty
  text of its own. No page hint.
- Show: header with status and source. While unfinished: the state ("Building" or "Cancelling"), the retried problem
  if any, and the requested source, polled every 3 seconds until the phase is final. Failed: reason sentence, detail,
  "Create Dataset". Cancelled: the state and "Create Dataset". Ready: tabs Overview and Requests (`?tab=requests`).
  The requests stay mounted behind the overview, so their first page is read when the page opens and the page number
  survives a tab switch.
- Source fields: the chosen filters only (endpoint type, endpoint, model, API key), then time range and maximum; when
  ready also excluded benchmark requests and covered time. The endpoint links to its kind when the type is chosen,
  otherwise it is plain text: names are unique only within a type. The type reads as the kind's name ("Endpoint",
  "External endpoint"; `foundation/ai-traces/endpoint-type.ts`), as on the access-log page. An API key without a visible name shows its id,
  as the access log's drawer does.
- Overview: for a built-in dataset one sentence of fact (`lib/intro.ts`), none for others; four headline figures;
  the source; two length charts.
- Create: name, workspace; then time range, maximum requests, API key, endpoint type, endpoint and model. The four
  filters are the access log's own (`foundation/ai-traces` `EndpointTypeFilter`, `foundation/type/SearchFilter`,
  `foundation/api-key-reference` `ApiKeyFilter`), with its labels and its option sources: endpoint and model names
  found in the window's traces (`fetchAITraceFilterOptions`, narrowed by the chosen type and API key), and the API keys
  found there whose name the user may see. The keys are not narrowed by the chosen key, and a chosen key stays chosen
  and named when the time range changes. While names load, none of the previous choice are offered. When the API key or the time range
  changes and the new names have loaded, a picked endpoint or model that is not among them returns to all
  (`unlistedNames` in `lib/dataset-form.ts`); it stays when the request fails or that list is truncated, and so does a
  name picked after the change. A backend that does not know the `api_key_id`
  parameter of filter-options ignores it and lists the names of all keys.
  A changed workspace clears endpoint, model and API key. The time range is the access-log picker
  (`foundation/role/TimeRangePicker`). "Last ..." presets move up to the moment of submit.
  Picking an endpoint without a type sets its type, because the API reads a name without a type as an endpoint;
  changing the type clears the endpoint. A type set this way returns to all types whenever its endpoint is cleared: by
  the check above, by the user, or by a changed workspace. A type the user picked stays. When the check resets the
  type, the names load again for all types and the model is checked against those.
- Cancel: PATCH of the whole `spec` with `cancel: true`; `spec` is a composite column that PostgREST replaces whole.
  `DatasetActions.tsx` gives the texts; the dialog and the request are `foundation/scene/ResourceCancel.tsx`.
  A PATCH that matches no row is an error, not a success. On a dataset that is already final the server accepts it
  without effect, and the refetch shows the phase.
- Delete: shared soft delete, without the force option: deleting never waits for the job.
- YAML import and export: not offered. A built-in dataset cannot be created and an extracted one cannot be rebuilt
  once the logs expire.

## Built-in datasets

`fixed-1k-128`, `fixed-1k-1k`, `fixed-8k-1k`, `sharegpt`, `agent-toolcall`. A name's contents never change, so
`lib/intro.ts` keeps one sentence per name; an unlisted name gets none. The API returns no description.

## Permissions

`dataset:read` list, detail and preview; `dataset:create` and `endpoint:trace-read` create; `dataset:update` cancel;
`dataset:delete` delete. The menu entry and the pages need `dataset:read` in the workspace scope
(`permissionScope: "workspace"`, `PermissionGate scope="workspace"`; Foundation "Menu and route permissions"). Reading
a dataset needs no log permission. The role editor only names the access-log permission that create needs: it is
sensitive, so nothing selects it for the user.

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
