# Endpoint contract

Backend: `v1.Endpoint`, `EndpointSpec`, `EndpointStatus` (`api/v1/endpoint_types.go`); `api.endpoints` (`003_resources`,
`024`, `109`). `RegisterEndpointRoutes` (`internal/routes/proxies/endpoint_proxy.go`): GET/POST/PATCH, with
`validateEndpoint` before writes. Permissions: endpoint read/create/update/delete/trace-read and model:invoke (`003`,
`022`, `060`, `134`). Refine: `endpoints`, workspaced, key `metadata->name`. Backend: `origin/main@062192f6`. Paths are
domain-relative; validators: `internal/routes/proxies/endpoint_validation.go`.

## Type

UI: `types.ts`, shared serving types; form defaults; unmasked, user-owned/editable unless noted.

| path | type | required/default | owner/edit exception | backend rule |
|---|---|---|---|---|
| `id`, `api_version`, `kind` | integer, strings | serial, v1, Endpoint | server id; no input | primary key; NOT NULL headers |
| `metadata.name`, `.workspace` | strings | blank name; selected workspace | locked | workspace-unique name; metadata validators |
| `metadata.display_name`, `.labels`, `.annotations` | string, maps | absent | preserved; no general input | `v1.Metadata` |
| pause label, catalog annotations | strings | absent | action-owned | `computeTogglePayload`, `buildCatalogOriginAnnotations` |
| `spec.cluster` | cluster name | required; blank | locked on edit | `validateEndpointPatchClusterImmutable`; 10225 |
| `spec.model` | ModelSpec/null | default empty fields | task retained for model-free engines | `validateEndpointModelSource` |
| `spec.model.registry`, `.name` | strings | downloader required; blank | editable | `validateEndpointModelSource`; 10229 |
| `spec.model.version`, `.file` | strings | optional; blank | editable | default version resolution; file selector |
| `spec.model.task` | string | UI required; blank | engine-derived or selected | gateway task routing; no write enum |
| `spec.engine.engine`, `.version` | strings | required; blank | editable | `validateEndpointEngineRef`; 10232/10233 |
| `spec.resources.cpu`, `.memory`, `.gpu` | string/null | optional; zero strings | numeric form values | `ResourceSpec`; memory in GiB |
| `spec.resources.accelerator` | string map/null | optional; blank | editable | type/product required when declared; 10108/10230 |
| accelerator `virtualization.memory_mib` | positive integer string | vGPU required | GiB form input | `validateEndpointVGPUMemorySpec`; physical memory ceiling |
| accelerator `virtualization.core_percent` | integer string | optional; blank unlimited | 0 input omitted | `validateOneToHundredPercentResource`; 1..100 |
| `spec.replicas.num` | integer/null | API optional; form 1 | edit and pause action | `validateEndpointReplicaCount`; nonnegative |
| `spec.deployment_options` | JSON map | scheduler.type consistent_hash | editable | JSON map |
| `spec.variables`, `.env` | JSON map, string map | engine_args map, empty env | editable | JSON/string values |
| `spec.kv_cache` | provider/options object/null | absent | runtime switch | `kvcache.Validate`; SQL 22023 |
| `status.phase`, `.service_url`, `.served_models` | string, string, ordered strings | absent | read-only | controller phase/models |
| `status.resources.replicas[].cpu_cores`, `.memory_gib` | number/null | absent means unknown; explicit 0 means no reservation | read-only; cores / GiB | actual scheduler reservation, independent of spec (neutree#806) |
| `status.resources`, `.kv_cache`, `.error_message`, `.last_transition_time`, `.model_download_completed_hash` | objects, strings | absent | read-only | `EndpointStatus`; runtime observation |
| `status_sort_priority` | integer | generated | server; no write | `100_endpoint_status_sort_tiers` |

Metadata validators (`004`): DNS-style names, maximum 63 characters; 10001..10006. `api.validate_endpoint_cluster_name`
(`013`) requires cluster (10010). `validateEndpointCreateDeployTarget` checks cluster/engine/version existence. PATCH
rechecks engine when spec is supplied and forbids cluster changes. `buildPostgrestEndpointPatchValidationNew` validates
replacement composites. Empty model version is legal (`045`, `091`); `getDeployedModelRealVersion`
(`internal/orchestrator/util.go`) resolves hub defaults/latest BentoML. `api.validate_endpoint_model_name` (`091`)
checks slash-separated names (10105). `ModelSpec.Info` is advisory; status hash alone does not prove download
completion.

Active accelerators require positive GPU counts: SSH tenths below one, otherwise integers; Kubernetes integers.
`validateAcceleratorProductSupported` fails open on absent product metadata; empty products reject all.
vGPU needs Ready, enabled Kubernetes virtualization and supported keys (`validateEndpointVGPUCluster`,
`validateEndpointVGPUResourcesSupported`). Absent capabilities fail open; empty supports none.
Per-card memory has a physical ceiling; placement capacity is left to scheduling.
Admission requires the cluster-reported product key exactly. No accelerator is the CPU path (`HasAccelerator` needs a
type and a positive count); the form and submit transform both normalize `gpu` to `"0"`.

## Roles

- Shared columns/time/empty: `useMetadataColumns`, `Timestamp`, `MetadataTimestampMeta`, `EmptyValue`.
- Workspace mechanics: `src/foundation/contract.md`, “Workspace selection”.
- Status mechanics: `src/foundation/contract.md`, “Status tone”; the table is `foundation/endpoint-phase`
  (`endpointPhases`), shared with the kinds that show an endpoint; unknown has no tone.
- Model/engine/task: `EndpointModel`, `EndpointEngine`, `ModelTask`. `lib/endpoint-display-model.ts` decides what they
  show: `endpointModelRef` (no name, no model; `name:version`), `engineRefLabel` (`engine:version`, bare name without a
  version, empty without a name; the review summary uses it too). Tests: `lib/endpoint-display-model.test.ts`.
- Summaries: `lib/endpoint-display-summary.ts` holds replica counts (`replicaCount` stored, default 1;
  `requestedReplicas` form, at least 1), the KV cache timeout default (5s), the review rows
  (`endpointConfigurationSummary`) and the catalog resources card view (`requestedResourcesView`). Tests beside it.
- Resource units: `normalizeEndpointResourcesForForm` and submit share `getVgpuVirtualization` decoding.
  Tests: `lib/endpoint-form-helpers.test.ts`, `lib/vgpu.test.ts`.
- Structured arguments: `parseStructuredArgument` serves submit and `EndpointAdvancedParameters`; colocated tests.
- Runtime allocations: `lib/resource-status.ts`, `EndpointRuntimeResourcesCard`; their tests.
- CPU/memory usage (`lib/resource-usage.ts`; colocated tests): one row compares the Endpoint's monitored total with its
  scheduler reservations, never the spec's request. Each replica counts once whatever its GPU count; the row is hidden
  when no replica is reported. Samples match node, replica and container. The newest instance/container ID pair is the
  current runtime; two at the same newest timestamp are ambiguous. The backend derives cores from the CPU counter and
  drops stale samples; the UI orders by scrape time only. Memory is the container working set. A missing or ambiguous
  value makes that total unknown. Percentages use unrounded values, need a positive reservation and cap at 100; an
  excess below the display step reads `<0.01` cores or `<0.1` GiB. Fills follow the first displayed GPU allocation (the
  default GPU tint without one) and turn orange above the reservation.
- Runtime utilization (`lib/replica-usage.ts`): a card shows this Endpoint's replica reading
  (`neutree_endpoint_replica_accelerator_utilization_ratio`), not the device's. `cardReplicaUtilization` takes the
  busiest replica on a shared card, labelled as a peak with each replica's reading in a tooltip; one replica keeps a
  neutral replica label. `utilizationAcrossGpus` gives the multi-card average / peak. Both stay empty unless every
  replica or card has a reading.
- Performance trends: `lib/performance-trends.ts`, `lib/performance-format.ts`; colocated tests.
  `EndpointPerformanceTrendChart` uses its existing local `TrendPlot` for single and split latency series.
- Playground: `usePlaygroundModels`, `lib/chat-helpers.ts`, `lib/rerank-helpers.ts`; serve-proxy path
  `lib/playground-target.ts`; colocated tests.

## Scenes

- List (`src/pages/endpoints/list.tsx:EndpointsList`): name, workspace, status, model/source, task, engine, cluster,
  created, actions. Server name search, task filter, sortable/hideable columns, batch delete.
- Default ordering: status_sort_priority ascending, created descending. Migration `100` ranks active/unknown 0,
  Paused 1, Deleting/Deleted 2. Rows offer edit/delete, pause/resume and save as catalog.
- Show (`src/pages/endpoints/show.tsx:EndpointsShow`): model, engine, cluster, configuration, runtime and provenance.
  Next to the status, the count of the endpoint's active alerts (Alert contract, `EndpointActiveAlerts`).
  Header fields are `DetailFields inline` over `lib/detail-fields.tsx` (Foundation "Detail fields"):
  `endpointIdentityFields` (model, source, task, engine, catalog only when annotated, cluster link) before the access
  summary, `endpointRuntimeFields` (served models or the empty marker, replicas defaulting to 1, scheduler only above
  one replica) after it. Polls basic 15s, cluster 30s. Lookups, inactive phases (Paused, Deleted), the Ray Serve
  application URL, shown engine parameters (ZCache adds the reported kv_transfer_config) and the KV cache section
  (`endpointKVCacheSummary`: hidden unless the cluster has ZCache on and the endpoint uses ZCache or none) are in
  `lib/endpoint-display-show.ts`; tests beside it.
- Create/Edit: `EndpointDeploymentForm` / `useEndpointForm`; on-touch validation and final global validation. Replicas
  belong to the resources step, including review and server-error navigation; no catalog reapplication on edit.
- Create: manual unless model_catalog hash query; registry-model links prefill identity. Ordinary catalogs merge
  defaults; recipes compose variant/features. Cluster stays independent. The catalog preselect, the registry-model
  prefill are seeded once from this visit's fetch (`src/foundation/contract.md`, "Form seeding"), so a catalog saved
  minutes earlier is not prefilled from the cached list. No engine is chosen automatically: Engine and Version stay
  empty unless a Catalog supplies them.
- Engine and accelerator (`engineAcceleratorNotice` in `lib/endpoint-form-model.ts`): neither filters nor sets the
  other. Picking an engine sets Version to its newest listed version, which the user may override. A version without
  image metadata shows an unknown-compatibility warning and stays usable. A version whose images exclude the
  accelerator keeps both values and shows a full-width notice on Resources and Runtime; Next stays available, Review
  counts the conflict once under Runtime, and submit blocks and returns there. When the engine supports none of the
  cluster's accelerator types, Resources shows a non-blocking notice and the CPU path stays open.
- Edit: `normalizeEndpointRecordForForm` prefills; name/workspace/cluster locked; other loaded fields retained.
  `endpointReviewChanges` blocks unchanged Save.
- Pause/resume: `EndpointPauseAction` asks first in a confirmation held by `EndpointPauseProvider` (outside the
  menu); cancel sends nothing, and resume names the replica count it restores. On confirm a whole-record PATCH
  changes only replicas/labels; pause stores old count and sends zero; resume restores positive stored count or one
  and removes the label. No form transform.
- Scale/engine/version use edit; no separate RPC. Edit mechanics: `src/foundation/contract.md`, “Edit PATCH”.
- Delete: `src/foundation/contract.md`, “Soft delete and force”. No reference pre-check; `endpointValidationSoftDelete`
  skips admission.
- `EndpointController.performDeletion` removes gateway/runtime; force advances failures (`updateStatusOnError`);
  `handleDeletion` removes Deleted rows next reconcile.
- Save as catalog: `buildCatalogFromEndpoint` sends a flat ModelCatalog with model/engine/resources/options/args/env;
  cluster/replicas/KV cache/provenance absent. Tests: `lib/save-as-catalog.test.ts`.
- YAML mechanics: `src/foundation/contract.md`, “YAML import and export”; Endpoint is exportable without credentials.
- Quick start: `src/domains/dashboard/contract.md`, “Quick-start payload differences”.

## Monitoring and capacity

`useEndpointPerformanceTrends`: GET `/endpoints/<workspace>/<name>/performance-trends`, preset window or Unix-second
start/end; 15s preset polling unless paused. `observations.RegisterRoutes` requires endpoint:read.
`EndpointPerformanceCard` reads window latency and hit-rate statistics from `summary`. Its formatters return `null`
when a measurement is absent, and the final text renders `EmptyValue`.
The Basic tab always shows the local L0 cache hit rate and trend. It also shows L1 when the cluster enables ZCache
and the endpoint uses it. The runtime replica index appears only for multiple replicas when at least one spans
multiple devices or nodes.
Current token throughput uses the latest trend row. Axes use the response bounds.
`performanceTrendsHandler` returns rolling series and a summary evaluated at the selected end. Custom ranges span up to 30 days.

The form keeps cordoned nodes visible in the resource panel. It excludes nodes requested through
`spec.nodes[].disable` or reporting `unschedulable: true` from new placement, including cache pools and
resource credits when editing. An empty candidate set from a known inventory yields zero capacity.
The form excludes devices listed under `spec.nodes[].cordon_devices` while the plugin synchronizes the policy.
It also excludes devices still reporting `unschedulable: true` after a restore request. Existing replica allocations stay visible.
Deployment GPU cards keep scheduling permission separate from request fit. A disabled GPU with no
allocation does not show an allocated label. Runtime GPU cards and their details show the cluster's
reported scheduling policy independently of hardware health. The form and runtime cards compare
the observed `unschedulable` flag with the requested policy. They show `Applying` during a mismatch.
The absence of a node policy means scheduling is requested. A GPU that is still blocked then shows `Applying`.
`getSchedulingResources` applies pending node and device restrictions to placement candidates.
The panel uses these candidates for request fit, including before a request is configured.
Editing credits the endpoint's current allocations without lifting restrictions. The original
inventory remains visible even when no node is eligible.

Shared placement/observations: `src/foundation/contract.md`, “Accelerator resources”. The form's request rules live in
`lib/endpoint-form-capacity.ts`: `endpointFormCluster` (cluster type, vGPU support, node count),
`endpointEditCredit`, `endpointRequestCapacity` (allocation mode, card figures, verdicts, input ceilings),
`gpuCapacityMessages` and `reviewCapacityMetrics`. Edits credit only observed same-cluster allocations on eligible
nodes/devices. CPU and memory credit comes from reported replica reservations, never spec × replica count, so a backend
that omits them gives a more conservative result. A Running edit with no reported replica placement, same cluster
and cache, and a request within its current allocation skips the placement check (`isRequestWithinAllocation`).
Without snapshots, legacy aggregate checks apply. Empty cache pools fail positive requests. CPU/memory input ceilings
retain values above the per-node maximum. Virtualization edits (unsupported keys dropped, memory aligned to the shown
GiB, typed memory/core) and accelerator reconciliation with the cluster inventory: `lib/endpoint-form-resources.ts`.
Reconciliation (`reconcileAccelerator`) renames a catalog product alias to the one cluster product it
matches (`canonicalAcceleratorOption`: exact name first, then name tokens; a catalog accelerator with a type and no
product matches every option of that type), so labels, capacity and the payload use the cluster's key; an unmatched or
ambiguous alias is cleared with the GPU count for the user to choose.
Tests beside each; the hook tests prove the wiring.

## Submit and reopen

Every spec update replaces the full desired spec, including pause and resume.
Omitting `spec.placement`, sending null or leaving both selectors empty clears
the user's constraints. Metadata-only writes leave the stored spec intact.
Use the latest CLI when updating endpoints. The UI ships with the API.

Kubernetes accepts `spec.placement.node_selector` (all custom labels must match)
and `device_selector` (node and physical device IDs) independently or together.
The effective pool is their intersection with template and cache constraints.
Manual selection uses the plugin's `device_placement` requirements from
`GET /api/v1/system/info` under `capabilities.accelerators`, the running cluster version (minimum
`v1.3.0` for HAMi device placement) and the dependencies in `requires`. HAMi requires
accelerator virtualization to be enabled.
Component readiness does not control device choices. The separate `device_cordon` gate does
not apply to placement. Existing selections remain removable if the capability is unavailable.
The optional label picker uses observed custom labels only. Keys are short names without a slash.
Native Kubernetes labels, including the hostname, are not selectable. Values are unique
per key and counted across nodes satisfying the other labels. Picking the same
key replaces its value. Empty values match only nodes carrying the key.
An empty label map cannot match any nonempty selector. With missing label data,
preserve existing selections and defer unknown matches to
the scheduler. With known labels, exclude mismatches from the capacity check,
keeping previously selected devices visible and removable. An empty
intersection blocks submission. Core renders hard scheduling constraints without
querying live capacity or device registration. Unsatisfied constraints can leave Pods pending.
Automatic device selection clears only the device selector. Manual selection
groups physical devices by node and supports search by node, index and ID.
Changing replica count, card count above zero or allocation mode preserves
the pool. Clearing the accelerator or requesting zero cards clears the pool.
The UI checks per-node capacity on selected parent cards using allocatable device
shares and retains CPU and memory limits. A busy device can be selected.
Missing selections remain removable. A cluster change resets placement and a
product change clears devices only. The review and detail views show the request
separately from actual allocations. A placement-only change enables Save on the
resources step. Reordering label keys, nodes or device IDs alone does not.
Catalogs never inherit placement. The basic tab displays configured labels and
candidate device IDs grouped by node in a Placement section, including when
paused. Kubernetes endpoints with no constraints show unrestricted labels and
automatic selection. SSH endpoints omit this section.

`useEndpointForm.refineCore.onFinish` clones values, runs `transformEndpointValues` and forwards the record. Resource
numbers become strings; replicas becomes a number; GPU zero removes accelerator and no accelerator forces GPU zero;
vGPU memory/core flatten; memory_percent, core-only virtualization, empty values and custom accelerator keys disappear.
JSON object/array strings in engine_args become structured JSON; invalid JSON and scalar strings stay unchanged. Null
resources/replicas/variables survive.

`engineNeedsModelSpec`: submit clears hidden model fields to defaults/null info, retaining task; null stays null.
`buildCatalogOriginAnnotations` records catalog, resolved variant and ordered features under the three
neutree.ai/model-catalog annotation keys. Failed composition blocks save.

Payloads: `hooks/use-endpoint-form.test.tsx`, `lib/endpoint-form-helpers.test.ts`; actions:
`components/EndpointPauseAction.test.tsx`; deletion: shared provider tests.

`RegisterEndpointRoutes` declares no masked fields. Env/arguments resend verbatim; cleared env sends `{}` or `""`
values, null variables stays null. Masking mechanics: `src/foundation/contract.md`, “Masked fields”.

## Descriptions

`useEndpointForm` requires cluster, engine/version, visible model fields, positive replicas and scheduler. Accelerator
is optional. Create checks resolved registry/model existence; unresolved reads skip checks. A missing model is
reported on `spec.model.name`, shown for both model sources. Model aliases label physical
names. Registry changes retain the model name until a successful exact lookup disproves it; version/file/info are
cleared. Model errors open the editor and optional fields. Feature number inputs allow decimals; integer inputs step by
one. Engine selection chooses newest version and text-generation or first task; version tasks override engine tasks
(`lib/endpoint-deploy-engine.ts`). Create prefers vLLM; engine images constrain accelerators. Model and engine writes:
`lib/endpoint-form-model.ts`. ZCache timeout: 0.1..60,
switch default 5 seconds, a typed timeout kept when re-enabled (`lib/endpoint-deploy-kv-cache.ts`);
`kvCacheUnavailableReason` / `checksZCacheRuntime` tests own availability. The review step summarises each step through
`endpointReviewSummary` (`lib/endpoint-deploy-review.ts`): null identities, zero resources, one replica; the review
renderer supplies `EmptyValue` for the identities.
Capacity pools: `lib/endpoint-deploy-resources.ts`; resolved-model summary, variant registry and KV estimate inputs:
`lib/endpoint-deploy-model.ts`. Labels use `endpoints.*` / `common.*`.

## Overrides

- `ModelTask` omits the standalone border token; presentation differences have no recorded reason.
- GPU zero strips accelerator to satisfy positive-count admission; clearing or auto-reconciling the picker also sets
  GPU zero.
- Client capacity checks use the scheduling inventory. Server admission checks the selected
  device pool's static capacity, while the scheduler determines current availability.
- Hidden model data is cleared because users cannot correct fields absent from model-free engine forms (hook comment).
- Recipe verified hardware ranks choices without excluding others (hook comment).
- Allowlist and positive-replica form restrictions: reason unknown.

## Error mapping

Transport: `src/foundation/contract.md`, “Error toast path”; forms suppress automatic notifications.
`endpointServerIssue`: explicit path, duplicate name, code step, else confirm; `lib/endpoint-wizard.test.ts`.
Review shows field errors in their step summaries and server rejections without a field path in the checks section,
including rejections mapped to earlier steps.

| backend code | target or meaning |
|---|---|
| 10216/10219/10222/10227/10230 | resources step; value, percent, readiness, capability, accelerator |
| 10233 | resources step; cluster or engine/version missing |
| 10232 | runtime step; engine required |
| 10229/10234 | model step |
| 22023 | runtime step; KV cache JSON shape |
| ENDPOINT_CACHE_CUSTOM_OVERRIDE | advanced step |
| other ENDPOINT_CACHE codes | runtime step; translated by endpointCacheErrorMessage |
| 10001..10006/10010/10105/10106/10108/10109/10214/10221/10225 | confirm fallback without explicit path |

SQL whitespace check (`029`) owns 10109. Cache translations: `lib/endpoint-cache-errors.ts:ENDPOINT_CACHE_ERROR_KEYS`.
Pause uses cache translations or `getErrorMessage` toast.

## Known deviations

1. Paused edits require positive replicas. UI: `lib/endpoint-form-helpers.ts:validateEndpointValues` rejects zero. API:
   `validateEndpointReplicaCount` and `api.validate_endpoint_replica_count` (`026`) accept zero. Users must resume or
   change scale to save another change on a paused endpoint. Ticket: TBD
2. Untouched edits discard custom accelerator keys. UI: `lib/endpoint-form-helpers.ts:transformEndpointValues` filters
   through `ALLOWED_ACCELERATOR_KEYS`. API: `ResourceSpec.Accelerator` / `api.validate_endpoint_accelerator` (`051`)
   accept string maps; `buildPostgrestEndpointPatchValidationNew` replaces spec without backfill. Users saving another
   change lose API-supplied custom accelerator settings. Ticket: TBD
3. Metadata required markers lack validation. UI: `hooks/use-endpoint-form.tsx:useEndpointForm` resolver validates spec
   alone and registers metadata without rules. API: `api.validate_metadata_name` / `api.validate_metadata_workspace`
   (`004`) require valid identities. Users can submit missing or invalid names/workspaces and receive a server issue
   instead of a field error. Ticket: TBD
4. Human names are hidden. UI: `src/pages/endpoints/show.tsx:EndpointsShow` and `useMetadataColumns` display technical
   names. API: `v1.Metadata.DisplayName` (`api/v1/basic_types.go`) retains human names. Users cannot see or edit
   API-supplied endpoint display names here. Ticket: TBD

## Open points

Reopen tests use select/reset/submit, not live API or real Refine hydration.
ZCache admission and null-model task hydration are unverified; null resources can gain an accelerator.
Custom-key runtime meaning is engine-specific.
