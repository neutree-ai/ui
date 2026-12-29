# Alert contract

Backend: table `api.alerts` (migration `158_alerts`), proxy `/api/v1/alerts` (GET only). Written only by the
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
| `alertname`, `labels`, `annotations` | string maps. The rules store only `reason`, `failures`, `last_error` (no text). The text a webhook carries (`summary`, `description`, `stale_message`) exists only in the outgoing message, not on the alert |
| `state` | `firing` (sender keeps refreshing), `stale` (refresh stopped, state unknown, never closes by itself), `resolved` (explicit resolve; a later fire creates a new row) |
| `starts_at`, `ends_at` | while firing `ends_at` is when it goes stale unless refreshed; once resolved, the reported end |
| `last_received_at`, `stale_at`, `resolved_at` | timestamps |
| `generator_url`, `source` | link to the sender; `core:<rule>` for a built-in rule |

Resolved rows are kept 365 days. No acknowledge or silence. Built-in rules: `EndpointUnavailable` (labels
`workspace`, `endpoint`, `severity: critical`) and `GatewayUnreachable` (global, `severity: critical`).

## Roles

- State: `alertStatePhases` (`lib/phases.ts`): firing serious, stale notice, resolved neutral; label
  `alerts.states.<state>`, shown by `PhaseStatus` with the state as the phase.
- Duration: `formatAlertDuration` (`lib/alert-display.ts`; until now for active alerts, `ends_at` for resolved; two
  largest units). Not shared with the upload duration of Model Registry, which counts seconds and has no days.
- Workspace: `alertWorkspaceLabel` (a null workspace reads as `alerts.values.global`).
- Display names: the stored values stay raw (they are query and matching keys); the UI shows translated names and
  keeps the raw ones in the drawer's labels. State `alerts.states.<state>`; alert name `alertNameText`
  (`alerts.names.<alertname>`, else the raw name); severity `AlertSeverityBadge` (`alerts.severities.<severity>`,
  else the raw value; toned by `alertSeverityPhases`: critical serious, any other neutral; a missing severity reads as
  the empty value). Name and severity live in `foundation/alert/`, shared with the Alert Rules page. Label names appear as translated column and field headers.
- Summary and description: `alertText(alert, "summary" | "description", t)` translates `annotations.reason` with
  the server's own text, the same the webhooks send: key `alert.reason.<reason>.summary|description` in the
  `server` namespace (Foundation "Server locales"), with every label and annotation as interpolation values.
  Without such a key (text not loaded yet, failed to load, or an unknown reason) it falls back to `annotations.summary` / `description`; the summary then falls back to the alert name (`alertNameText`) and
  the description to nothing. An alert without a `reason` shows only the attached text. A resolved alert has
  no description: resolving replaces its annotations with `reason` alone. Reasons: `probe_failed` (EndpointUnavailable), `gateway_unreachable` (GatewayUnreachable).
- Endpoint: `alertEndpoint` links `labels.endpoint` in the alert's workspace (`AlertEndpointLink`).
- Source: `alertSource` (a built-in rule as `alerts.sources.core`, any other source as stored).
- Detail fields: `alertDetailFields` (`lib/detail-fields.tsx`), shown in `AlertDetailDrawer`.
- Count: `useAlertCount(filters, enabled)` (`hooks/use-alert-count.ts`): how many alerts match. It selects only `id`,
  reads only the total and polls with `SUMMARY_POLL_QUERY_OPTIONS` (15 s); 0 while loading, on an error (no
  notification) and when not enabled. Used by the endpoint page and the top bar.

## Scenes

- URL: `lib/alert-view.ts` reads and writes `?state=` (left out for the default), `?endpoint=` and `?alert=`; the
  hooks below and the endpoint page's link use it.
