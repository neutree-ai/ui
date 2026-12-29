# AI Traces contract

Backend: `logs.AITrace`, `AITraceListResponse`, `AITraceFilterOptions` (`internal/routes/logs/ai_trace.go`);
`RegisterAITraceRoutes` serves GET `/api/v1/ai-traces/:workspace` plus detail, stats, filter-options and export
routes. `traceStore` (`internal/routes/logs/trace_store.go`) queries VictoriaLogs `/select/logsql/query`;
there is no PostgREST table, view, RPC or resource write. Backend: `origin/main@062192f6`.
Permissions: `endpoint:trace-read` or `external_endpoint:trace-read` (`060`, `061`). `requireTracePermission`
restricts single-permission readers to that type. `resolveAllWorkspacesTraceScope` unions permitted scopes for
`_all_`; global grants include retained traces from deleted workspaces.

## Type

UI: `src/foundation/ai-traces/ai-traces.ts:AITrace`. All fields are server-owned/read-only, without a resource envelope.
Required means serialized, not validated at ingestion. `decodeVLRecord` omits empty strings and preserves zero counts.
No masked fields or secret writes; bodies return as stored.

| path | type | required/default | backend rule |
|---|---|---|---|
| `request_id` | string | required; empty | `decodeVLRecord`; detail lookup key |
| `time` | timestamp string | required; current UTC if missing | VictoriaLogs `_time` |
| `workspace` | string | required; empty | permission scope |
| `endpoint_name`, `endpoint_type` | strings | required; empty | captured endpoint identity |
| `response_status` | integer | required; zero | invalid numeric text becomes zero |
| `stream` | boolean | required; false | stored literal true only |
| `api_key_id` | UUID string | optional | captured key identity |
| `request_uri`, `user_agent` | strings | optional | captured request metadata |
| `request_model`, `response_model` | strings | optional | distinct captured model names |
| `upstream`, `upstream_model` | strings | optional | selected routing target |
| `prompt_tokens`, `completion_tokens`, `total_tokens` | integers | optional | provider-reported exact counts only; `total_tokens` omitted on `provider_partial`; all three omitted on `gateway_estimate` and `unsettled` |
| `estimated_prompt_tokens`, `estimated_completion_tokens`, `estimated_total_tokens` | integers | optional | gateway character-based operational estimates when final provider usage is absent and output bytes > 0 |
| `usage_source` | string | optional | `provider_final`, `provider_partial`, `gateway_estimate`, or `unsettled` |
| `stream_state` | string | optional | `completed`, `downstream_interrupted`, `upstream_incomplete`, `gateway_failed`, or `incomplete_unknown`; omitted on non-streaming requests and pre-commit `4xx` business rejections |
| `termination_signal` | string | optional | protocol or transport stream end signal (`done`, `message_stop`, `response_completed`, `response_incomplete`, `downstream_cancelled`, `downstream_write_error`, `provider_error`, `upstream_eof`, `upstream_timeout`, `connect_error`, `gateway_error`, `unknown`) |
| `message_id` | string | optional | upstream response body identifier (`id`) |
| `provider_request_id` | string | optional | upstream response header request identifier (`X-Request-Id` / `Request-Id`) |
| `duration_ms` | integer milliseconds | optional | float text truncated to integer |
| `finish_reason` | string | optional | captured response value |
| `request_body`, `response_body` | strings | optional; detail only in UI | `traceStore.Get`; chunk reassembly |
| `body_truncated`, `body_incomplete` | booleans | optional; false | absent from UI type; deviation 1 |

`traceStore.baseQuery` excludes internal records; `Get` selects the newest scoped request id without a window.
`reassembleBodies` returns a prefix with body_incomplete for lost chunks; body_truncated marks ingestion truncation.

## Roles

- Time: `Timestamp`, explicit `YYYY-MM-DD HH:mm:ss`, in list and drawer; absolute time.
- Stream outcome (`src/domains/ai-traces/lib/trace-display.ts:describeStreamState`, `status.tsx:StreamOutcomeBadge`):
  when `stream_state` is non-empty and not `completed`, a toned chip (`STATUS_TONE` `notice` for
  `downstream_interrupted` and `incomplete_unknown`; `serious` for `upstream_incomplete` and `gateway_failed`) renders
  next to HTTP `StatusBadge` in both list and detail so post-commit interrupted HTTP `200` streams do not read as plain
  `200 OK`. Detail `MetaGrid` also shows the translated `stream_state` label (`completed` included, `EmptyValue` when
  absent). Unknown future values render raw with `notice` tone.
