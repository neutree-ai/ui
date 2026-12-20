# Model Registry contract

Backend: `v1.ModelRegistry` (`api/v1/model_registry_types.go`), table `api.model_registries`, computed column
`api.visibility(api.model_registries)` (`084_model_registry_checked_at_and_visibility`,
`088_model_registry_visibility_model_scope`). Proxy `/api/v1/model_registries` (`model_registry_proxy.go`:
`CreateStructProxyHandler` + `builtinModelRegistryGuard` + `DeletionValidation`). Reconciled by
`internal/model_registry`. Extra routes (`domains/model-registry/lib/model-registries.ts`): connection check
(`retryModelRegistryConnection`); inbox list `GET .../model_registries/:registry/inbox` (`model:read`) and import
`POST .../inbox/:dir/import` body `{name, version?, force?}` (`model:push`) (`fetchRegistryInbox`,
`importFromRegistryInbox`); browser upload under `.../model_registries/:registry/uploads` (`model:push` for every
call, including the status read): session `POST` body `{name, version?, force?, files: [{path, size}]}`, `GET /:id`,
`DELETE /:id`, `POST /:id/complete` body `{force?}`, and tus 1.0 per file (`POST /:id/files` with `Upload-Length` and
`Upload-Metadata: path <base64>`, `HEAD`/`PATCH /:id/files/:index`) (`lib/model-uploads.ts` `uploadApi`). Permissions: `model_registry:read|create|update|delete`, `read-credentials` (`037`; the
guard requires it to change a built-in registry's credentials). Refine resource `model_registries`: workspaced,
`idColumnName: "metadata->name"`. Shared mechanics: `src/foundation/contract.md`.

Scope: the registry record. Models inside a registry (`RegistryModelsTable`, `ModelDetailDrawer`, `ModelEditDialog`,
...) are a sub-API under `foundation/model-reference/registry-models.ts`, not covered. Their display rules are in
`lib/model-registry-display-models.ts` (rows, drawer view, delete references, alias conflict) and the edit dialog's form
in `lib/model-registry-model-edit.ts`.

## Type

Owner is user unless noted; "edit" = editable after create.

| path | type | required / default | secret | edit | backend rule |
|---|---|---|---|---|---|
| `metadata.name` | string | yes; `""` | no | no | `validate_metadata_name` (`004_required_fields`); `validate_model_registry_no_whitespace` 10120 |
| `metadata.workspace` | string | yes; current if valid | no | no | `validate_metadata_workspace` |
| `metadata.annotations["neutree.ai/builtin"]` | `"true"` | server | no | no | `builtinAnnotationChanged` refuses adding or removing it by hand (10132) |
| `metadata.creation_timestamp`, `deletion_timestamp` | timestamp | server | no | no | `022_soft_delete_permission` triggers |
| `spec.type` | `hugging-face` / `model-scope` / `bentoml` | yes; `bentoml` (`DEFAULT_MODEL_REGISTRY_TYPE`) | no | yes (guard refuses on built-in) | Go `ModelRegistryType`; no DB check; `newFileBased` rejects unknown `bentoml` schemes at reconcile |
| `spec.url` | string | yes; `""` | no | yes (guard refuses on built-in) | `validate_model_registry_url` 10035 blank (`027_fix_duplicate_error_code`), 10119 surrounding whitespace; `bentoml`: `newFileBased` accepts `file://<path>` and `nfs://<host><path>` only (reconcile time, becomes `Failed`) |
| `spec.credentials` | string | no; `""` | yes (`api:"-"`) | yes | none |
| `status.phase` | Pending / Connected / Failed / Deleted | server | no | no | controller |
| `status.{error_message,last_transition_time}` | string | server | no | no | controller |
| `status.last_checked_at` | timestamptz | server | no | no | `084`; written on a throttle, trails the real check |
| `status.inbox.{ready,message}` | object | server | no | no | controller; only on BentoML + `nfs://` registries; `ready=false` when `inbox/` could not be created |
| `status.stats.{model_count,storage_bytes,stats_updated_at}` | jsonb | server | no | no | `081_model_registry_stats`; absent until first measurement, never collected for public registries |
| `visibility` | `public` / `private` | server (computed) | no | no | `api.visibility`; absent from `select=*`, must be selected (`?select=*,visibility`); Go twin `VisibilityForModelRegistryType` |

Masked: `spec.credentials`, one flat string inside the `spec` composite (Foundation "Masked fields").

## Roles

- Status: `lib/phases.ts` `modelRegistryPhases` (Foundation "Status tone"), label
  `status.phases.registry.<phase>`.
- Columns `useMetadataColumns`; time `metadataColumns.creation_timestamp`, `MetadataTimestampMeta`, `formatTimestamp`
  (`stats_updated_at`, `last_checked_at`); empty marker `EmptyValue` (visibility only).
- Type: `PRESENTATION` table in `ModelRegistryType.tsx` (icon, label, URL placeholder); the only place that presents
  `spec.type`; unknown types render the raw string. Gates read it in `lib/` (`registryHasInbox`) and in the form hook
  (the NFS-only URL rule).
- Visibility: `RegistryVisibility` (`model_registries.visibility.<v>`). Capability rules from server `visibility` live
  in `foundation/model-reference/model-registry-visibility` (`registryContentsAreMeasured`, `registryAcceptsWrites`,
  `registryModelDelivery`, `registryPagesFromOffset`); reachability in `foundation/model-reference/model-registry-availability`
  (`registryIsUnreachable`, `registryIsDisabled`).
- Provisioned: `registryIsProvisioned` (`lib/provisioning.ts`) reads `neutree.ai/builtin` (Go `v1.IsBuiltin`).
- Stats: `ModelRegistryModelCount` / `ModelRegistryStorage` (`formatBytes`) render `registryStatsView`
  (`lib/model-registry-display-status.ts`): number, "not counted" (public), "collecting" (absent).
- URL: `RegistryUrl`. Secret input: `<Input type="password">`, `omitEmptyUntouched`.

## Scenes

- List: request selects `MODEL_REGISTRY_SELECT` (`*,visibility`); type filter `RegistryTypeFilter` sends
  `spec->>type=eq.<kind>`; search `metadata->>name`, `defaultSorters`. Row actions (`ModelRegistryWriteActions`) omitted
  for a provisioned registry. Batch delete is on and not limited to non-provisioned rows (deviation 2).
- Show: `ShowPage canEdit/canDelete = !registryIsProvisioned`; selects `MODEL_REGISTRY_SELECT`; header type,
  visibility and URL are `modelRegistryHeaderFields` in `lib/detail-fields.tsx`;
  `RegistryAvailabilityNotice` (disabled / unreachable; error message and last-checked time from `registryOutageView`;
  retry via the connection check route); models table and drawer (`model`, `version` params). Workspace comes from the route, not the record. A provisioned registry's
  edit route is not linked but not blocked.
- Inbox import (show page header, `InboxImportAction` / `InboxImportDialog` / `InboxImportPanel`; rules in
  `lib/model-registry-inbox.ts`): offered by `inboxEntryPoint` when `registryHasInbox` (type `bentoml` and an `nfs://`
  URL, scheme matched case-insensitively) and the user has `model:push` in the workspace (`useHasWorkspacePermission`, `has_permission`); disabled while
  the registry is Failed/Deleted or has a `deletion_timestamp` (`registryIsDisabled`) or is unreachable;
  `status.inbox.ready=false` disables it and `InboxUnavailableNotice` shows the message (or a fallback when empty). The
  dialog shows the inbox path (`inboxPath`: the trimmed URL without trailing slashes, plus `/inbox/`). Rows per
  `inboxRowView`: errors block, warnings allow, `check_timeout` is "not checked" (not a problem) and blocks the import
  until a refresh checks it, `claimable=false` blocks and points to the export permissions in the edit form,
  `temp_files` is a prominent warning; `clean` rows show "ready"; formats per `inboxFormatLabel`. Problems are listed by `RegistryProblemList`, named by code (`registryProblemText`, `model_registries.problems.<code>`), shared with upload; failures by
  `RegistryFailureAlert` (`inboxFailureAlert`), also shared. Name, version and overwrite labels are
  `model_registries.publish.*`, shared with upload. The import sends
  `importRequest` (name defaults to `defaultImportName`, the lowercased dir name; empty version omitted); the panel
  previews `importTag`, `<name>:<version|auto>` lowercased, because the server lowercases both name and version
  (`ValidateNameVersion`). Success shows a toast with the stored `name:version` and the translated warnings, drops the
  directory from the cached inbox listing, and refetches the models listing and the registry row
  (`useImportFromRegistryInbox`, so it holds after the panel unmounts).
- Model upload: see "Model upload" below.
- Create (`use-model-registry-form.tsx`): `mode: "all"`; payload `{api_version:"v1", kind:"ModelRegistry",
  metadata:{name,workspace}, spec:{type,url,credentials}}`, credentials `""` when untouched
  (`use-model-registry-form.test.tsx`).
- Edit: locked name, workspace; type, URL, credentials editable; credentials start empty. `transformModelRegistryValues`
  deletes `spec.credentials` when empty and untouched; whole form value PATCH (incl. `id`, loaded `status`). Untouched
  edit sends `spec = {type, url}`.
- Delete: Foundation "Soft delete and force". Backend order: `builtinModelRegistryGuard` (10132 for built-in), then
  `validateModelRegistryDeletion`: 400 10128 while an endpoint in the workspace has `spec.model.registry` equal to the
  name (the SQL trigger of `035` dropped in `044_drop_sql_deletion_validation`).
- YAML: kind `ModelRegistry` <-> `model_registries`, credential-capable. Quick start
  (`domains/dashboard/hooks/use-quick-start.ts`, `buildModelRegistryValues`): `public-hugging-face` (`hugging-face`,
  `https://huggingface.co`, `credentials: ""`).

## Model upload

Rules in `lib/model-upload.ts`, orchestration in `lib/model-upload-task.ts`, tasks and remembered sessions in
`lib/model-upload-store.ts`, activity reports in `lib/model-upload-activity.ts` and
`lib/model-upload-unfinished-activity.ts`.

- Entry: show page header (`ModelUploadAction` / `ModelUploadDialog`). `uploadEntryPoint` offers it when
  `registryAcceptsUploads` (type `bentoml` and a `file://` or `nfs://` URL, the server's own gate) and the user has
  `model:push` in the workspace; disabled while the registry is disabled or unreachable. The button shows the
  uploading percentage, with the count and overall percentage when several upload (`uploadingSummary`).
- Form (`ModelUploadForm`):
  - The user picks a directory (`webkitdirectory`). `readPickedDirectory` strips the picked directory from each
    path, leaves out top-level `.cache/` and `.neutree/` (the server refuses them), and sorts.
  - `pathStructureWarnings` (`lib/registry-problems.ts`) lists the server check's path-only warnings
    (`temp_files`, `no_known_weights`, `config_missing`, `tokenizer_missing`) under the file summary. They are
    judged from paths without reading files and never block Upload.
  - Name and version reuse the inbox rules (`importNameError`, `importVersionError`, `importRequest`) and fields
    (`ImportField`, `model_registries.publish.*`); the name defaults to the lowercased directory name.
  - A version held by a task that has not ended (also paused or failed) is refused: the form disables Upload and
    says so (`uploadBusy`; `startTask` throws `UploadBusyError`). Name and version compare lowercased, as the
    server stores them. An empty version is generated by the server, so
    it never collides.
  - A `name:version` with an unfinished session (`unfinishedConflict`: the server-confirmed list once read, the
    remembered records until then) is refused until that session is continued or discarded, since its record
    would be replaced and the session left unreachable.
- Task and retry (`ModelUploadTask`):
  - Creates a file only when the session status says it is not created, resumes created files from `HEAD`, and
    sends 256 MiB PATCHes (`UPLOAD_CHUNK_BYTES`).
  - Retries per `classifyFailure` with `RETRY_DELAYS_S`; any progress resets the count.
  - Then completes and polls the session every 2 s. The complete's answer is authoritative: a status read that
    still says `uploading`, or reports an older complete by `completion.started_at`, is ignored, and after 90 s of
    such reads the complete is sent again. A failed read is retried after the next of `RETRY_DELAYS_S`. Shows `completion.step` and `hashed_bytes / hash_bytes`
    (`completionLine`).
  - Pause aborts the requests. Resume reads the session again (`readSession`: waits out `storage_slow` and
    `too_many_uploads` per `Retry-After`, retries other failures per `RETRY_DELAYS_S`; pause and cancel stop the
    wait).
  - Cancel deletes the session after a confirm and is disabled while completing (`canCancel`).
  - `uploadControls` decides pause, resume, retry, complete again, overwrite and cancel for the dialog
    (`ModelUploadProgress`) and the activity row; the row offers no overwrite and nothing disabled.
  - File progress reaches listeners at most every 250 ms; phase, failure, waiting and retrying changes at once.
    The picked files are released once the task ends.
- Concurrency: the store keeps one task per workspace/registry/model/version. A task outlives the dialog
  (closing it keeps uploading). Each task sends 3 files at a time (`UPLOAD_CONCURRENCY`), and all tasks share the
  tab's `UploadLimiter` (3 PATCHes in flight in total). The dialog lists the registry's tasks when there is more
  than one, or while the form is shown, and shows the picked one (`shownTask`, newest by default); "Upload
  another model" opens the form while the others keep running.
- Store-wide effects (any page): the tab warns before unload while any task runs, and a completed task refetches
  the models listing and the registry row (`startTask` `onCompleted`, supplied by `useStartUpload`).
- Activity (Foundation "Activity center"):
  - Id `model-upload:<session id>`. Status: uploading → `running` (`waiting` when no file holds a slot and one
    waits for a busy or slow server or a retry), paused → `paused`, completing and cancelling → `running`,
    completed → `succeeded`, failed → `failed`, cancelled → `canceled`.
  - Progress is the byte percent weighted by total bytes; detail is speed and time left (`transferLine`), the
    completion step, or the failure. Progress is reported at most once a second; a state change at once.
  - "Open" goes to the registry page with `?upload=<session id>` (`UPLOAD_PARAM`, `registryHref`; the page opens
    the dialog at that task and drops the parameter), or for a published model to its drawer.
  - The outcome toast is the activity center's, suppressed while the dialog shows that task (`showTask`).
    Dismissing an unfinished task removes its item (`reportUploadActivity` stop with `drop`).
- Unfinished sessions:
  - Started sessions are remembered in localStorage, one record per model version under
    `neutree:model-uploads:<workspace>/<registry>/<name>/<version>`. A published, cancelled or gone session is
    forgotten.
  - The dialog and a banner at the top of the registry page (`UnfinishedUploadsBanner`, shown while uploads are
    offered) list the ones no task of this tab holds (`UnfinishedUploadList`). `useUnfinishedUploads` filters
    held sessions and `readUnfinishedUploads` skips them before reading the rest with `readSession`. Each place
    reads on its own; closing the dialog cancels its reads; both read again when the registry's tasks change.
  - Each row shows `name:version` and how much was uploaded (`sessionProgress`). Continue needs the same directory
    picked again (`matchSessionFiles`: same paths and sizes; a mismatch lists missing or resized files
    and files the session does not have); from the banner the page then opens the dialog at the
    new task through `?upload=`. Discard deletes the server session and the record after a confirm
    (`discardUpload`; a 404 counts as deleted). The list says why the directory must be picked again: a page
    cannot read a folder again unless the user chooses it (the File System Access API is not used).
  - The activity center's "Needs action" group lists every remembered record of the current workspace (of every
    workspace when "all" is chosen) that no task holds, as `attention`, id `model-upload-unfinished:<session id>`,
    detail the registry name, "Open" the registry page. It reads localStorage only, so a session the server no
    longer has stays listed until its registry page is opened. It refreshes on record and task changes, including
    other tabs' (`subscribeRecords` listens to `storage` events).
- Tests: `lib/model-upload.test.ts` (rules, controls, summaries), `lib/model-upload-task.test.ts` (orchestration,
  `UploadLimiter`), `lib/model-upload-store.test.ts`, `lib/model-upload-activity.test.ts`,
  `lib/model-upload-unfinished-activity.test.ts`, `lib/model-uploads.test.ts`, `hooks/use-model-upload.test.tsx`,
  `components/ModelUploadForm.test.tsx`, `components/UnfinishedUploadsBanner.test.tsx`,
  `components/ModelUploadAction.test.tsx`.

## Descriptions

- `metadata.name`: no client rule (blank rejected by server). `metadata.workspace`: required, `isValidWorkspace`.
- `spec.type`: options `modelRegistryTypeOptions` (the three server kinds). `spec.url`: required
  (`validation.urlRequired`); for `bentoml` must start with `nfs://` after trimming (`validation.mustUseNfsProtocol`);
  placeholder per type (`modelRegistryUrlPlaceholder`); for `bentoml` the help
  `model_registries.descriptions.nfsWriteAccess` explains the export write access the inbox needs.
- Inbox import name: `importNameError` mirrors Go `ValidateResourceName` on the lowercased value (the server
  lowercases name and version first, `ValidateNameVersion`): no surrounding whitespace, required, at most 63, `^[a-z0-9](?:[a-z0-9._-]{0,61}[a-z0-9])?$`.
  Version: `importVersionError` mirrors `ValidateModelVersion` (empty allowed = server generates; no surrounding
  whitespace, not `latest` in any case, no `/` `\` `..` `:`, not `.`). Errors show on change or submit only.
- `spec.credentials`: help `model_registries.descriptions.credentials` on create,
  `common.messages.leaveEmptyToKeepValue` on edit.

## Overrides

- Credentials omitted on edit when empty and untouched; commit "preserve dirty empty sensitive fields" (#276) added the
  touched check so a field typed into and emptied is sent as `""` (deviation 1).
- NFS-only rule for `bentoml` URLs (`useModelRegistryForm` `spec.url` `validate`, `isNfsProtocol`; the scheme match is
  case-insensitive, as the server lowercases it, so `NFS://` passes here and at the inbox gate), narrower than the
  backend: `newFileBased` also accepts `file://`. Intended: `file://` is for backend testing, since only `nfs://` mounts
  are reachable from every node; a `file://` registry made via API or YAML cannot be re-saved from the edit form.
- Default type `bentoml`: public hubs are provisioned and a hand-made one is read-only, so the form starts on the only
  kind a user can push to (`DEFAULT_MODEL_REGISTRY_TYPE` comment).
- Capability decisions follow server `visibility` and annotations, never `spec.type` (`ModelRegistryType.tsx`,
  `model-registry-visibility.ts` comments); departs from kinds that branch on type.
- Edit / delete withheld on provisioned registries instead of shown and refused (`ModelRegistryWriteActions` comment).
- Inbox gate reads `spec.type` and the URL scheme (`registryHasInbox`), not `visibility`: it mirrors the server's own
  gate for the inbox routes (`isNFSBentoML`); a private `file://` registry has no inbox.
- Hugging Face icon is fetched remotely; other icons are local because installs can be air-gapped
  (`ModelRegistryType.tsx` comment).
- Show reads the workspace from the route (nullable record field; `show.tsx` comment).

## Error mapping

No code-specific mapping; Foundation "Error toast path". Codes the form can hit, none attached to a field: name
validation, 10035, 10119 / 10120, 10128, 10132, 10331, 403 `insufficient permissions` from the guard (credentials of a
built-in registry). The connection check shows its own toasts in `RegistryAvailabilityNotice`.

Inbox routes answer `{message, reason[, problems | references]}`; `inboxFailure` maps `reason` to a message
(`model_registries.inbox.failures.<reason>`) and `inboxFailureView` to the presentation (tone, overwrite offer, export
hint): `already_exists` (409, warning tone, offers overwrite = resend with `force: true` after a confirm), `in_use` (409, lists `references`), `import_in_progress` (409), `check_failed` (422, lists error
`problems`), `storage_permission_denied` (500, points to the export permissions in the edit form), `unavailable` (503), `not_found` (404),
`not_supported` (400), `invalid_argument` (400); any other reason is `other` (`FAILURE_KINDS` is typed over every
reason, so a new one must be mapped). The server message is shown under each.

Upload routes answer `{message, reason[, problems | references]}` and tus answers `ERR_CODE: message` as text;
`parseUploadError` reads both. A request without progress is given up as `request_stalled` (status 0, so a network
error): a PATCH after `UPLOAD_STALL_MS` (60 s) without upload progress, or `UPLOAD_ANSWER_MS` (120 s) without an answer
once its body is sent; the other upload requests after `UPLOAD_STALL_MS` without a full answer (body included; a body
that breaks off is a network error), and complete and delete
after `sessionLockTimeoutMs` (60 s plus 20 s per 16 files, the server's wait for the session's locks). A connection to
a replica that vanished without closing it would otherwise hang. `classifyFailure`: network errors, 5xx except `storage_permission_denied`, 408, 429,
`ERR_LOCK_TIMEOUT`, `unavailable` and `ERR_UPLOAD_NOT_FOUND` (a file created through another replica that this one
does not see yet; a HEAD 404 has no body and is read as this, and the session status tells a missing session apart)
are retried; `ERR_UPLOAD_EXISTS`, `ERR_MISMATCHED_OFFSET` and
`ERR_UPLOAD_INTERRUPTED` resume from `HEAD` at once; `upload_busy` follows the session's complete when its status says
completing, and is retried otherwise (a lock left by a replica that went away), and a complete answered `upload_busy` is
sent again; a status poll answered `storage_slow` (503: the storage holds the session, as after a server died
mid-complete) polls on for up to `MAX_SLOW_READS` answers without using the retry budget; a PATCH answered `too_many_uploads` (503: the replica already serves
as many file transfers as it takes) waits for its `Retry-After` with the file still shown uploading and its tab slot
freed, without using the retry budget, for up to `MAX_WAIT_MS` without progress; `upload_completed` shows the result; `not_found` ends the task as gone. `uploadFailure` maps reasons to `model_registries.upload.failures.<kind>`
(404 = gone, 413 = a proxy body size limit, 401/403 = forbidden, no answer = network); a failed complete reads the
session's `error` (`sessionFailure`). `uploadFailureView` (shown by `RegistryFailureAlert` via `uploadFailureAlert`): `already_exists` offers overwrite (create again with `force`, or
complete again with `force`); a failed complete other than `already_exists`, `in_use` and `check_failed` offers to
complete again.

## Known deviations

1. Clearing credentials on edit is sent but has no effect.
   - UI: typing into `spec.credentials` and emptying it marks it touched, so `transformModelRegistryValues` keeps
     `credentials: ""` (pinned by `use-model-registry-form.test.tsx` "typed into and then emptied" and
     `transform-model-registry-values.test.ts` "keeps credentials cleared on purpose on edit").
   - API: `handlePatchWithBackfill` sees `spec` in the body (`writesMaskedColumn`), fetches the stored row
     (`fetchCurrentResource`) and calls `mergeExcludedFields`; for `spec.credentials` it overwrites the target when the
     key is missing or `isEmptyValue` (`""` counts). The stored token is written back.
   - Effect: a stored credential cannot be removed through the UI; the save succeeds and the token stays. Ticket: TBD
2. Batch delete offers provisioned registries that per-row delete hides.
   - UI: `list.tsx` sets `enableBatchDelete`; `Table` sets `enableRowSelection: enableBatchDelete` (not per row);
     `ModelRegistryWriteActions` hides row actions via `registryIsProvisioned`.
   - API: `builtinModelRegistryGuard` refuses a soft delete of a built-in registry with 10132.
   - Effect: batch-deleting a provisioned registry ends in an error toast (partial-failure presentation of
     `BatchDeleteBar` not traced). Ticket: TBD

## Notes not classed as deviations

- Untouched edit: `spec = {type, url}` has no `credentials`; `mergeExcludedFields` recurses into `spec` and backfills
  it, so the stored token survives. Being one flat string, the partial-object loss of `ImageRegistry.spec.authconfig`
  cannot occur.
- `metadata` is resent whole on edit; the `builtinAnnotationChanged` comment says this is intended (an unchanged marker
  passes).
- Whitespace-padded URL: `isNfsProtocol` trims, so ` nfs://x` passes the client and the server returns 10119; a
  whitespace-only URL passes client `required` and the server returns 10035 (react-hook-form behavior assumed, not
  tested).
- Edit echoes `id` and `status` (incl. `stats`, `last_checked_at`; Foundation "Edit PATCH"). The backend comment on
  `ModelRegistryStatus.Stats` says every status-composite writer must carry stats forward; effect of a stale snapshot
  not traced.
- Provisioned registries: the edit route is reachable by URL; the form lets a user change type or URL, which the guard
  refuses (10132).
