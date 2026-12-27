# Foundation contract

Cross-kind facts shared by more than one resource kind. Kind-specific facts live in
`src/domains/<kind>/contract.md`; this file only records what they have in common.

## Masked fields (`api:"-"`)

- Go fields tagged `api:"-"` are removed from every proxy response (`filterObject` in the resource
  proxy), so the UI never holds the stored value: `ImageRegistry.spec.authconfig` (object),
  `ModelRegistry.spec.credentials` (string). Cluster and external endpoint carry the same kind of
  field and keep their own copies (see below). External endpoint masks `spec.upstreams[].auth.credential` inside an
  array.
- On PATCH the proxy handler (`handlePatchWithBackfill`, triggered by `writesMaskedColumn` when the
  body contains the masked column's parent) fetches the stored row and calls `mergeExcludedFields`.
  For each excluded path it overwrites the body value with the stored one when the body value is
  missing or `isEmptyValue` (nil, empty string, empty map). Recursion enters maps present in both
  body and stored row.
- UI rule: an empty untouched secret input is omitted from the edit payload; a touched-then-emptied
  one is sent as `""`. Shared helper `omitEmptyUntouched` (`foundation/role/touched-fields.ts`), used
  by `transformImageRegistryValues`, `transformModelRegistryValues` and `transformClusterValues`
  (secrets `spec.config.ssh_config.auth.ssh_private_key`, `spec.config.kubernetes_config.kubeconfig`) and
  `cleanUpstreamsForSubmit` (external endpoint, `spec.upstreams.<i>.auth.credential`, path indexed per upstream).
- Log sink masks `spec.victorialogs.auth.password|token` and `spec.s3.auth.access_key_id|secret_access_key`.
  Its builders (`toVictoriaLogsSinkSpec`, `toS3SinkSpec`) drop a blank secret regardless of touched state;
  it does not use `omitEmptyUntouched`. An omitted parent object (`auth`) is recreated from stored secrets by
  `mergeExcludedFieldsRecursive` when `subtreeHasExcludedField`. See `domains/log-sink/contract.md`.
- Identity Source also omits blank secrets regardless of touched state; it does not use `omitEmptyUntouched`.
  Its storage semantics differ from ordinary proxy backfill; see `domains/identity-source/contract.md`.
- Known deviations of this rule (details and evidence in the kind contracts):
  1. A partially filled object overwrites the stored one: a one-key `spec.authconfig` is not empty,
     so the other credential is lost (Image Registry deviation 1).
  2. A touched-then-emptied secret is sent as `""`, which `mergeExcludedFields` treats as empty and
     backfills, so a stored secret cannot be cleared from the UI (Model Registry deviation 1).

## Masked fields inside arrays

`ExternalEndpointSpec.Upstreams` declares `mergekey:"upstream.url,endpoint_ref"`.
`mergeExcludedFieldsRecursive` merges such arrays through `mergeArrayByIdentity`
(`elementIdentity`: first non-empty of the key paths, taken from the request body
element) instead of by index, and an array with a masked field and no `mergekey` panics at startup
(`extractStructTagConfig`). Consequence for the UI: a secret is kept only when the element's identity is unchanged, so
editing an upstream URL with an empty credential loses it (External Endpoint deviation 1). The connectivity test route
backfills separately (`backfillAuthCredential`, by `stored_upstream_url`) and needs
`external_endpoint:read-credentials`.

## Edit PATCH

Refine edit forms send the whole loaded record as the PATCH body, including `id` and `status`
(proxy keeps those top-level fields). The status snapshot is therefore written back on every edit.
Whether a stale `status` (e.g. `ModelRegistryStatus.stats`) is harmful was not traced. Applies to all
kinds on the shared edit flow, except Log Sink (`{spec}`) and Identity Source (`{metadata, spec}`), whose
`onFinish` overrides construct their payloads explicitly.

## Form seeding

React Query keeps an unmounted query's data for five minutes (library defaults; `App.tsx` sets none), and a mutation's
invalidation refetches only mounted queries, marking the rest stale. A remounted page therefore renders the cached
copy first and refetches it. Rendered data follows the refetch; a value copied into form state once does not.
`foundation/scene/use-seed-once.ts:useSeedOnce` runs such a one-time copy only after the query has fetched since
mount (`isFetchedAfterMount`, also true after a failed refetch, which then seeds from the cached copy). Used by
`useRefineFieldArray` (edit-form arrays) and the Endpoint create seeds (catalog preselect, registry-model prefill,
default engine). Edit forms' scalar fields are not seeded once: Refine's `useForm` rewrites every registered field on
each query data change, so a refetch replaces unsaved edits (Cluster edit turns off focus and reconnect refetch for
this reason). Tests: `scene/use-seed-once.test.ts`, `scene/use-refine-field-array.test.ts`.

## Backfill preconditions

`handlePatchWithBackfill` fetches the stored row from the query-string filters and requires exactly one match; a PATCH
that writes a masked column's parent and matches zero or several rows fails with 10331 (`ambiguousBackfillCode`).
A soft-delete PATCH skips the backfill (`IsSoftDeleteRequest`). The backfill runs before the kind's validator and
check functions, so those see the stored secret (cluster: `buildPostgrestClusterPatchValidationNew`; log sink:
`validate_log_sink_spec`).

## Soft delete and force

Delete is a PATCH of `metadata.deletion_timestamp` (`validate_soft_delete`, `022_soft_delete_permission`) issued by the
shared delete provider and `DeleteConfirmDialog`; the force checkbox adds annotation `neutree.ai/force-delete`. The
per-kind deletion pre-checks (cluster 10126, image registry 10127, model registry 10128, built-in guard 10132) do not
read the annotation, so force never bypasses them, and the UI has no code-specific handling of them (generic toast).
Log sink opts out of the checkbox (`allowForceDelete: false`).

## Error toast path

Data-provider calls reject through `handleError` (`foundation/providers/data-provider/utils/handle-error.ts`):
message is `error.message` plus `: <hint>` when present, `statusCode` is the numeric `code`. The Refine notification
provider shows it as an error toast. Kinds without a field mapping use this path unchanged; only mappings a kind adds
are listed in its contract.

## YAML import and export

Import (`foundation/scene/use-yaml-import.ts`) creates a record only when `getOne` finds none; an existing name is
skipped, never updated. Export (`foundation/scene/use-yaml-export.ts`) offers `EXPORTABLE_RESOURCES`; options default
to removing status, ids and timestamps, and each option acts alone: "ids" drops only the top-level `id` (metadata
holds no generated ids), so timestamps stay unless their own option is on. Only `CREDENTIAL_RESOURCES` (clusters,
image registries, model registries) are fetched through `/credentials/<type>` (needs `<kind>:read-credentials`) so
their secrets are included. External endpoints are exportable but carry no credential (the credentials route does not
serve them); log sinks are not in the exportable set. Tests: `use-yaml-import.test.ts`, `use-yaml-export.test.ts`.

`serializeToYaml` drops null/undefined values recursively for every exported kind; explicit null entries in JSON maps
therefore disappear. Model Catalog also seeds its editor through this serializer (see its contract).
Tests: `foundation/scene/yaml-transform.test.ts`.

## Table filters

`foundation/scene/Table.tsx` keeps its column definitions while the columns keep their shape (ids, accessors, flags,
string headers); function headers, cells and filters render the page's latest props. Refine's `useTable` drops every
filter that does not come from a column whenever the definitions change, so this is what keeps the search box
(`searchField`, `contains`; several fields make one `or`) and a page's `filters` controls through a re-render.
Refine also keeps a copy of the first `refineCoreProps.filters.permanent`; when the page passes a different permanent list, the table replaces its filters
with the user's own (`userFilters`, `foundation/scene/permanent-filters.ts`), so a dropped permanent filter stops
narrowing. A new search, filter or permanent list returns to the first page; queries keep the previous rows until the
new ones arrive (`keepPreviousData`), so a filter change does not swap the rows for the loading row. The page's empty
text shows only while no user filter narrows the list. Rows carry `rowTestId` and `data-row-key` (`rowKey`, else
`metadata.name`). `loading` keeps the loading row while a page waits for data besides the list (Alerts: the server
text), so the rows do not render twice. Tests: `foundation/scene/Table.test.tsx`, `foundation/scene/permanent-filters.test.ts`.

## Table batch delete

`foundation/scene/Table.tsx` sets `enableRowSelection: enableBatchDelete`, a table-wide flag.
A kind that withholds per-row delete (Model Registry: `registryIsProvisioned`) still lets those rows
be selected and batch-deleted; the backend then refuses per row (`builtinModelRegistryGuard`, 10132).
See Model Registry deviation 2.

## Status tone

A kind declares its status phases once, in `domains/<kind>/lib/phases.ts`:
`phases(prefix, { Phase: tone }, { fallback, lowercase }?)` (`foundation/role/phases.ts`) names the label prefix
(`<prefix>.<phase>`, or the lowercased phase with `lowercase`) and the tone each phase reads as. `check-i18n-keys`
verifies every listed phase's label. `foundation/role/PhaseStatus` renders a status with its table: `BaseStatus`
draws the chip, the error message and last transition time on hover (a status with neither has no tooltip), and `EmptyValue` for an absent phase. A phase
missing from the table takes `fallback`, or no tone when unset. With `hideWhenAbsent` an absent phase renders nothing:
the cluster, endpoint and external endpoint show headers use it, so the identity line carries no lone dash before the
controller reports a phase.

Tones are the five class strings of `foundation/role/status-tone.ts` (`STATUS_TONE`: positive, serious, notice,
outstanding, neutral; `--nt-stroke|fill|text-*` tokens of `variables.css`). Components that draw their own chip
(`IdentitySourceStatus`, `IdentitySourceSyncResult`, the model pickers' phase badge) take the class from
`phaseTone(table, phase)` or `STATUS_TONE`.

Endpoint phases are read by Endpoint, Cluster, External Endpoint and the API Key / Group Policy model pickers, so
their table lives in `foundation/endpoint-phase/endpoint-phases.ts`: Running positive, Failed serious, Pending /
Degraded / Deleting / Paused notice, Deploying / ModelDownloading outstanding, Deleted neutral.

## Detail fields

A kind describes its show-page fields once in `domains/<kind>/lib/detail-fields.tsx`, one
`field(label, source, { span }?)` call each (`foundation/scene/detail-field.ts`): `label` is an i18n key, verified by
`tools/check-i18n-keys.cjs` like a `t("…")` call; `source` is `(record, t) => value` or `{ render: (record) => node }`.
`foundation/scene/DetailFields` lays them out as `ShowPage.Row` cells in the four-column grid, or as `ShowPage.Meta`
items with `inline`. `foundation/type/FieldValue` alone decides how a value is shown, by runtime type: null,
undefined, `""`, empty array and empty object are `EmptyValue`; a boolean is `common.values.yes|no`; a number is
formatted for the resolved language; a string is shown as is, keeps its line breaks and may wrap anywhere; an array
is joined with `, `; a plain object is `key=value` chips. Meaning beyond the type goes through `render` to a role
piece (`Timestamp`, the kind's status component). Show pages use it for their field rows and header metas; a field
that needs another domain's component takes it as a renderer from the page. Tests: `type/FieldValue.test.tsx` (per-type rules), `scene/DetailFields.test.tsx`
(wiring); a kind's fields are tested in its `lib/` with `testing/detail-fields.ts` (`fieldKeys`, `fieldValue`).

`EmptyValue` owns the missing-value character and colour. A formatter returns a real display value or `null`; the
component that finally renders the value chooses `EmptyValue`, so a string cannot bypass its tone. `EMPTY_VALUE` is
limited to non-render contexts such as a native input placeholder or a stable data key. `tools/check-empty-values.cjs`
(pre-commit and CI) rejects literal `-` / `—` values and uses of the string constant unless the line above carries
`// empty-value-ok: <reason>` (punctuation, parser delimiters, non-render slots).

`foundation/role/ConnectionTestResult` shows a last connection test (`{ok, time}`): `common.connectionTest.ok`
(positive text) or `.failed` (serious text) with the relative time, `.never` when there is no test or no time.
Used by Log Sink and Identity Source. Tests: `role/ConnectionTestResult.test.tsx`.

## Search filter

`foundation/type/SearchFilter` is the toolbar filter that picks one value from a searchable list: a no-filter entry
(`""`), local case-insensitive substring search over an option's `searchTexts` (the value by default), and a selected
value that is no longer listed kept in the list. Picking the selected value again clears it. `allowTyped` also offers
the typed text; without it, `emptyLabel` says that nothing matches. A kind supplies the options and labels only. Other
props and the ref go to the trigger button, so it also works as a form field. Used by the access log and the dataset
form (endpoint, model, API key) and by Model Usage and Cost (model). Tests: `type/SearchFilter.test.tsx`.

## Activity center

Long-running work the user starts and may leave the page for (model uploads; later cluster upgrades, batch imports)
reports to one place: `foundation/lib/activity.ts` (store) shown by `foundation/components/ActivityCenter.tsx` in the
top bar, left of the theme toggle. Use it for a task that outlives the dialog or page that started it; a request that
finishes while its form is open keeps its own spinner and toast.

- `activity.upsert({ id, title, status, progress?, weight?, detail?, href?, actions?, notify? })` adds or
  replaces the task `id`. `status` is `running | waiting | paused | succeeded | failed | canceled | attention`;
  `paused` is listed in progress but does not run. `attention` is work that waits for the user (an upload to continue):
  it is neither in progress nor ended, so it is not counted, shows no toast and does not mark unseen; the producer
  removes it once handled. `progress` is 0–100 (clamped; absent while unknown); `weight` is how much the task
  counts in the overall progress (bytes for an upload); `detail` is one caller-written line (speed, time left, error);
  `href` adds "Open"; `actions` are `{ label, onSelect, destructive?, confirm? }` buttons (retry, pause, cancel), and
  `confirm: { title, description?, cancelLabel? }` asks in a `scene/ConfirmDialog` before `onSelect` runs.
  `activity.remove(id)` drops a task.
  `activity.show(id?)` opens the center, scrolled to and highlighting `id`.
- `useActivities()` gives `{ needsAction, inProgress, recent, unseen }`: `attention` items, then running, waiting and
  paused tasks, each in start order; ended tasks newest first, kept in memory for this tab only and capped at
  `RECENT_LIMIT` (20). Upserting an ended task as running again moves it back. Persisting a task across reloads is the producer's job.
- The trigger is a quiet icon when nothing is in progress, with a dot: serious when a task that ended since the center
  was last opened failed, else notice while `attention` items exist, else positive for other unseen ends. The notice
  dot differs from the unseen one because it stays until the work is handled, while unseen ends clear on opening.
  While any task is in progress it widens to a pill (and shows no dot) with a ring for the mean progress of all of
  them, paused included (`overallProgress`: weighted when every task that reports progress gives a positive `weight`,
  plain otherwise), and the count of running and waiting tasks. When every task is paused the pill is neutral and
  shows a pause icon and the paused count. It animates only on change.
- Reaching `succeeded` or `failed` from an active state shows one sonner toast (title, `detail` or the status) with a
  "View" action that opens the center at the task. `canceled` shows none. A producer passes `notify: false` while it
  shows the outcome itself, such as in its own open dialog.
- The popover lists "Needs action" first, then "In progress" and "Recent"; an `attention` row shows no status text,
  since the group title says it.
- Tests: `lib/activity.test.ts` (grouping, ends, cap, unseen, paused, attention, weights),
  `components/ActivityCenter.test.tsx` (wiring, confirm, running / paused / mixed pill, needs-action group and dot).

## Concepts

Besides the layers (`type/`, `role/`, `scene/`) and the app shell, `src/foundation/` holds one directory per data
concept that two or more kinds read. Domains may not import each other (`no-L2-cross-domain`), so such data lives
here, named after the data rather than after a file kind. `yarn ddu:check` reads this list and fails on a foundation
directory it does not name; a module only one kind uses belongs in that kind's domain.

- `accelerator/` — accelerator observations, device allocation and placement capacity (see Accelerator resources).
- `ai-traces/` — AI gateway trace rows, their queries and the access-log filters (AI Traces, API Key, Dataset).
- `alert/` — how an alert's name and severity read: `alertNameText`, `alertSeverityPhases`, `AlertSeverityBadge`
  (Alert, Alert Rule).
- `api-key-reference/` — an API key as other kinds refer to it: its label, link and picker, and the workspace's keys
  (API Key, AI Traces, Model Usage, Dataset).
- `cache-version/` — cache runtime versions and the engine versions each supports (Cluster, Endpoint).
- `endpoint-phase/` — endpoint status phases and their tones (Endpoint, Cluster, External Endpoint, model pickers).
- `grafana/` — Grafana dashboard configuration, URLs and embeds (Dashboard, Cluster, Endpoint, External Endpoint).
  Embeds and full-dashboard links append `d/<uid>` and query parameters to the root-relative `grafana_url` returned by system info. The browser resolves both on the current origin.
- `license/` — the installed license and its usage limits (License, Workspace Policy), plus the authenticated
  app shell's subscription expiry tip. `subscription-expiry` owns the `Expired + SUBSCRIPTION` rule;
  `SubscriptionExpiryTip` links to `/license`, polls the shared query every 60 seconds, and has no dismiss action.
  `useLicense` accepts a polling interval only for observers that need it; other consumers do not start timers.
- `model-reference/` — a model as other kinds refer to it: registry models and versions, the workspace's invocable
  models, model source, and the option groups and badge that show them; its registry error body (reasons,
  `references`, `problems`) is shared by the model routes and the inbox routes.
- `oem-config/` — the OEM branding record (OEM Config, login, app shell).
- `server-locale/` — the languages the server writes text in, with their messages (Alert, Alert Receiver); see
  Server locales.
- `recipe/` — model catalog recipes: types, composition, VRAM estimate (Model Catalog, Endpoint).
- `service-account/` — application (ServiceAccount) error codes (Service Account, API Key).
- `token-quota/` — token quota amounts, units and periods (see Token quotas).

## Server locales

Text the server also sends elsewhere (webhook summaries today) has one source: the server's catalog,
`GET /api/v1/locales` (any signed-in user; `{fallback, locales: [{code, nativeName, messages}]}`, sorted by code;
ETag with `Cache-Control: no-cache`). The UI ships no copy of it and names no language: the list is whatever the
server build registers.

- `useServerLocales()` (`server-locale/use-server-locales.ts`) reads it with `useCustom` once per page load:
  `staleTime: Infinity` (the browser revalidates by ETag on reload), endless background retries with the library's
  backoff, no error notification. `ServerLocalesPrefetch` mounts it in the signed-in shell (`DefaultLayout`), so it
  loads alongside the first page's own requests and stays cached.
- On success every locale's `messages` is added to the i18next namespace `server` (`SERVER_NAMESPACE`,
  `addServerLocales`), so the server's keys never clash with the UI's `translation` keys. `t(key, { ns: "server" })`
  follows the UI language; a language the server lacks falls back to `en-US` (i18next `fallbackLng`). All languages
  arrive at once, so a language switch needs no request.
- The hook returns `locales` (empty until the first answer), `isWaiting` (true until the first answer or first
  failure; a page joins it to its own loading state) and `isLoaded`.
- `preferredServerLocale(locales, uiLanguage, fallback)`: the UI language when the server has it, else the fallback.
  `usePreselectServerLocale(form, name, enabled)` writes it into a blank form field once the list arrives, with
  `setValue` (the form does not count as changed); a chosen value is kept.
  `serverLocaleLabel(locales, code)`: the locale's `nativeName`, else the code.
- `ServerLocaleSelect` (form): options `nativeName` / `code` from the hook; a stored code the server no longer has is
  kept as an option labelled with the code. Disabled, with the shared `loading` text, until the list arrives.
  `ServerLocaleName` (detail): `serverLocaleLabel` through `FieldValue`.
- Tests: `server-locale/server-locales.test.ts`, `server-locale/use-server-locales.test.tsx`,
  `server-locale/ServerLocaleSelect.test.tsx`.

## Token quotas

API Key and Group Policy use `foundation/token-quota/token-quota.ts` for amount/unit conversion, periods and display.
`splitTokenQuota`, `toTokenCount`, `formatTokenQuota` and `formatQuotaResetsAt` are tested in `token-quota.test.ts`;
forms permit blank as unset and require a positive safe integer after unit conversion. `formatQuotaResetsAt` shows a
reset timestamp as local date and time and a bare date (older backends) as is. Backend validators accept positive int64 limits
(`api.validate_api_key_limits` in `099_apikey_per_model_quota`,
`api.group_policy_normalize_token_quota` in `133_group_policies`).

## Row writes

Organization, Service Account and Group Policy use `foundation/scene/use-row-write.ts:useRowWrite` for custom
PostgREST writes with `Prefer: return=representation` and automatic notifications disabled. An optional `onNoRow`
turns empty PATCH/DELETE representations into an error; it does not distinguish RLS refusal from concurrent removal.
Resource list invalidation and extra invalidation are caller options. Tests: `scene/use-row-write.test.ts`.

A resource that is cancelled through `spec.cancel` (Dataset, Benchmark) uses `foundation/scene/ResourceCancel.tsx`:
`ResourceCancelProvider` asks and sends the whole spec, because PostgREST replaces a composite column as a whole; the
caller gives the texts and decides which records can be cancelled. Tests: `scene/ResourceCancel.test.tsx`.
`scene/ErrorDetail.tsx` shows the backend's own text of a failure below the page's translated sentence.

## Workspace selection

`foundation/hooks/use-workspace.ts` serves workspaced resource lists and forms. `useWorkspaceOptions` reads
`workspaces`, name ascending, 100 rows per request; search uses `metadata->>name` contains on the server.
`useWorkspaceSearch` debounces searches and labels options with technical names. `WorkspaceField` retains a selected
option absent from the search results; `allOption` lists "all workspaces" (`ALL_WORKSPACES`) first. Tests: `use-workspace.test.ts`, `WorkspaceField.test.tsx`.

`useWorkspace` prefers the URL workspace, including a name absent from the returned rows. Without a URL it accepts
the `__workspace__` local-storage preference only if present in the first options page, otherwise `_all_`.
Only list routes copy URL selection into storage. Loading is returned separately; selection does not await it.
`WorkspaceSelect` navigates workspaced list routes and displays their show-route selection.

`isValidWorkspace` checks only nonempty and not `_all_`; it does not validate syntax, existence or permission.
`dataProvider.getList` adds a workspace filter only for a concrete selection on a workspaced resource;
`getOne` and update use the supplied workspace for workspaced name lookups. Global resources receive no such filter.
These are query/form decisions, not API authorization: `api.validate_metadata_workspace` (`004_required_fields`)
checks required text, DNS-style format and length on attached resource triggers, and resource policies call
`api.has_permission` (`001_rbac`, later policy migrations). The selection neither creates a Workspace nor grants access.

## Menu and route permissions

A resource whose meta names `requiredPermission` is listed in the menu only for a user holding it, and its route is
wrapped in `PermissionGate` with the same permission. Both take one scope (`permissionScope` in the meta, `scope` on
the gate; `useScopedPermission`), and so does any other control that must agree with them:

- default (`any`): `has_permission_in_any_scope` (`useHasAnyPermission`): a global, OrgUnit-scoped or Team-scoped
  grant counts; a workspace-scoped grant does not.
- `global`: only a global grant counts (`useHasGlobalPermission`), for a page whose API checks exactly that.
- `workspace`: for data kept per workspace, which the API checks with `has_permission` and the row's workspace
  (`useHasWorkspacedPermission`). A global grant is asked first and counts everywhere. Then, with a workspace
  selected, a grant in that workspace; in the all-workspaces view, a grant in any workspace on the first page of the
  workspace picker, asked four at a time until the first grant. A grant in a workspace past that page counts once
  that workspace is selected. Each answer is kept 60 s.

A resource with `hide: true` and another entry as its `parent` is a page of that entry (Log Forwarding under Access
Log, Model Prices under Cost, Alert Rules and Alert Receivers under Alerts). It keeps its own URL, permission and
route gate, and its pages keep the entry highlighted. The entry opens the first page the user may open, its own first,
then the hidden ones in resource order; each is asked only after a no to the one before (`AppSidebar`). The entry's
page leads to its hidden pages with a button, or with `scene/ResourceTabs.tsx`, which links all of them on each page:
only the ones the user may open, and nothing when a single one is left. A breadcrumb level the user may not open stays
as plain text (`AppBreadcrumbs`). All of them read the permission from the resource meta (`scene/resource-nav.ts`).
Tests: `components/AppSidebar.test.tsx`, `components/AppBreadcrumbs.test.tsx`, `scene/ResourceTabs.test.tsx`.

A menu group is listed while one of its entries, or of their hidden pages, may be: entries in the `workspace` scope are asked in that scope, the
others in any scope. Every check is undecided while it loads, so no entry shows before its answer, and denies on an
error. These gates decide what the UI offers; the server checks every request.

## Accelerator resources

`useSystemApi` reads accelerator capabilities from `GET /api/v1/system/info` alongside
`capabilities.cluster_cache_providers`. `capabilities.accelerators` is keyed by accelerator
type. Each capability declares `cluster_types`, `min_cluster_version` and an optional
`requires` list. An omitted or empty list adds no requirements. Each direct dependency
must be enabled, but does not need a separate plugin declaration. Only capabilities with a
cluster setting need explicit opt-in.

`NodeResourceStatus.unschedulable` reflects the Kubernetes Node flag independently of readiness.
An observed node flag that differs from the requested policy is displayed as applying.
Inventory and current resource usage include cordoned nodes.

`DeviceResource.unschedulable` reflects the per-device policy observed by the accelerator plugin.
Only explicit `true` excludes a node or device from new placement based on observed policy.
Missing, null and `false` allow scheduling. Hardware health, physical inventory, observed
usage and current allocations remain independent of the scheduling policy.

Kubernetes reports optional `status.resource_info.node_resources[name].labels`
from Node metadata. The node map key is the Node name. A hostname label may
have a different value. Missing label data is unknown, while a present key can
have an empty string value. `foundation/type/node-labels.ts` orders
`kubernetes.io/hostname`, then `neutree.ai/` keys, then other keys.
`GET /api/v1/system/info` reports `capabilities.reserved_node_labels`, the component-owned keys that are
read-only in the node editor. Placement uses the full observed label map.

Cluster and Endpoint share `gpu-device-resources`, `accelerator-observations` and `GpuObservationCard`. Backend
observations: `observations.RegisterRoutes` / `handler` (`internal/routes/observations/accelerators.go`), `Snapshot` and
metric samples; read permission follows the resource. Allocation snapshots use `v1.ClusterResources` and
`v1.EndpointResourceStatus`; placement is a UI estimate, not backend admission (`validateEndpointResourceShape`).
Cluster snapshots include replica accelerator metrics only with Endpoint read access. CPU and memory usage
are queried on Endpoint snapshots only. `role/ObservationStatus` shows the general notice
(`observations.resourceStatus.*`); the GPU details sheet uses `observations.status.*`.

`SchedulingStatus` shows node and GPU scheduling independently of health. `ObservedGpu.schedulingState` carries the
read-only state into the shared details sheet. Callers with a requested policy can show pending changes
and unconfirmed observations. Without either policy or observation, no scheduling label is shown.

`calculateGpuPlacementCapacity` handles CPU-only, full, fractional and vGPU requests. Only absent/empty node maps are
unknown; partial snapshots exclude missing dimensions/devices rather than disabling checks. Zero requests pass.
Comparisons tolerate 1e-6 drift; vGPU memory also accepts the one-decimal GiB display bucket. Search limits bound GPU
capacity estimates; CPU-only capacity uses resource bounds directly. `maxCpuPerReplica` / `maxMemoryPerReplica` are
maxima among GPU-eligible nodes. `addBackEndpointDeviceAllocationsToNodeResources` credits observed ownership
(devices, and each replica's reported `cpu_cores` / `memory_gib` on its node), capped at allocatable values. When a
node reports `available`, CPU and memory fields omitted for zero default to zero before adding back reservations. An
absent `available` pool stays unknown. Unknown nodes/devices gain nothing. Full-card availability uses the same shared
check. Tests:
`foundation/accelerator/gpu-device-resources.test.ts`; callers retain their own validation policy.

`actualUsageMarkerState` hides zero/negative actual VRAM, marks known reservation excess serious and otherwise uses the
neutral marker. Missing readings stay empty; zero remains a numeric reading. The card's and GPU details bar's actual
tick always uses the physical-card scale. Endpoint allocation segments remain categorical fills; hover and focus never
subdivide them or change the tick's denominator. Endpoint composition and actual usage instead use
`EndpointAllocationUsage` in the popover and expanded detail row. The local scale shows the reservation composition with
actual usage marked on it. Usage past a reservation (`reservationOverage`) widens that scale to usage and appends
serious stripes. A positive excess that would round to `0.0 GiB` displays as `<0.1 GiB` (`formatReservationOverage`);
the raw MiB value still decides whether excess exists. One allocation popover is open at a time. Hover and keyboard
focus open it after a short delay; either one keeps it open when the other ends, and leaving another segment returns to
the focused one. Escape dismisses it. A segment that disappears closes its popover, which stays closed if the same
Endpoint returns. The GPU details sheet labels the physical live reading as actual usage (observed VRAM / physical) and
keeps the allocation reading (allocated / physical) separate.
An Endpoint segment's usage (`endpointAllocationUsedMiB`) sums its replicas' samples on that card and is unknown unless
every replica has one; the expanded Endpoint row (`replicaUsage`) totals the replicas that report. The card's physical
reading never stands in for either, even when the Endpoint has the card's only allocation.
`GpuObservationCard` and the details sheet label utilization as the device's; the Endpoint card's replica-scoped
labels are in the endpoint contract. Where `deviceReadings` falls back to the Endpoint readings (no device gauge, or the
Endpoints report more memory), the figure is the busiest replica (`allocationFallbackReadings`) under the device label.
Tests:
`foundation/accelerator/accelerator-observations.test.ts`, `foundation/accelerator/GpuObservationCard.test.tsx`.