- Tokens and usage source (`describeTraceTokenCell`, `describeTraceTokenDetail`, `status.tsx:TraceUsageBadge`):
  - `provider_final` or absent `usage_source`: exact `formatTokens(total_tokens)` in list (`EmptyValue` when absent)
    and browser-locale grouped exact `prompt` / `completion` / `total` in detail.
  - `provider_partial`: sum of present exact parts `(prompt_tokens ?? 0) + (completion_tokens ?? 0)` (`EmptyValue`
    when neither is present) plus `Partial` (`notice`) chip in list; exact parts (`EmptyValue` for unknown parts) plus
    `Partial` chip in detail, with any `estimated_*` counts shown only on a separate operational-reference line.
  - `gateway_estimate`: `~` + `formatTokens(estimated_total_tokens)` (`EmptyValue` when absent) plus `Est.` (`neutral`)
    chip in list; `~`-prefixed estimated breakdown (`EmptyValue` for missing parts) plus `Estimated` chip and a
    non-billed operational note in detail.
  - `unsettled`: `Unsettled` (`notice`) chip in list and detail (with pending-settlement note in detail), separating
    unsettled metered calls from unmetered `4xx` rejections (`EmptyValue`).
  Formatting tests: `src/foundation/role/unit.test.ts`, `src/domains/ai-traces/lib/trace-display.test.ts`.
- Duration: `list.tsx:formatDuration` divides milliseconds by 1000, two decimals and ` s`; missing uses `EmptyValue`.
- Throughput (`formatTraceThroughput`): divides completion tokens by total request seconds to one decimal (header owns
  `Tok/s`) only when `usage_source === "provider_final"` (or legacy rows with absent `usage_source` and absent or
  `completed` `stream_state`), `completion_tokens != null`, and `duration_ms > 0`; otherwise `EmptyValue` (zero tokens
  with positive duration shows `0.0`).
- HTTP status: `status.tsx:StatusBadge`, `statusDescription`, `statusShortLabel`; tests in `status.test.ts`.
  Zero shows `EmptyValue`; other codes remain numeric.
- Signals and correlation IDs in detail: `finish_reason` and `termination_signal` render in monospace (`EmptyValue`
  when absent); `message_id` and `provider_request_id` rows render in `MetaGrid` when non-empty as monospace values
  with a clipboard copy action (`useCopyToClipboard`).
- Empty strings and missing counts use `EmptyValue` (`-`); missing endpoint type is blank. Stream shows On or Off.
- An endpoint type reads as the kind's name, "Endpoint" or "External endpoint", in the filter, the endpoint
  suggestions, the table and the drawer (`src/foundation/ai-traces/endpoint-type.ts`); an unknown type as recorded.
- App: `userAgentToApp` maps known SDKs/clients, otherwise leading token or first 24 characters.
- Keys: `ApiKeyLabel`, display name with technical name and description under it, or technical name alone; the filter
  lists the same label and shows the name alone when closed; unresolved list keys show empty, drawer retains UUID.
- Bodies: `parseConversation` / `formatBody` in `TraceDetailDrawer`; presentation tests beside the drawer.

## Scenes

- List (`src/pages/ai-traces/list.tsx:AITracesList`): time, workspace in All, endpoint/type, app, model, routing target,
  HTTP status, key, tokens, throughput, duration, finish reason. Model prefers request then response.
- Query: route workspace enables reads; URL api_key_id initializes once, other filters stay local.
- Time range (`src/foundation/role/time-window.ts`): the window is a local start/end at minute precision, sent
  as UTC ISO. Presets: last 15 minutes, 1, 6 and 24 hours end at the exact moment of choosing; last 7 and 30 days
  cover whole days through the end of today. Initial window is the 7-day preset. A backwards start/end is swapped.
  Refresh moves only a preset window; otherwise it refetches list, stats and options. No polling or batch actions.
- Paging: `fetchAITraces` sends limit 50 and subsequent `before` from `next_before`; pages are concatenated unchanged.
  No offset, total or client sort. `traceStore.List` always sorts `_time` descending.
- Show (`TraceDetailDrawer`): row metadata plus lazily fetched bodies by the row's actual workspace/request id,
  including from All workspaces. Links use technical identities; no standalone show route.
- Stats (`TraceStatsChart`): unfiltered only, same workspace/start/end as the list. `statsWindow` expands to UTC days,
  caps at 90 buckets and counts through the following midnight.
- Suggestions: `fetchAITraceFilterOptions` / `handleAITraceFilterOptions` apply workspace/start/end/endpoint_type only;
  options include retained traces.
- Export (`TraceExportButton`): same seven filters and time window as list, plus csv/jsonl; no list limit or cursor.
  `handleExportAITraces` exports metadata only, newest first, maximum 100000 rows; CSV includes a UTF-8 BOM.
- Create/Edit/Delete/YAML: no UI or trace write routes. Log forwarding opens Log Sink management; its contract is
  `src/domains/log-sink/contract.md`. No submit transform applies.

## Query contract

