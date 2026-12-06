# Billing contract

Backend: SQL tables and RPCs; no Go resource, controller or status. `api.billing_metered_targets`,
`api.billing_price_versions`, reached only through `api.list_billing_targets`, `api.set_target_metering`,
`api.add_price_version`, `api.list_price_versions` (migration `billing_config`). POST `/api/v1/rpc/<name>`.
Permission: `billing:manage` per workspace for writes; reads accept it or any usage read permission.
UI paths: `src/pages/billing/prices.tsx` (route `/:workspace/billing/prices`, menu Billing › Model Prices);
domain code below is relative to `src/domains/billing/`.

## Type

`types.ts`. A target is `(workspace, endpoint_type, endpoint_name, model)`, matched by name; `model` may be `""`.

| RPC | fields | rule |
|---|---|---|
| `list_billing_targets` | key, `in_ledger`, `endpoint_exists`, `enabled`, `status`, `price_version`, `currency`, `mode`, `unified`, `input`, `output`, `cache_read`, `effective_from` | candidates = ledger ∪ current endpoints; `status` not_metered / unpriced / priced; price is the version in force today |
| `list_price_versions` | key, `version`, price fields, `effective_from`, `enabled`, `created_at`, `created_by`, `current` | newest first; `current` only for an enabled version in force |
| `add_price_version` | returns the new version | append-only; date before server today becomes today |
| `set_target_metering` | returns the switch row | upsert |
| `billing_today` (GET) | JSON date string | the server's today: ledger day, clamp day |

## Scenes

- List: endpoint type, endpoint, model, metering switch, current price (mode, prices, currency, date), status,
  actions. Local search on model or endpoint (`lib/billing-display.ts:filterTargets`); `?unpriced=1`
  (`UNPRICED_PARAM`) keeps metered rows without a price, for links from the cost page. A not-metered row is dimmed
  and says no cost is counted. `_all_` workspace shows a prompt to pick one.
- Drawer (`components/PriceDrawer.tsx`): currency (a `FormCombobox` of common codes that also takes any three-letter code; no default: the target's own, else the workspace's last saved one in localStorage, else empty), mode unified/split, prices per 1M tokens,
  kv-cache switch (on when `cache_read` is not null, not stored), effective date (`DateTextField`: text,
  Today, Tomorrow, calendar; defaults to tomorrow, and a notice shows while today is chosen because that reprices today's usage). Opens on the price in force. Success toast names the new version.
- History (`components/PriceHistory.tsx`): versions with the in-force one highlighted; a disabled version shows no
  price and the Disabled state. "Disable price" adds `{p_effective_from, p_enabled:false}` only.
- Writes invalidate every `["billing", workspace]` query (`hooks/use-billing.ts`), on failure too, so list and
  history reload and a refused write (e.g. 10351) does not leave a stale switch.

## Descriptions

`lib/price-form.ts`: currency is trimmed, upper-cased, three letters; prices `^\d+(\.\d+)?$` (0 allowed), sent as
text so NUMERIC keeps every digit; only the current mode's fields are checked and sent; `cache_read` only with
kv-cache on. Dates must be real YYYY-MM-DD days. Today is `billing_today` (`useBillingToday`, `lib/billing-date.ts:resolveToday`);
the browser's local day stands in while it loads or fails, and the server clamps an earlier date. A default date
(tomorrow) follows today until the user picks one (`useDefaultDate`). Errors show after a save attempt.
Prices display in plain decimals (`formatPrice`).

## Permission

`useHasWorkspacePermission("billing:manage", workspace)` (`has_permission` with the workspace). Without it the
switch, set/change price and disable are disabled with a read-only hint; the list and history stay readable.
`lib/billing-display.ts:versionBlockedReason`: a new version also needs metering on (server 10351).
The menu entry has no permission gate, like Model Usage; a reader without rights sees the 10350 message.

## Error mapping

`lib/billing-errors.ts`: 10350 permission, 10351 not metered, 10352 mode/price mismatch, 10353 negative price,
10354 currency, 10355 target, 10356 missing value → `billing_prices.errors.*`, without the server hint (it names RPC
arguments); other codes keep the server text.
Errors show inline (list, history, drawer) or as a toast (metering switch).
