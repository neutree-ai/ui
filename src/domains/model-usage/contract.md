# Model Usage contract

Backend: SQL rows; no Go resource. `api.get_usage_by_dimension` (`152_billing_cost`),
`api.get_usage_by_group`, `api.get_readable_usage_teams` (`136_usage_center`), `api.get_readable_usage_org_units`
(`155_readable_usage_org_units`). Tables: `api.api_daily_usage`,
`api.group_daily_usage`; no analytics view. POST `/api/v1/rpc/` serves reads.
Backend: `origin/main@062192f6`; migrations below are in `db/migrations/`.
UI paths: `src/pages/model-usage/`, display rules in `src/domains/model-usage/lib/`; RPC hooks/types:
`src/domains/api-key/`.

## Type

`ApiUsageRecord`, `GroupUsageRecord` (`src/domains/api-key/types.ts`): server-owned, read-only, unmasked.
`lib/usage-scope.ts:UsageFact` keeps the displayed subset; no edit payload.

| path | type | required/default | backend rule |
|---|---|---|---|
| `date` | date string | each row | daily bucket |
| `workspace` | string | each row | recorded workspace; legacy fallback unknown |
| `endpoint_type`, `endpoint_name` | string/null | legacy type null | recorded endpoint identity |
| `model_name` | string/null | null for legacy or blank | recorded model |
| `usage` | bigint | each row | total tokens |
| `prompt_tokens`, `completion_tokens` | bigint/null | null for legacy key rows | reported split |
| `cache_read_tokens`, `cache_creation_tokens`, `reasoning_tokens` | bigint/null | null until reported | RPC output only |
| `cost_usd` | numeric/null | null until reported | RPC output only |
| key `api_key_id` | UUID | each key row | live or recorded key |
| key `api_key_name`, `api_key_display_name`, `api_key_description` | string/null | null without live key | current key identity |
| group `kind` | User/Team/OrgUnit/ServiceAccount | requested kind | 22023 for another kind |
| group `name`, `display_name` | string/null | identity and label | UUID for owners; technical name for groups |
| group `requests` | bigint | each group row | aggregated request count |

`group_daily_usage_on_aggregated` (`136`) records department/Active Teams at aggregation time, or an application
and its Team without a user/department. Group reads expand current department ancestry and recorded Teams;
these rows overlap. User rows exclude applications; key output lacks requests.

## Query contract

`lib/usage-scope.ts:scopeQueries` chooses filters; `lib/use-scope-usage.ts:useScopeUsage` combines reads.
`useGroupUsage` / `useWorkspaceUsage` serialize without trimming.

| parameter | page value | server application |
|---|---|---|
| `p_start_date`, `p_end_date` | inclusive YYYY-MM-DD range | DATE bounds with BETWEEN |
| `p_workspace` | route workspace | exact recorded workspace |
| `p_kind` | group reads only | User, ServiceAccount, OrgUnit or Team grouping |
| `p_name` | selected owner UUID | exact group result identity |
| `p_org_unit` | department technical name | recorded department in current subtree |
| `p_team` | Team technical name | recorded Team membership |
| `p_direct` | true for direct department or unassigned reads | department alone; without a department, users' usage under none or a deleted one |
| `p_user_id`, `p_service_account_id` | key reads for one owner | current or recorded owner |

All-workspaces `_all_` omits workspace; blank disables reads. Absent filters/false direct are omitted. No
granularity/timezone/model/sort/page parameters. Daily grouping: identity/workspace/endpoint/model; order date
descending, identity/endpoint, then group model.

| scope | group queries | key filters |
|---|---|---|
| Visible keys, null scope | none | none |
| Platform | all users, applications, departments; unassigned users direct | none |
| Applications | all ServiceAccounts | none |
| Department | subtree users/departments; direct users | department subtree |
| Team | users and applications in Team | Team |
| Unassigned | unassigned users direct | direct without department |
| User | UUID; originating group; department or unassigned direct | user UUID and same group/direct filter |
| Application | UUID; originating Team if present | account UUID and same group filter |

Team reads run for the Team/overview tabs and every global Platform view; key reads run for their tab or key detail.
Null scope always reads keys. Comparison uses the preceding equal-length range; refresh refetches current queries. Exact
`modelOf` filtering retains choices/shares; rankings add idle readable members and child departments.

## Permission scope