`AITraceFilterParams` is shared by list/export. `toSearch` omits undefined/empty strings and URL-encodes values; no
body or sort is sent. `traceListQuery` trims inputs; `traceFilters.clauses` applies exact matches, case-sensitive.

| parameter | page value | server application |
|---|---|---|
| workspace path | route workspace or `_all_` | permission scope from `traceScopeClause` |
| `endpoint_name` | selected or typed full name | exact endpoint_name |
| `endpoint_type` | endpoint or external-endpoint | exact endpoint_type; intersects permission scope |
| `status` | selected numeric string | exact response_status; no status-class expansion |
| `stream_state` | completed, downstream_interrupted, upstream_incomplete, gateway_failed, incomplete_unknown | exact stream_state |
| `model` | selected or typed full name | exact request_model or response_model |
| `api_key_id` | selected UUID or URL initial value | exact api_key_id |
| `finish_reason` | stop, length, tool_calls, content_filter, error | exact finish_reason |
| `start`, `end` | local minute or day bounds, or a preset's instants, serialized to UTC ISO | VictoriaLogs start/end parameters |
| `limit` | 50 | integer 1 through 500; otherwise default 50 |
| `before` | previous next_before | replaces end; forwarded without timestamp adjustment |
| `request_id`, `request_model`, `upstream`, `upstream_model` | API helper only; no page input | exact corresponding fields |

`timeWindow.params` forwards bounds without validation. Backend include_body=true is capped at 50 and unused here.
`traceStore.FilterOptions` unions model fields and sorts options. Endpoint picks send only name; type stays separate.

## Descriptions

Labels use `ai_traces.*`; captured names remain untranslated.
The endpoint, model and API key filters are `foundation/type/SearchFilter` (see `src/foundation/contract.md`).
Endpoint and model also accept a trimmed typed name (`allowTyped`), since traces outlive what they name.
`ApiKeyFilter` (`src/foundation/api-key-reference/`) picks a key by UUID from the workspace's loaded keys; what its
search matches is the api-key contract's search rule. It takes no free text. A selected UUID that is not listed
(deleted key, URL value) stays listed. These filters and `EndpointTypeFilter` (`src/foundation/ai-traces/`) are shared
with the dataset create form.
`parseStatusCode` accepts three digits from 100 through 599 after trimming; backend exact matching has no range check.
Suggestions include gateway 499/504. No other client validation. Failed suggestions leave
free typing available.

## Overrides

- Dedicated cursor table has no offset/total; reason otherwise unknown. Aggregate workspace column disambiguates rows.
- HTTP badges use existing Badge variants rather than STATUS_TONE; substituting it would change presentation.

## Error mapping

`requestError` reads JSON `error`, falls back to statusText and produces `AITraceRequestError` with HTTP status.
`isAITraceForbidden` recognizes its 403; list shows `ai_traces.forbidden` without retries. Other failures retry up to
three times and show the message above the table.
Drawer failures appear inline; export failures use `ai_traces.export.failed` toast plus the error message.
`requireTracePermission`: 401 unauthenticated, 403 forbidden, 500 permission failure. `requireTraceStore`: 503
unconfigured. Store errors: 502; `handleGetAITrace`: 404 absent trace. JSON error strings have no field mapping.

## Known deviations

1. Partial bodies have no warning. UI: `src/foundation/ai-traces/ai-traces.ts:AITrace` omits both body flags and
   `src/pages/ai-traces/components/TraceDetailDrawer.tsx:TraceDetailDrawer` reads only the bodies.
   API: `AITrace.BodyTruncated` and `traceStore.reassembleBodies` expose truncation and missing chunks.
   Users can mistake a retained body prefix for the complete request or response. Ticket: TBD
2. List paging assumes a strictly older cursor. UI: `src/pages/ai-traces/list.tsx:AITracesList` forwards next_before
   and flattens pages without deduplication. API: `traceListQuery` forwards before unchanged as end;
   `tracePager.next` explicitly handles an inclusive boundary, deduplicates and detects a stuck timestamp.
   Users can see repeated boundary rows or repeatedly load the same full timestamp page. Ticket: TBD
3. Chart counts can exceed the list window.
   UI: `src/pages/ai-traces/components/TraceStatsChart.tsx:TraceStatsChart`
   and `src/pages/ai-traces/list.tsx:AITracesList` send the same minute or day bounds.
   API: `statsWindow` and `handleAITraceStats` expand those instants to complete UTC days; `traceStore.List` forwards
   the original bounds. For a window shorter than whole UTC days, users can see a chart total that includes requests
   outside the list window.
   Ticket: TBD

## Open points

No live store/ingestion/permission test. Inclusive bounds follow `tracePager.next`; deployed bounds, equal-time
ordering, retention, body redaction and request-id uniqueness at ingestion remain unverified.
