# Alert Receiver contract

Backend: Go `v1.AlertReceiver` (`api/v1/alert_receiver_types.go`), table `api.alert_receivers` (composite types
`api.alert_receiver_spec`, `api.alert_receiver_status`, migration `154_alerts`), proxy `/api/v1/alert_receivers`
(`RegisterAlertReceiverRoutes`: GET, POST, PATCH; no DELETE route). No RPCs. Permissions
`alert_receiver:read|create|update|delete` (`153_alert_permission`; only the built-in admin role has them by default).
Refine resource `alert_receivers`: workspaced, `idColumnName: "metadata->name"`, routes `/:workspace/alert-receivers`.
Shared mechanics: `src/foundation/contract.md`.

A receiver without a workspace is global (`validate_alert_receiver_spec` turns `""` into NULL). RLS calls
`has_permission(uid, 'alert_receiver:*', workspace)`, so a global receiver needs a global grant. Its routes use the
`GLOBAL_WORKSPACE` segment (Foundation "Global records of a workspaced resource").

## Type

UI type `types.ts`; form type `AlertReceiverFormValues` (`lib/alert-receiver-form.ts`), converted by
`toAlertReceiverFormValues` / `toAlertReceiverPayload`. "edit" = editable after create.

| path | type | required / default | secret | edit | backend rule |
|---|---|---|---|---|---|
| `metadata.name` | string | yes; `""` | no | no | `validate_metadata_name` 10001 / 10003 / 10004; unique per workspace, global included (`alert_receivers_name_workspace_unique_idx`, 23505) |
| `metadata.display_name` | string | no; `""` | no | yes | none |
| `metadata.workspace` | string or null | workspace scope: yes; current workspace if valid | no | no | `""` -> NULL (global) |
| `spec.type` | `webhook` | always `webhook`, not shown | no | no | 10339 |
| `spec.enabled` | bool | no; form `true` | no | yes (switch) | `coalesce(enabled, true)` |
| `spec.webhook.url` | string | yes | no | yes | 10340 blank, 10341 not `^https?://[^/?#]+` |
| `spec.webhook.secret` | string | no | yes (`api:"-"`) | write-only | 10343 not a string; HMAC key of `X-Neutree-Signature` |
| `spec.webhook.timeout_seconds` | int | no; absent (10) | no | yes | 10342: integer 1..60 |
| `spec.match_labels` | `Record<string,string>` or null | no; null (every alert in scope) | no | yes | 10344 not a string map |
| `status.phase` | Pending / Ready / Disabled / Failed / Deleted | server | no | no | controller |
| `status.{error_message,last_transition_time}` | string / timestamp | server | no | no | controller |

## Roles

- Status: `lib/phases.ts` `alertReceiverPhases` (Ready positive, Failed serious, Pending notice, Disabled and Deleted
  neutral), label `status.phases.alertReceiver.<phase>`.
- Columns: `useMetadataColumns().name|workspace|creation_timestamp|action` (the shared workspace column reads a global
  receiver as `workspaces.options.global`); display name and URL by `FieldValue`; matching labels
  `alertReceiverMatchLabels` (`lib/detail-fields.ts`, `alert_receivers.values.matchAll` when none); enabled
  `isAlertReceiverEnabled` (`lib/alert-receiver.ts`, with `isGlobalReceiver`).
- Detail fields: `alertReceiverHeaderFields` (workspace through `role/workspace-label`), `alertReceiverWebhookFields`,
  `alertReceiverRoutingFields`.
- Matching labels input: the shared key/value editor `VariablesInput` (`schema={{}}`, as Endpoint `spec.env`), bound
  to the stored string map; no conversion.
- Secret input: `<Input type="password" autoComplete="new-password">`; blank keeps the stored secret.
- `WebhookDeliveryHelp`: payload format and headers in the shared `Alert` notice, shown in the form and on the show
  page.

## Scenes

- List: default sorters, search `metadata->>name`, no batch delete. "Add Receiver" shows with `alert_receiver:create`
  in any scope (`useHasPermission`). Route gated by `PermissionGate alert_receiver:read`; menu entry by
  `requiredPermission`.
- Show: header with display name, status, name, enabled, scope, timestamps; sections Webhook (URL, timeout, delivery
  help) and Alert Matching (what it receives, matching labels). The secret is never shown.
- Create: name, display name, scope (`common.fields.workspace` / `workspaces.options.global`; global only with a global `alert_receiver:create` grant,
  `useHasGlobalPermission`), workspace (not rendered, so not validated, for global), enabled, URL, secret, timeout, matching labels. Payload
  `{api_version, kind, metadata: {name, display_name, workspace?}, spec}`; a global receiver sends no workspace.
- Validation: `validateWebhookUrl` (the API's scheme and host check, then `foundation/role/validate` `parseHttpUrl`)
  and `validateTimeoutSeconds` (`isBlankOrWholeNumber`, 1 to 60) return the message key.
- Edit: name, scope and workspace locked. Prefilled via `select` -> `toAlertReceiverFormValues` (secret blank, timeout
  as text, `cacheTime: 0`). Save sends `{metadata, spec}`: the loaded metadata with the display name
  changed (PATCH replaces the composite column whole) and the whole spec. A blank secret is omitted and backfilled by
  the proxy; an empty label map sends `match_labels: null`.
- Delete: Foundation "Soft delete and force", default confirmation.

## Error mapping

`ALERT_RECEIVER_ERRORS` (`lib/alert-receiver-form.ts`), applied by `onMutationError` with a translated message; the
notification provider also toasts the server message.

| code | field | message key |
|---|---|---|
| 10340 | `spec.webhook.url` | `alert_receivers.validation.urlRequired` |
| 10341 | `spec.webhook.url` | `alert_receivers.validation.urlScheme` |
| 10342 | `spec.webhook.timeout_seconds` | `alert_receivers.validation.timeoutRange` |
| 10343 | `spec.webhook.secret` | `alert_receivers.validation.secretInvalid` |
| 10344 | `spec.match_labels` | `alert_receivers.validation.matchLabelsInvalid` |
| 23505 | `metadata.name` | `alert_receivers.validation.nameTaken` |

Unmapped: 10339 (the form always sends `webhook`), 10001 / 10003 / 10004.

## Known deviations

1. A stored secret cannot be cleared. Blank means keep; the proxy backfills an empty value too. Same as Log Sink.
2. Delivery results are not exposed by the API, so the UI shows no delivery history or last error per receiver.
