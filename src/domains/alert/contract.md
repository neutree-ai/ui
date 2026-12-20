# Alert contract

Backend: table `api.alerts` (migration `155_alerts`), proxy `/api/v1/alerts` (GET only). Written only by the
built-in rules in neutree-core through RPC `api.ingest_alerts` (`source = 'core:<rule>'`); there is no external
write API. Not a Kind: no metadata, spec or status. Permission `alert:read`
(`has_permission(uid, 'alert:read', workspace)`; a global alert needs a global grant).
Refine resource `alerts`: workspaced for its route `/:workspace/alerts` and the workspace picker; queries pass
`ALERTS_QUERY_META` (`workspaced: false`) because the workspace is a plain column.

## Type

`types.ts` `Alert`. All fields are server-owned and read-only.

| field | meaning |
|---|---|
| `fingerprint` | 16 hex digits; one active (firing or stale) row per fingerprint |
| `workspace` | `labels.workspace`; null for a global alert |
| `alertname`, `labels`, `annotations` | string maps. Built-in rules store only `reason`, `failures`, `last_error` (no text); `stale_message` is added while stale. Other senders may add `summary` / `description` |
| `state` | `firing` (sender keeps refreshing), `stale` (refresh stopped, state unknown, never closes by itself), `resolved` (explicit resolve; a later fire creates a new row) |
| `starts_at`, `ends_at` | while firing `ends_at` is when it goes stale unless refreshed; once resolved, the reported end |
| `last_received_at`, `stale_at`, `resolved_at` | timestamps |
| `generator_url`, `source` | link to the sender; `core:<rule>` for a built-in rule |

Resolved rows are kept 365 days. No acknowledge or silence. Built-in rules: `EndpointUnavailable` (labels
`workspace`, `endpoint`, `severity: critical`) and `GatewayUnreachable` (global, `severity: critical`).

## Roles

- State: `alertStatePhases` (`lib/alert-display.ts`): firing serious, stale notice, resolved neutral; label
  `alerts.states.<state>`, shown by `PhaseStatus` with the state as the phase.
- Duration: `formatAlertDuration` (until now for active alerts, `ends_at` for resolved; two largest units).
- Workspace: `alertWorkspaceLabel` (a null workspace reads as `alerts.values.global`).
- Severity `alertSeverity` (`labels.severity`), shown by `AlertSeverityBadge` (`Badge`: `destructive` for critical, else `secondary`; a missing severity reads as the empty value; also used by the Alert Rules page), summary `alertSummary` (`annotations.summary`, else `description`).
- Endpoint: `alertEndpoint` links `labels.endpoint` in the alert's workspace (`AlertEndpointLink`).
- Source: `alertSource` (`alerts.sources.core|other`).
- Detail fields: `alertDetailFields` (`lib/detail-fields.tsx`), shown in `AlertDetailDrawer`.

## Scenes

- List (`pages/alerts/list.tsx`; filters `useAlertListFilters` + `AlertListFilters`): permanent filters from the state choice (`?state=`, default active =
  `state=in.(firing,stale)`), the workspace (its own and the global alerts: `or=(workspace.eq.<ws>,workspace.is.null)`;
  none for all workspaces) and `?endpoint=` (`labels->>endpoint=eq.<name>`). Sorted by `starts_at` desc; search on
  `alertname`; polls with the shared list interval. Columns: state, alert name with summary (opens the drawer),
  severity, endpoint, workspace, started, duration. Route gated by `PermissionGate alert:read`.
- Drawer (`Sheet`, as other detail drawers): name, state, summary, stale notice (`Alert` warning), workspace, endpoint, severity, source, started, duration, last reported, the times
  of the state, fingerprint, source link, labels, annotations.
- Endpoint show page: `EndpointActiveAlerts` counts the endpoint's active alerts (`endpointAlertFilters`, selects
  only `id`, polls with `SUMMARY_POLL_QUERY_OPTIONS`, 15 s) and links to the list
  with `?endpoint=`; renders nothing when there are none or the user cannot read alerts.
