# Gateway Policies

Sources: 1.4 Gateway Policies intent API, internal/routes/gatewaypolicies/{routes,read,dto}.go,
internal/gatewaypolicy/scope.go and migrations 156/157. Callouts: #834 (358ee30b),
internal/icp/state/policy.go and internal/icp/plugins/callout/.

## Identity and permissions

The Go proxy at /api/v1/gateway_policies accepts no metadata envelope.
A scope is exactly one of:

- scope_type=global (no other keys). Check gateway_policy:read and gateway_policy:write
  with workspace null. The _all_ navigation value grants nothing and is never a filter.
- scope_type=workspace with workspace, or scope_type=route with workspace,
  target_kind (endpoint or external-endpoint) and target_name. Check the same permissions
  in that workspace. Writes require live targets. Route policies are removed with their target.

GET accepts any subset of the four scope keys and returns readable rows only.
A row is the scope plus numeric id, chain, created_at and updated_at (server timestamps).
PUT takes the scope and complete nonempty chain and returns the saved row.
Saving an empty chain uses idempotent DELETE with scope in the query (204),
since PUT rejects it with GATEWAY_POLICY_EMPTY_CHAIN. Proxy failures carry code/message.
Keep the draft on write failure.

## Chain and validation

GET always returns four ordered arrays without a per-stage item limit. An absent scope starts
with four empty arrays. PUT sends all four arrays. IDs match `^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$`
and are unique per stage across all types. Fail mode is explicitly open or close on save.

## Official policies

Only id, builtin, fail_mode and config go on the wire. Header Modifier defaults open,
all other policies default closed. Only Request accepts Header Modifier and System Prompt.

- header_modifier stores 1–8 ordered headers. Names are HTTP tokens of 1–128 bytes, unique
  ignoring case. Protected names are authorization, proxy-authorization, host, cookie,
  set-cookie, x-api-key, apikey, kong-apikey, connection, proxy-connection, proxy-authenticate,
  transfer-encoding, te, trailer, upgrade, keep-alive, forwarded and x-request-id. Protected
  prefixes are content-, x-forwarded-, x-neutree-internal- and x-consumer-. Values are HTTP
  field values of 0–8192 bytes. Empty sets an empty value.
- system_prompt stores a nonblank prefix verbatim (1–4096 UTF-8 bytes).
- content_guardrail requires keywords or PII types. Keywords are 1–32 unique case-sensitive
  nonblank literals (1–64 UTF-8 bytes), action deny (initial) or audit. Only deny uses a
  nonblank 1–512 byte message. Blank uses the backend default "request blocked by content guardrail".
  PII types are a nonempty subset of email, credit_card, cn_phone and cn_id_card, action mask (initial) or audit.
  Disabled groups and their actions are omitted. Output denial stops remaining SSE chunks and
  records audit tags. Already sent tokens stay visible.
- Input (initial) means request, output means both response and response_stream, both uses
  all three. Direction comes only from stage membership. Within a scope (id, builtin) identifies
  one policy with linked executions in its stages. Creating another with the same identity,
  even in disjoint stages, is forbidden. Apply validates all target stages, applies identical
  settings at each selected position and removes obsolete placements atomically.
  Remove affects every placement. Ordering is independent in each stage.

## Custom HTTP callouts

A callout has no builtin. Its stage is fixed after creation. New callouts start on Request or the chosen insertion stage and can change
stage in the form. A single draft retains hidden values. Both validation and submission use
only applicable fields (stage default for incompatible input, inspection only for output,
window settings only for streaming). Incompatible mutations stay visible and must be
unchecked or made valid. Show timeout errors even before submit. Check names against
the selected stage. Stage radio cards remain visible while saving and become a static diagram
on edit. Each stage remembers its draft position. Only the final stage receives the callout. Optional params is a JSON object
of at most 16384 serialized UTF-8 bytes. Blank omits it, {} is explicit. Advanced holds
all numeric limits, including timeout and streaming settings.

Scopes run global, workspace, route;
deny stops processing. Input defaults and permitted mutations:

| Stage | Input | Mutations besides audit_tags |
|---|---|---|
| ingress | metadata | set_headers |
| request | metadata or conversation | set_headers, model; messages and system_prompt_prefix require conversation |
| response | conversation | text |
| response_stream | conversation | text |

The output stages are alternatives (non-stream HTTP 200 or SSE). Only output exposes
inspect_blocks (text, thinking, tool_use). Missing or empty lists display Text without
writing it back. Edits start from the displayed selection and must keep at least one block.
Changing input leaves incompatible selections
visible until explicitly unchecked. Option names and audit keys are nonblank, at most
64 UTF-8 bytes and contain no CR/LF.

The editor shows Payload Scope (input) only for request, where both choices are available.

- Required url: HTTP(S), host, no userinfo, query, fragment or unspecified IP.
- `credential` is an optional write-only HTTP header value. It is never returned by GET.
  When non-empty it is at most 8192 UTF-8 bytes, not whitespace-only, and every byte is
  allowed by RFC 7230 field-value rules (0x20–0x7E, tab, or >= 0x80).
  GET and PUT responses expose only the optional read-only boolean `has_credential`.
  PUT sends a new `credential` or the write-only flag `clear_credential: true` to remove
  it (both together return 400). Omit empty values and false flags. Without a clear,
  an omitted or empty credential preserves the stored value only for the same
  (stage, id, url), including after reordering.