`ModelUsageList` gates Platform/Applications/Unassigned with `useHasGlobalPermission("workspace:usage-read")` and departments
with `useHasPermission("org_unit:usage-read")`. `useReadableUsageOrgTree` and `useReadableUsageTeams` post `{}` to the
department and Team picker RPCs. The scope tree does not read the `org_units` table, because a usage reader may lack
`org_unit:read`.

| permission or ownership | server-visible usage | page entry |
|---|---|---|
| global workspace:usage-read | all group and key usage | Platform default |
| workspace-scoped workspace:usage-read | directly readable keys in that workspace | Visible keys |
| org_unit:usage-read | rows recorded under readable departments | first readable root |
| team_usage:read | rows recorded under readable Teams | first Team, then first scenario |
| own personal keys | directly readable key history | Visible keys fallback |
| service_account:read | directly readable application key history | Visible keys fallback |

`get_usage_by_group` (`136`) checks global rights, `can_read_team_usage`, or `readable_usage_org_unit_ids`. Unassigned
direct reads require global rights. `usage_filter_org_unit_ids` / `usage_filter_team_id` resolve names; unknown
departments return no rows, unknown Teams can fail permission. `get_usage_by_dimension` (`152`) calls
`can_read_key_usage` (`136`), which accepts owner or workspace usage rights. `can_read_api_key_owner_usage` /
`can_read_service_account_usage` (`132`): self, account read or Team usage read. Unscoped readable live keys use full
`api_daily_usage`; scoped reads use group rows. Others intersect `readable_usage_team_ids` /
`readable_usage_org_unit_ids`. Deleted keys use recorded owner/workspace or group rights. Filters only narrow access;
the unassigned key filter leaves application usage out, as the group RPC's User rows do.
`get_readable_usage_teams` (`136`) returns all Teams for global workspace usage rights, otherwise usage-readable Teams.
`get_readable_usage_org_units` (`155`) returns all departments for global workspace usage rights, otherwise the
departments in `readable_usage_org_unit_ids`. The Usage page lists only the departments in this tree: the OrgUnit rows of
`get_usage_by_group` cover every level, so a department outside the tree has no known place in it.

## Roles

- Tokens: `formatTokens` (`src/foundation/role/unit.ts`, tests beside it). Requests: `toLocaleString`.
  No throughput, per-second rate or pricing calculation.
- Shares/change: `formatShare`, `changeOf`, `previousRange`; tests in `lib/usage-series.test.ts`.
  Shares use one decimal or 0% without a denominator; nonpositive previous usage shows no comparison.
- Names: `groupFact` uses `displayName`; `keyFact` uses `apiKeyLabelParts` (display name, else technical name, with the technical
  name kept as `technicalName`), or a deleted-key label with eight UUID characters; `ApiKeyLabel` displays it in
  the tables, clipped with the full text on a tooltip. Chart legend entries cap their width and clip, with the full
  text on the native title.
- Null model groups use `EMPTY_VALUE` through `modelOf`. Detail rows come from `lib/model-usage-display-detail.ts:
  usageDetailRow`: endpoint type `external-endpoint`/`endpoint` maps to an external/internal badge, missing
  model/endpoint/type use `EmptyValue`, null splits count as zero. Ticks use M/D (`lib/model-usage-display-date.ts:
  formatTick`), ranges use `formatRangeLabel`.
- Empty: `model_usage.empty`, zero totals; first load has a loader; comparison failures hide change.
  `useApplicationTeams` labels current readable Team/scenario membership; unreadable Teams use the kind fallback. No
  status role.

## Scenes

- List (`list.tsx:ModelUsageList`): summary, trend, model distribution and overview/breakdown/Team/key/detail tabs.
  The Platform also has an applications tab that lists each application, which opens that application's usage.
  Platform defaults to overview; others use their first allowed tab. The heading is the page title, a divider,
  then the scope's name with a grey type tag (`components/ScopeTitle.tsx`; the tag reuses `model_usage.group.kinds.*`
  and, for a scenario, `organization.values.project`); the platform shows the title alone, and All applications and
  No department have no tag. Series of the mixed chart carry their
  type as `kind`, shown as the same tag after the name in the legend and tooltip; lists already grouped by type
  show the name only. Detail shows
  date, identity, endpoint/model, requests and tokens; scopes with a key tab can switch to key detail. Detail grouping
  stays local; switching resets its page. No writes or export. A link opens the Cost page on the same scope,
  range and model; scope access (`lib/use-usage-scopes.ts`) and heading (`lib/use-scope-heading.ts`) are shared with it.
