# Alert Receiver contract

Backend: Go `v1.AlertReceiver` (`api/v1/alert_receiver_types.go`), table `api.alert_receivers` (composite types
`api.alert_receiver_spec`, `api.alert_receiver_status`, migration `158_alerts`), proxy `/api/v1/alert_receivers`
(`RegisterAlertReceiverRoutes`: GET, POST, PATCH; no DELETE route). No RPCs. Permissions
`alert_receiver:read|create|update|delete` (`157_alert_permission`; only the built-in admin role has them by default).
Refine resource `alert_receivers`: not workspaced, `idColumnName: "metadata->name"`, routes `/alert-receivers`.
Shared mechanics: `src/foundation/contract.md`.

Global resource, like Log Sink: a receiver never has `metadata.workspace` (the API refuses one with 10360), and
managing receivers needs a global `alert_receiver:*` grant. The workspaces a receiver hears from are a match label:
`spec.match_labels.workspace` set = only that workspace's alerts; unset = every workspace's alerts and the global
alerts. A global alert (`GatewayUnreachable`) has no `workspace` label, so a receiver limited to a workspace never
gets it.

## Type

UI type `types.ts`; form type `AlertReceiverFormValues` (`lib/alert-receiver-form.ts`), converted by
`toAlertReceiverFormValues` / `toAlertReceiverPayload`. "edit" = editable after create.

| path | type | required / default | secret | edit | backend rule |
|---|---|---|---|---|---|
| `metadata.name` | string | yes; `""` | no | no | `validate_metadata_name` 10001 / 10003 / 10004; unique (23505) |
| `metadata.display_name` | string | no; `""` | no | yes | none |
| `metadata.workspace` | - | never sent | no | - | 10360 when set |
| `spec.type` | `webhook` | always `webhook`, not shown | no | no | 10339 |
| `spec.enabled` | bool | no; form `true` | no | yes (switch) | `coalesce(enabled, true)` |
| `spec.locale` | string (BCP 47) | yes; preselected (see Roles) | no | yes (select) | 10368 missing or not a language tag (trigger); 10367 not a server locale (proxy). The language of the summary, description and stale text the webhooks carry; a locale the server later drops is sent in `en-US` |
| `spec.webhook.url` | string | yes | no | yes | 10374 blank, 10375 not `^https?://[^/?#]+` |
| `spec.webhook.secret` | string | no | yes (`api:"-"`) | write-only | 10377 not `whsec_` + base64 key; the decoded key signs `webhook-signature` |
| `spec.webhook.timeout_seconds` | int | no; absent (10) | no | yes | 10376: integer 1..60 |
| `spec.webhook.ca_cert` | string (PEM) | no; `""` (absent) | no | yes | 10365 not PEM certificates (proxy and trigger); trusted in addition to the system roots |
| `spec.webhook.insecure_skip_verify` | bool | no; `false` (absent) | no | yes | 10366 not a boolean |
| `spec.match_labels` | `Record<string,string>` or null | no; null (every alert) | no | yes | 10378 not a string map |
| `spec.match_labels.workspace` | string | no; absent (all workspaces and global alerts) | no | yes (Workspace select) | as above |
| `status.phase` | Pending / Ready / Disabled / Failed / Deleted | server | no | no | controller |
| `status.{error_message,last_transition_time}` | string / timestamp | server | no | no | controller |

## Roles

- Status: `lib/phases.ts` `alertReceiverPhases` (Ready positive, Failed serious, Pending notice, Disabled and Deleted
  neutral), label `status.phases.alertReceiver.<phase>`.
- Columns: `useMetadataColumns().name|creation_timestamp|action`; display name and URL by `FieldValue`; workspace
  `alertReceiverWorkspaceText` (`lib/alert-receiver.ts`: the matched workspace, else
  `alert_receivers.values.allWorkspaces`); other matching labels `alertReceiverMatchLabels` (`lib/detail-fields.tsx`,
  the map without `workspace`, `alert_receivers.values.matchAny` when none); enabled `isAlertReceiverEnabled`.
- Detail fields: `alertReceiverHeaderFields`, `alertReceiverWebhookFields`, `alertReceiverRoutingFields` (workspace,
  what it receives, other matching labels).
- Workspace select: the shared `WorkspaceField` with its "All workspaces" option (`allOption`), bound to the form-only
  `match_workspace` (`ALL_WORKSPACES` = no workspace label). Description `alert_receivers.descriptions.workspaceAll`,
  or `workspaceOne` with the gateway-alert warning when a workspace is chosen.
- Matching labels input: the shared key/value editor `VariablesInput` (`schema={{}}`, as Endpoint `spec.env`) for the
  labels other than `workspace`, with `strict`: keys are trimmed, a repeated key shows
  `components.variablesInput.duplicateKey`, and on submit a row with only a key or only a value shows
  `components.variablesInput.incompleteRow` and blocks the save. A dropped row would make the receiver match more
  alerts than intended. A completely empty row is ignored. `validateMatchLabels` refuses a `workspace` key there (the
  select owns it).
- Secret input: `WebhookSecretInput` (`components/`): a text input and a Generate button that fills
  `generateWebhookSecret()` (32 random bytes as `whsec_<base64>`); `validateWebhookSecret` checks blank or the
  Standard Webhooks format. Blank keeps the stored secret on edit.
