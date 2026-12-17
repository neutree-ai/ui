# Gateway Policies

Sources: neutree #841 (fe4faf68), internal/routes/gatewaypolicies/{routes,read,dto}.go,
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

Each optional stage holds up to four ordered items. Scopes run global, workspace, route;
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

- Required id (Name): unique within stage, 1–64 UTF-8 bytes, no outer whitespace, controls, / or #.
  Required url: HTTP(S), host, no userinfo, query, fragment or unspecified IP.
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
- Empty input, fail_mode and on_oversize select stage default, close and reject respectively.
  Alternatives for the latter two are open and truncate.
- Integers: timeout_ms 0–10000 (stream 0–5000), max_inflight 0–128, max_request_bytes
  0–262144. Zero timeout selects 500 ms (stream 300 ms). At most 16 forward_headers,
  8 write_headers and 8 allowed_audit_tag_keys.
- Only streaming exposes window_bytes 0 or 4–16384, window_max_wait_ms 0 or 10–2000,
  holdback_bytes and context_tail_bytes 0–4096, max_buffer_bytes 0–262144.
  Zero window size/wait select 512 bytes/250 ms.

## Scenes and reopen

All workspaces shows global and filterable links to visible overrides. A workspace shows
read-only inherited global counts when readable and edits either workspace or a route
selected by kind and name in the URL. Each scope owns its draft. Apply changes one item,
preserving untouched properties (including unknown keys and omitted defaults), Save replaces
one scope and Cancel discards its draft. Reorder only within a stage.

GET /effective?workspace=…&kind=…&name=… uses endpoint:read or external_endpoint:read
independently of policy access. Each of the four stages in stages holds an array of
{scope, count} for nonempty scopes. Endpoint details show counts and a management link
for policy readers. No policy writes through endpoint forms.