- Show a password field, with Clear and Undo for stored credentials. Typing cancels a
  pending clear. Warn on Name or Service URL changes unless replacing or clearing.
  Advanced `credential_header` defaults to Authorization and, when non-empty, must be
  an RFC 7230 header name token. required_revision is optional. requires_principal=true
  is rejected.
- Empty input and on_oversize select stage default and reject respectively.
  Alternatives for the latter two are open and truncate.
- Integers: timeout_ms 0–10000 (stream 0–5000), max_inflight 0–128, max_request_bytes
  0–262144. Zero timeout selects 500 ms (stream 300 ms). At most 16 forward_headers,
  8 write_headers and 8 allowed_audit_tag_keys.
- Only streaming exposes window_bytes 0 or 4–16384, window_max_wait_ms 0 or 10–2000,
  holdback_bytes and context_tail_bytes 0–4096, max_buffer_bytes 0–262144.
  Zero window size/wait select 512 bytes/250 ms.

## Scenes and reopen

All workspaces displays the Global Policies chain directly. Workspace and endpoint policy
summaries are managed from the selected workspace's Endpoint Policies tab.
Each stage runs Global -> Workspace -> Endpoint. Show the source on every node. Prepend
readable parents as read-only nodes. Report missing permission, loading or failure
separately from an empty parent. Only the current scope contributes to saved arrays or insertion
indices. Within a workspace, keep Workspace Policies and Endpoint Policies in separate tabs.
Endpoint Policies is a configured-endpoint list that drills into one endpoint chain with an explicit
back path. The grouped target picker is used only when a concrete endpoint must be selected.
The overview links to each configured endpoint and shows its deduplicated direct policies.
Filter by endpoint name or kind, policy ID, type or displayed summary before paging 10 endpoints
at a time. Reset to page one on search and clamp the page when results shrink.

Add Policy from Workspace Policies or the endpoint overview starts with neither scope selected.
Enable type selection and saving only for an explicit workspace choice (all endpoints) or a
specific, selected endpoint. Keep the scope radios and endpoint picker in the form. Changing
target preserves the draft, resets positions and recomputes suggested IDs and validation
against the new chain. Preserve manually entered IDs. Back returns to type selection with the
chosen target. Save opens the destination chain.
On a specific endpoint, title the chain by endpoint kind and name and add directly to that
endpoint. Global creation, endpoint creation from its chain, inline insertion, empty-chain
shortcuts and edits show a fixed scope badge. Show onboarding or the read-only empty state
only when neither local nor inherited policies are visible.

The editor shows one vertical execution chain. Hide unused input stages and absent output.
Separate inputs and outputs with model inference. Merge outputs only when every visible scope
has identical ordered linked guardrails in both branches. A callout always splits the branches,
even with matching IDs. The layout follows this merge rule automatically. Moving in a combined
lane updates both arrays. Otherwise movement is stage-local. Highlight linked placements
within a scope together. Editing or removing any placement affects the whole policy.
Scope counts and endpoint previews count each logical policy once.
In built-in policy forms, core business fields come before Failure Mode, headers are plain text with visible column
labels and validation on blur. Prompt bytes and header and keyword rows have counters.
Keywords support row insertion by Enter or button, removal, multiline paste and per-row errors. Policy cards preview safe business details, including
header names and the first line of a system prompt, without showing header values.
Mini chains appear only for target stages with other policies in this scope. New placements
default to last and retained placements keep their original index, including on rename. An insertion point overrides the new default only in the chosen lane. A combined output insertion sets both guardrail positions or prompts for one callout stage. A single output insertion still creates both guardrail placements, defaulting the other to last. Move via arrows or a peer node. A guardrail shares one output selector only when
the two ordered lists of other IDs and starting positions match and insertion did not target one branch. Parent scopes run first.
Separate guardrail output positions branch side by side after model inference. A branch
without peers has no movement controls. Callouts show only their selected stage.
When other system prompts exist, explain that each prepends its prefix, so later prompts appear first.
Position changes save with the settings in one chain PUT. Adding, editing, or confirming removal
saves immediately via PUT/DELETE. Closing a form discards its unsaved local draft. Inline ordering locks other mutations and scope/target changes until Save Order, Cancel or restoration of the original order. Failed saves keep the draft.
New built-in policies prefill a readable collision-free ID (e.g. `content-guardrail-1`).

GET /effective?workspace=…&kind=…&name=… uses endpoint:read or external_endpoint:read
independently of policy access. Each of the four stages in stages holds an array of
{scope, count} for nonempty scopes. Both endpoint kinds group active policies by execution scope
(Global -> Workspace -> Route), showing deduplicated logical policy cards (id, type, timing,
business summary, failure mode) when readable and authoritative `/effective` stage counts when
restricted, loading, errored, or unavailable. A failed detail request keeps the `/effective` count
visible and offers a scope-local retry. Check global and workspace read separately before fetching
details. Workspace readers get the target management link. No policy writes through endpoint forms.