- Scope panel (`UsageScopePanel`): departments, Teams and scenarios, including Inactive Teams for past usage. A Team
  opens `lib/model-usage-display-scope.ts:teamScope` (technical name, display-name label).
- Model filter (`components/ModelFilter.tsx`, shared with the Cost page): one recorded model, found by a local
  substring search. A picked model stays listed when the scope or range has no usage of it.
- URL (`readUsageView`, `writeUsageView`): scope, group, owner UUID/label, model, tab, from/to. Reload restores it.
  `scope=unassigned` is the Platform's users under no department, alone or as a user's originating group.
  Absent scope uses the permission default; rejected choices use Visible keys. Tests beside `usage-view.ts`.
- Tables rank descending tokens; details sort descending date then usage (`sortUsageDetails`). Paging is local, 10 ranking or 50 detail
  rows. Team shares are hidden for overlap. Key shares use the key total; a lower key total gets a coverage warning.

`UsageScopeOverview` ranks departments, Teams and scenarios separately against the Platform total, eight rows per block
plus remainder. Applications belong to Teams and scenarios, not to departments. The Platform's departments card and
its by-department tab therefore list the departments and the users under no department, but not the applications
(`lib/usage-scope.ts:departmentEntries`). Their shares stay of the Platform total, so they can add up to less than 100%.
The trend chart still splits the Platform total and keeps an applications series. The Applications scope
(`scope=applications`) remains open from the URL. Team/scenario shares may overlap; empty blocks distinguish no groups from no usage.

## Descriptions

Labels use `model_usage.*` and `breakdownLabelKeys`; recorded names are untranslated. Default range: 30 local days
including today; presets 7/30/90. URL dates get shape/order checks only. Picking a day sets both bounds.
Owner scopes have key/detail tabs and model series. The Platform's unassigned entry opens the Unassigned scope:
by-user/key/detail tabs, each user opening on their unassigned usage.

## Overrides

- `useScopeUsage` retains the last complete result while parameters change so totals and breakdown never mix scopes
  (hook comment). Disabled queries return no rows; visible-page polling is every 60 seconds.
- Folding/trends: `lib/usage-series.ts`, tests beside it. `daysIn` fills every selected date with zero-valued gaps;
  with a selected range, trend points cover exactly those days and rows outside it are dropped.
  Platform multiline trends add five Teams/scenarios plus a separate Other; these overlap departments and are excluded
  from tooltip totals (`lib/team-lines.ts:withTeamLines`, shared with the Cost page). The tooltip total is the day's
  sum over every counted series, hidden in the legend or not (`lib/usage-series.ts:dayTotal`); on the mixed chart it
  is the "Platform total", with a note that dimensions overlap: the page passes `overlapping` when Team lines were
  added (`teamChartView` picks lines or the bar hint). Department/key series retain eight plus Other. Bars exclude the overlapping Team family.
- Totals sum users/applications once; department totals exclude applications. Key coverage can be shorter (`136`).

## Error mapping

Transport errors: `src/foundation/contract.md`, “Error toast path”. No local field/code mapping.
`useUsageRpcBatch` clears failed data, disables retry and uses Refine notifications; `ModelUsageList` shows the first
current-query error inline. Identity/comparison failures are excluded. Group errors: 42501 rights, 22023 kind (`136`).

## Known deviations

1. Additional usage dimensions are discarded. UI: `lib/usage-scope.ts:usageFields` drops cache, reasoning and cost;
   API: `api.get_usage_by_dimension` (`152`) and `api.get_usage_by_group` (`136`) return all four.
   Users cannot inspect these reported counts or cost here. Ticket: TBD
2. Legacy usage loses its single-day bar height. UI: `lib/usage-series.ts:aggregateSeries` converts null splits to zero;
   `components/UsageChart.tsx:UsageChart` draws only prompt/completion in day bars. API:
   `api.get_usage_by_dimension.old_dimension_data` (`152`) returns nonzero usage with null splits.
   Users can see a nonzero total without a matching bar for legacy key usage. Ticket: TBD

## Open points

Live API, licensing, RPC row limits and bigint precision are unverified. Database timezone controls buckets; presets use
browser days. Deployment timezone is unverified.
