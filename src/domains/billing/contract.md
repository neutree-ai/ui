# Billing contract

Backend: SQL tables and RPCs; no Go resource, controller or status. `api.billing_metered_targets`,
`api.billing_price_versions`, reached only through `api.list_billing_targets`, `api.set_target_metering`,
`api.add_price_version`, `api.list_price_versions` (migration `billing_config`). POST `/api/v1/rpc/<name>`.
Permission: `billing:manage` per workspace for writes; reads accept it or any usage read permission.
Costs: api-server `GET /api/v1/billing/cost` (summary), `/cost/detail` (paged), `/cost/export` (CSV); the
usage the caller reads in Model Usage, priced on the server.
UI paths: `src/pages/billing/prices.tsx` (route `/:workspace/billing/prices`, opened from the Cost page, breadcrumb back to it),
`src/pages/model-usage/cost.tsx` (route `/:workspace/billing/cost`, menu Observability › Cost, with a Model Prices button);
domain code below is relative to `src/domains/billing/`.

## Type

`types.ts`. A target is `(workspace, endpoint_type, endpoint_name, model)`, matched by name; `model` may be `""`.

| RPC | fields | rule |
|---|---|---|
| `list_billing_targets` | key, `in_ledger`, `endpoint_exists`, `enabled`, `status`, `price_version`, `currency`, `mode`, `unified`, `input`, `output`, `cache_read`, `effective_from`, `has_versions`, `first_usage_date` | candidates = ledger ∪ current endpoints; `status` not_metered / unpriced / priced; price is the version in force today; `has_versions` counts disabled versions too; `first_usage_date` is the target's first ledger day, null without usage |
| `list_price_versions` | key, `version`, price fields, `effective_from`, `enabled`, `created_at`, `created_by`, `current` | newest first; `current` only for an enabled version in force |
| `add_price_version` | returns the new version | append-only; a version starts on server today or later, except the first enabled price of a target with no version, which may start on its first day of usage; an earlier date is refused with 10359 |
| `set_target_metering` | returns the switch row | upsert |
| `billing_today` (GET) | JSON date string | the server's today: ledger day, the earliest day of a later version |

## Scenes

- List: target (endpoint name/type/Deleted badge and model), metering state, mode, unified/input/output/cache-read
  prices, effective date/version, status, history and combined metering editor. Rows are grouped by endpoint type +
  name (`groupByEndpoint`, server order); an endpoint with several visible models gets a collapsible header
  (expanded by default, "N models · M with no price"), one with a single visible model is a plain row. Price
  history opens in a side panel from the row's own button.
- Selection: `billing:manage` adds row, endpoint-group and filtered-row select-all checkboxes. A group checkbox
  covers every model under that endpoint in the current filter, regardless of whether the group is expanded;
  partial row selection shows the indeterminate state. Collapsing a group preserves its selection, and the top
  checkbox covers matching rows in collapsed groups too. Selecting targets shows one bulk action. The bulk editor
  uses the same Metering and Pricing switches as the single editor; it sets explicit final states for every
  selected target and does not offer Leave unchanged.
- Filters (`lib/billing-display.ts:filterTargets`, all local, kept in the URL by `read/writePriceListFilters`):
  `q` search on model or endpoint, `type` internal/external, `deleted=1` shows deleted endpoints, `status`
  priced/unpriced/not_metered (segmented, with counts under the other filters). The search box keeps its own
  text and writes `q` debounced. A deleted endpoint (`endpoint_exists` false) is hidden unless shown or still
  metered. A not-metered row is dimmed and shows Off. `_all_` workspace shows a prompt to pick one.