- TLS: the shared `TlsTrustFields` (`foundation/scene`, prefix `spec.webhook`, `validatePem`: PEM check by
  `isPemBundleOrEmpty` from `foundation/role/validate`) and detail rows `tlsDetailFields` (`foundation/scene`), both
  with `common.tls.*` text; same pieces as Log Sink. Always shown under the Webhook section. Both values are read back
  and sent whole inside `spec.webhook`; an empty CA or unticked skip is left out, which clears it.
- Language: the shared `ServerLocaleSelect` (Foundation "Server locales"; no language is named in the UI). It is
  disabled until the server's list arrives; then create preselects through `usePreselectServerLocale` (the UI language when
  the server has it, else the fallback) unless the person already chose one, without marking the form changed. Edit
  shows the stored value. `validateLocale` requires a value and, once the list is loaded, one of its codes. Detail
  shows `ServerLocaleName` (native name, else the code).
- `WebhookDeliveryHint`: payload format, the Standard Webhooks headers (`webhook-id`, `webhook-timestamp`,
  `webhook-signature: v1,<base64 HMAC-SHA256 over id.timestamp.body>`), the event in body `state`, and that the
  payload's summary and description are in the receiver's language, named by body `locale`. It is the shared `InfoHint` with that text as its tooltip, beside
  the Webhook section title in the form and on the show page (`hint` of `FormCardGrid` / `Section`).

## Scenes

- List: no title hint; default sorters, search `metadata->>name`, no batch delete. "Add Receiver" shows only with a global
  `alert_receiver:create` grant (`useHasGlobalPermission`). A page of the Alerts menu entry, reached
  through `ResourceTabs` (Foundation "Menu and route permissions"); tab and route need a global
  `alert_receiver:read` grant (`permissionScope: "global"` in the resource meta, `PermissionGate scope="global"`), as the API checks.
- Show: header with display name, status, name, enabled, language, timestamps; sections Webhook (URL, timeout, custom CA, skip verification; delivery hint beside the title)
  and Alert Matching (workspace, what it receives, other matching labels). The secret is never shown.
- Create: name, display name, language, enabled, workspace (default All), URL, secret, timeout, skip
  verification, custom CA, other matching labels. Payload `{api_version, kind, metadata: {name, display_name}, spec}`; `toAlertReceiverSpec` writes the chosen workspace into
  `spec.match_labels.workspace` and nothing for All.
- Validation: `validateWebhookUrl` (the API's scheme and host check, then `foundation/role/validate` `parseHttpUrl`),
  `validateTimeoutSeconds` (`isBlankOrWholeNumber`, 1 to 60), `validateWebhookSecret` and `validateMatchLabels`
  return the message key.
- Edit: name locked; workspace and labels editable. Prefilled via `select` -> `toAlertReceiverFormValues` (locale as stored, secret
  blank, timeout as text, `match_labels.workspace` split into `match_workspace`, `cacheTime: 0`). Save sends
  `{metadata, spec}`: the loaded metadata without a workspace and with the display name changed (PATCH replaces the
  composite column whole) and the whole spec. A blank secret is omitted, and the database trigger keeps the
  stored one; no labels and All send `match_labels: null`.
- Delete: Foundation "Soft delete and force", default confirmation.

## Error mapping

`alertReceiverSaveError` (`lib/alert-receiver-form.ts`), applied by `onMutationError` with a translated message; the
notification provider also toasts the server message. A taken name is recognised by `isDuplicateNameError`
(`foundation/scene/error-message.ts`).

| code | field | message key |
|---|---|---|
| 10374 | `spec.webhook.url` | `alert_receivers.validation.urlRequired` |
| 10375 | `spec.webhook.url` | `alert_receivers.validation.urlScheme` |
| 10376 | `spec.webhook.timeout_seconds` | `alert_receivers.validation.timeoutRange` |
| 10377 | `spec.webhook.secret` | `alert_receivers.validation.secretFormat` |
| 10378 | `spec.match_labels` | `alert_receivers.validation.matchLabelsInvalid` |
| 10365 | `spec.webhook.ca_cert` | `common.tls.pemInvalid` |
| 10367 | `spec.locale` | `alert_receivers.validation.localeUnavailable` |
| 10368 | `spec.locale` | `alert_receivers.validation.localeRequired` |
| duplicate name (23505, 409) | `metadata.name` | `alert_receivers.validation.nameTaken` |

Unmapped: 10339 (the form always sends `webhook`), 10360 (the form never sends a workspace), 10366 (the form sends only
`true` or nothing), 10001 / 10003 / 10004.

## Test ids

- List: rows `alert-receiver-row` (`data-row-key` = `metadata.name`), create button `alert-receiver-create`.
- Form: the shared `field-<name>` containers: `field-metadata.name`, `field-metadata.display_name`,
  `field-spec.locale`, `field-spec.enabled`, `field-match_workspace`, `field-spec.webhook.url`, `field-spec.webhook.secret`,
  `field-spec.webhook.timeout_seconds`, `field-spec.webhook.insecure_skip_verify`, `field-spec.webhook.ca_cert`, `field-spec.match_labels`; `alert-receiver-generate-secret`; the shared
  `form-submit` / `form-cancel`.
- Delivery hint trigger `alert-receiver-delivery-hint` (form and show page).

## Known deviations

1. A stored secret cannot be cleared. Blank means keep; the database trigger treats an empty value the same. Same as Log Sink.
2. Delivery results are not exposed by the API, so the UI shows no delivery history or last error per receiver.
3. A workspace admin cannot manage receivers: they are global and need a global grant.
4. A receiver whose matched workspace is deleted stays and matches nothing until an admin removes it.
