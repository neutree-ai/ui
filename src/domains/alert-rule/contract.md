# Alert Rule contract

Backend: Go route `GET /api/v1/alert-rules` (`RegisterRuleRoutes`, `internal/routes/alerts/rules.go`), built from
`rules.Builtin()` in `internal/alert/rules`. No table, no PostgREST, not a Kind. Read-only: there is no create, edit,
enable or disable. Permission `alert:read` checked with a global scope (`has_permission(uid, 'alert:read', NULL)`).
The list is every rule neutree-core can run; the API cannot tell whether this deployment turned a rule on (the
endpoint probe rule needs a gateway to probe through), so the page shows no runtime state.
Refine resource `alert_rules`: not workspaced, route `/alert-rules`, under the Alerting group.

## Type

`types.ts` `AlertRule`. All fields are server-owned and read-only.

| field | meaning |
|---|---|
| `name` | rule name, e.g. `endpoint-unavailable` |
| `source` | `core:<name>`, the `source` of the alerts the rule writes (see the Alert contract) |
| `description` | English text from the server |
| `interval_seconds` | how often the rule runs |
| `alerts[]` | each alertname the rule emits: `alertname`, `severity`, `labels` (the labels that tell one alert from another; empty = one global alert), `fire_condition`, `resolve_condition` (English text from the server, numbers taken from the rule's own constants) |

## Roles

- Interval: `ruleIntervalText` (`lib/alert-rule.ts`): whole minutes as `alert_rules.interval.minutes`, else seconds.
- Scope: `alertScopeText`: `alert_rules.scope.global` (no labels), else one of `perOne` / `perTwo` / `perMany` by label count. `workspace` is dropped when `endpoint` is a label (endpoint names are unique within a workspace), so workspace+endpoint reads "One alert per endpoint".
- Conditions: `ruleAlertFields` lists an emitted alert's fire and resolve conditions as `DetailFields` items.

## Scenes

- List (`pages/alert-rules/list.tsx`, data `useAlertRules`): `ListPage` without create, then one framed `Section`
  per rule (the shared `scene/Table` is bound to a Refine resource list, which this route is not). The section
  header carries the rule name, its description and the interval (`ShowPage.Meta` "Runs"). The body lists the
  alerts the rule emits, divided by rules: alertname, a severity `AlertSeverityBadge` (`domains/alert`, shared with the Alerts pages; `Badge`: `destructive` for critical, else
  `secondary`) and the scope, then the fire and resolve conditions side by side as `DetailFields`. Loading
  skeleton, error and empty states. Route gated by `PermissionGate alert:read`. No link to the Alerts list: it has
  no alertname filter in the URL.
