# Alert Rule contract

Backend: Go route `GET /api/v1/alert-rules` (`internal/routes/alerts/rules.go`), built from `rules.Builtin()` in
`internal/alert/rules/info.go`, whose values are the rules' runtime constants. No table, no PostgREST, not a Kind.
Read-only: there is no create, edit, enable or disable. Permission `alert:read` checked with a global scope
(`has_permission(uid, 'alert:read', NULL)`). The list is every rule neutree-core can run; the API cannot tell whether
this deployment turned a rule on (the endpoint probe rule needs a gateway to probe through), so the page shows no
runtime state. Refine resource `alert_rules`: not workspaced, route `/alert-rules`, under the Alerting group.

The API returns identifiers and numbers only, no display text; the UI builds every sentence from i18n keys.

## Type

`types.ts` `AlertRule`. All fields are server-owned and read-only.

| field | meaning |
|---|---|
| `name` | rule identifier, e.g. `endpoint-unavailable` |
| `interval_seconds` | how often the rule runs |
| `params` | numbers the sentences use, e.g. `failure_threshold`; the UI ignores the ones its sentences do not use |
| `alerts[]` | each alertname the rule emits: `alertname`, `severity`, `labels` (the labels that tell one alert from another; empty = one global alert) |

## Roles

- Text (`lib/alert-rule.ts`), keyed by rule name and alertname, numbers from `params`:
  `ruleTitle` (`alert_rules.rules.<name>.title`, else the rule name), `ruleDescription`
  (`alert_rules.rules.<name>.description`, else nothing), and in `ruleAlertFields` the fire and resolve conditions
  (`alert_rules.rules.<name>.alerts.<alertname>.fire|resolve`, else the empty marker). A rule the UI has no keys for
  (a newer server) therefore shows its identifiers.
- Alert name and severity: `alertNameText` and `AlertSeverityBadge` from `domains/alert` (shared with the Alerts
  pages).
- Interval: `ruleIntervalText`: whole minutes as `alert_rules.interval.minutes`, else seconds.
- Scope: `alertScopeText`: `alert_rules.scope.global` (no labels), else one of `perOne` / `perTwo` / `perMany` by
  label count. `workspace` is dropped when `endpoint` is a label (endpoint names are unique within a workspace), so
  workspace+endpoint reads "One alert per endpoint".

## Scenes

- List (`pages/alert-rules/list.tsx`, data `useAlertRules`): `ListPage` without create, then a table framed like the
  shared list table (`scene/Table` is bound to a Refine resource list, which this route is not; the rules are few, so
  there is no search or paging). Columns: rule (title as a link, description on one truncated line), alerts (each
  alert name with its `AlertSeverityBadge`), interval ("Runs"). Clicking a row or the title opens the drawer. Loading
  skeleton, error and empty states. Route gated by `PermissionGate alert:read`. No link to the Alerts list: it has no
  alertname filter in the URL.
- Drawer (`pages/alert-rules/components/AlertRuleDetailDrawer.tsx`, beside the page because it uses `domains/alert`;
  a `Sheet` like the alert drawer): title, description, the interval (`ruleDetailFields`), then per emitted alert its
  name, severity badge and scope, and the fire and resolve conditions (`ruleAlertFields`) as `DetailFields`.

## Test ids

Rows `alert-rule-row` (`data-row-key` = rule `name`), drawer `alert-rule-detail-drawer`, severity `alert-severity`
(see the Alert contract).

## Known deviations

1. The page is listed for `alert:read` in any workspace, while the API needs a global grant, so a user with only a
   workspace grant sees the page fail to load.