- List (`pages/alerts/list.tsx`; no title hint; filters `useAlertListFilters` + `AlertListFilters`, builders in `lib/alert-filters.ts`): permanent filters from the state choice (`?state=`, default active =
  `state=in.(firing,stale)`), the workspace (its own and the global alerts: `or=(workspace.eq.<ws>,workspace.is.null)`;
  none for all workspaces) and `?endpoint=` (`labels->>endpoint=eq.<name>`). Sorted by `starts_at` desc; search on
  `alertname`; polls with `SUMMARY_POLL_QUERY_OPTIONS` (15 s; the rules re-evaluate every 15 to 60 s). The table's
  first loading row also waits for the server text (`useServerLocales().isWaiting`, Table `loading`), so rows and
  summaries appear together. If the text fails, rows show with the alert name as summary and no error, and the text
  replaces it in place when a background retry succeeds. When the list fails to load, the table says `alerts.loadFailed` instead of the empty text (`Table` `errorText`). A new choice keeps the table and its search, and the current rows
  stay until the new ones arrive (see `foundation/contract.md` "Table filters"). Columns: state, alert name with summary (opens the drawer; search matches the raw alertname),
  severity, endpoint, workspace, started, duration. `ResourceTabs` above the table leads to Alert Rules and Alert Receivers. The route needs `alert:read` in the workspace scope
  (`permissionScope: "workspace"` in the resource meta, `PermissionGate scope="workspace"`; Foundation "Menu and route permissions"):
  a grant in the selected workspace, or in any listed workspace for all workspaces, as the API checks each row.
- Deep link (`useAlertDeepLink`): `?alert=<id>` (`api.alerts.id`) opens the drawer for that alert, fetched with
  `useOne` (`id=eq.<id>`) alone, so the state, workspace and endpoint filters never hide it (a resolved alert opens
  too), and polled with `SUMMARY_POLL_QUERY_OPTIONS` like the list. Clicking an alert name sets the param with the
  clicked row in the navigation state; the drawer shows that row at once and replaces it with the fetched alert when
  the first answer arrives; a failed fetch keeps what is shown. Closing the drawer removes the param (`replace`), so the URL can be shared.
  neutree-core's webhook `generatorURL` is `<console>/<workspace>/alerts?alert=<id>`, with `_all_` as the workspace
  of a global alert. An id that is not found or not readable opens nothing; a drawer that is open closes when its
  alert stops being found or readable.
- Drawer (`foundation/scene/DetailDrawer`): name, state, summary, stale notice (`Alert` warning), description (left out when empty),
  workspace, endpoint, severity, source, started, duration, last reported, the times of the state, fingerprint, source
  link, raw labels, raw annotations.
- Endpoint show page: `EndpointActiveAlerts` counts the endpoint's active alerts (`useAlertCount`,
  `endpointAlertFilters`) and links to the list with `?endpoint=`; renders nothing when there are none or the user cannot read alerts.
- Top bar (`ActiveAlertsButton`, right side, left of the activity center): a ghost icon button (`Bell`) that links to
  the alert list of the selected workspace (`_all_` when none is selected), which shows the active alerts by default.
  It counts the active alerts in the list's default scope (`useAlertCount`, `activeAlertFilters`: `stateCrudFilters("active")` and
  `workspaceCrudFilters` of the selected workspace). With a count above 0 it shows a serious badge with the count, capped as `99+`
  (`formatAlertCount`); with 0, while loading and on an error it shows no badge and no notification. Its accessible
  name (`aria-label`; no tooltip, like the other top-bar icons) is `alerts.activeCount` when there is a count, else `alerts.title`. Without `alert:read`
  in the workspace scope (`useHasWorkspacedPermission`, the check of the route its link opens) it renders nothing and
  sends no count request.

## Test ids

- List: `alert-state-filter` (the state choice; options `alert-state-filter-option` with `data-value` = the
  `STATE_FILTERS` value and `aria-pressed`), rows `alert-row` (`data-row-key` = alert `id`), `alert-name-cell`
  (`data-fingerprint`), `alert-name-link` (opens the drawer), `alert-summary`, `alert-severity` (`data-severity` = the
  raw label; also on the Alert Rules page).
- Drawer: `alert-detail-drawer`, `alert-stale-notice`.
- Endpoint show page: `endpoint-active-alerts` (`data-count`), present only while the endpoint has active alerts.
- Top bar: `active-alerts-button` (the link), `active-alerts-count` (`data-count`), present only while there are
  active alerts.