- Dialog (`components/MeteringDialog.tsx`): one editor owns the target's metering and pricing switches. With
  pricing on, the form orders currency and effective date first, then mode unified/split, followed by the rates
  for that mode. Currency is a `FormCombobox` of common codes sorted by ISO 4217 code, with no code pinned first,
  that also takes any three-letter code; no fixed default: the target's own, else the currency of the workspace's
  latest price in force (`lib/price-form.ts:workspaceCurrency`: latest `effective_from`, ties by code), else empty
  and required. Effective date uses the
  shared `DatePicker` (calendar with Today/Tomorrow shortcuts; defaults to tomorrow, with a notice while today is
  chosen because that reprices today's usage). All these fields are required. With pricing off, only the
  effective date is required, and saving appends a disabled version from that date only when the target has an
  active price (`lib/price-form.ts:meteringEditorPlan`); earlier versions stay visible. Turning metering off keeps existing versions but
  excludes usage from cost. Pricing changes and metering changes are independent; because `add_price_version`
  needs metering on, a combined enable + price edit calls
  `set_target_metering` first; if the price call then fails, the dialog says metering changed but the price did
  not, and reloads the real state. For a first price (`has_versions` false) with `first_usage_date` before today,
  the date may go back to that day; otherwise days before today are refused (`lib/price-form.ts:priceDateBound`)
  and greyed out in the calendar. Success names the new version when one was added.
- Bulk edit (`components/BulkEditDialog.tsx`): uses the same Metering and Pricing switches as the single editor.
  Metering and Pricing are explicit final states for the selection, with no Leave unchanged option. Pricing on
  requires the common currency, mode, rates and effective date and appends an active version to every selected
  target; Pricing off appends a disabled version to every selected target with an active price. Metering off hides
  Pricing, just as in the single editor. The dialog header summarizes targets and endpoints rather than listing
  each selected row. Per target it calls `set_target_metering` when needed and `add_price_version` for the chosen
  pricing state; unchanged targets are skipped. There is no backend transaction across targets: the dialog stays
  open after a partial failure, distinguishes a failed metering write from a price failure after metering
  succeeded, and only closes when every attempted target succeeds.
- History (`components/PriceHistory.tsx`): a read-only side panel with versions, the in-force one highlighted; a
  disabled version shows no price and the Disabled state. Pricing changes, including disabling, live only in the
  combined dialog.
- Both dialogs write through `hooks/use-billing.ts:useBillingWrites`, which reloads every billing query of the
  workspace (targets and version lists) once after all per-target RPCs settle, on failure too, so a refused write
  (e.g. 10351) does not leave a stale switch. The combined dialog shows a refusal inline; the bulk dialog shows
  partial results inline.

## Descriptions

`lib/price-form.ts`: currency is trimmed, upper-cased, three letters; prices `^\d+(\.\d+)?$` (0 allowed), sent as
text so NUMERIC keeps every digit; only the current mode's fields are checked and sent; `cache_read` only with
kv-cache on. Dates must be real YYYY-MM-DD days. Today is `billing_today` (`useBillingToday`, `lib/billing-date.ts:resolveToday`);
the browser's local day stands in while it loads or fails, and the server refuses a date earlier than its bound. A default date
(tomorrow) follows today until the user picks one (`useDefaultDate`, via `usePriceEditor`). Errors show after a save attempt.
Prices display in plain decimals (`formatPrice`).

## Permission

`useHasWorkspacePermission("billing:manage", workspace)` (`has_permission` with the workspace). Without it row
selection and the combined editor are disabled with a read-only hint; the list and history stay readable.
A new version also needs metering on (server 10351), so both dialogs hide Pricing while Metering is off.
The Cost menu entry and the Model Prices button have no permission gate, like Model Usage; a reader without rights sees the 10350 message.

## Error mapping

`lib/billing-errors.ts`: 10350 permission, 10351 not metered, 10352 mode/price mismatch, 10353 negative price,
10354 currency, 10355 target, 10356 missing value, 10359 effective date too early → `billing_prices.errors.*`, without the server hint (it names RPC
arguments); other codes keep the server text.
Errors show inline (list, history, dialogs); a successful save shows a toast.

## Cost

`types.ts` `Cost*`. Query `from`, `to` (inclusive), `workspace` (left out for `_all_`: every readable workspace),
scope `team`, `org_unit`, `direct`, `user_id`, `service_account_id` (as the usage RPCs take them), `model`,
`dimension` (model, endpoint, user, application, team, department, date, consumer, breakdown), `within_dim` +
`within_key`, `top` (summary only); detail adds `limit` and `cursor`.

| route | fields | rule |
|---|---|---|
| `cost` | `total`, `rows[]` (`key`, `label`, totals), `last_usage_date`, `trend[]` | amounts per currency, 8-decimal strings, never converted; `trend` per currency: the `top` keys by cost, then `_other`; `last_usage_date` only when the range has no usage |
| `cost/detail` | `rows[]` per day × target (× key), `next_cursor`; `total` on the first page only | token split, price version (`version`, mode, prices, `effective_from`), amount parts for split prices, `status`, `degraded_rows` |
| `cost/export` | CSV, `Content-Disposition` filename | same query as the detail, no paging |

Keys: `breakdown` is `unit:<name>` (child or top department), `user:<id>` (a department's direct users, a Team's
members, the users under no department), `app:<id>`, `_none` (platform, no
department), `_app` (platform, applications); `consumer` is `user:<id>` or `app:<id>`; `team` is the Team name;
`label` is the server's name, absent for the `_` groups and deleted ones.

The Cost page is a view of `pages/model-usage/` and shares its scope tree, breadcrumb, URL view
(`lib/usage-view.ts`), scope access (`lib/use-usage-scopes.ts`), trend chart, model card, model filter and overview, so both
pages show the same scopes to the same caller and link to each other with scope, range and model.

- Scope to query: `pages/model-usage/lib/cost-scope.ts:costScopeFilter`; `applications` is
  `within_dim=department&within_key=_app`. The default range is the 30 days to `billing_today`. The users under
  no department (`scope=unassigned`, alone or as a user's group) are `direct=true` without `org_unit`: the users'
  usage under no department or a deleted one, without application usage. Only a global `workspace:usage-read`
  opens it; the platform's `_none` row leads there.
- Trend, model card and shares are of one currency (`pickCurrency`: the picked one when the scope has cost in it, else the first by ISO 4217 code; no currency is preferred),
  with a switch when the scope has several. Tables list every currency of a row.
- The chart opens on lines, as on Model Usage.
- The platform's multi-day line chart adds Teams and scenarios to the departments, for a global
  `workspace:usage-read` only, as Model Usage does (`pages/model-usage/lib/team-lines.ts:withTeamLines`): five lines
  plus one Other, left out of the tooltip total, which does not change when lines are hidden. Names carry a type
  tag; the chart is titled "Daily cost (currency)". Bars show departments only, with a hint. The Team summary at the
  platform always asks `top=20` (the server's maximum), so the tabs and the chart share one query; it runs only for
  the Team and overview tabs or that line chart.
- Usage in no Team (`_none`) has no Team line. The Other name, count and total come from the summary's rows, which
  list every Team; its days are the trend's remaining series without `_none` (`pages/model-usage/lib/cost-scope.ts:teamCostPoints`).
  When more than 20 keys push `_none` into the trend's `_other` (`foldsNoTeam`), its days come from a further query,
  `dimension=date&within_dim=team&within_key=_none`, and are subtracted.
- Tabs (`costTabs`): overview (platform), breakdown, Team and scenario (global `workspace:usage-read` only; not
  under no department), applications (platform, Team), daily detail (prices and amount parts; CSV export has the same query).
- The platform's `_app` row is not a department. The overview's departments card and the by-department tab leave it
  out (`pages/model-usage/lib/usage-scope.ts:departmentEntries`), and the applications tab lists the applications.
  Shares stay of the platform total in the current currency, so the departments can add up to less than 100%.
- Amounts (`lib/cost-amount.ts`): rounded half away from zero on the digits to 2 decimals; a positive amount below
  0.01 shows `<0.01` with the full value in a tooltip.
- Cards: total by currency with its change from the previous period, tokens, unpriced tokens (links to prices
  `?status=unpriced`). A cache-degraded detail row says so in its row tooltip; the CSV has `degraded_rows`.
- Detail pages of 100 rows append on "Load more". Export fetches with the session's Authorization header and saves
  the blob, like the access log export.
- Errors: 10357 bad query, 10358 query failed → `billing_cost.errors.*` without the hint.
