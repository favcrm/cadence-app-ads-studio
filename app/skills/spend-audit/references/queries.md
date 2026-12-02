# Ads Studio Query & Live Tool Reference

All Ads Studio tables enforce `read_role: "owner"`. Follow every `next_cursor` from `records.list` before treating a result as complete. Saved `*_7d` metrics are campaign snapshots, not arbitrary time windows; the schema stores no report dates or fetch timestamp.

## Tables and fields

### 1. `ad_accounts` (default table)
- Keys & identity: `account_key` (immutable), `platform` (`meta` | `google`), `external_account_id`, `login_customer_id` (nullable), `display_name`
- Controls: `currency` (default `"HKD"`), `timezone` (default `"Asia/Hong_Kong"`), `status` (`active` | `inactive`), `daily_guardrail_minor` (integer minor units, default `250000`), `scopes_text`
- Example read:
```json
{ "table": "ad_accounts", "limit": 100 }
```

### 2. `ad_campaigns`
- Keys & identity: `campaign_key` (immutable), `account_key` (references `ad_accounts.account_key`), `platform` (`meta` | `google`), `external_campaign_id`, `name`, `objective`, `status` (`ACTIVE` | `PAUSED` | `LIMITED`)
- Metrics (integer minor units / integers): `daily_budget_minor`, `spend_7d_minor`, `impressions_7d`, `clicks_7d`, `google_conversions` (nullable integer), `meta_actions_json` (nullable JSON array of `{ "actionType": string, "value": number }`), `cpa_minor` (nullable integer), `ad_sets_json` (JSON array of `{ "name", "status", "budgetMinor", "spendMinor", "clicks" }`)
- Example campaign snapshot sorted by saved spend:
```json
{
  "table": "ad_campaigns",
  "limit": 100,
  "filters": [{ "field": "status", "op": "eq", "value": "ACTIVE" }],
  "order_by": { "field": "spend_7d_minor", "direction": "desc" }
}
```
- Never combine `meta_actions_json` action types with each other or with `google_conversions`. Report Meta `purchase`, `lead`, or other action types on separate lines.
- The UI's HKD CPA marker is not a cross-currency or cross-outcome benchmark. A saved `ACTIVE` status does not establish current delivery.

### 3. `audit_events` (`append_only: true`)
- Fields: `event_key` (immutable), `kind` (`sync` | `proposal` | `alert` | `approval`), `summary`, `summary_zh` (nullable), `occurred_at`
- Example read:
```json
{ "table": "audit_events", "limit": 100, "order_by": { "field": "occurred_at", "direction": "desc" } }
```

*(Note: legacy `ad_proposals` rows may exist on upgraded workspaces for compatibility; live approvals belong in Cadence Home `pending_actions` rather than `ad_proposals`.)*

## Live Connected Read Tools (`effect: "read"`)

Discover **installed app** records and skills separately from **connected external accounts**:

| Surface | App records and skills | Live connected reads |
| --- | --- | --- |
| Chat | `app_describe` / `app_skill`, then `app_call` for declared reads | Discover with `find_tools`, call a qualified read with `use_tool`. |
| Workspace MCP | `app_describe` / `app_skill` (or the published app skill resource), then `app_call` for declared reads. Owner-only tables need the owner-read grant. | Discover `connected_tools_list`, then `connected_read` using the returned account connection and schema. For code mode, discover with `search` and run these reads in `execute`. |
| Hosted CLI | `cadence --org <org> app describe ads-studio`, `app skill ads-studio spend-audit`, and `app call` for declared reads | `platform connected-tools` and `platform call --connection` only when available to the current caller. If agent mode refuses discovery or execution, report the refusal and no live result; do not switch identities, guess a connection or bypass via a different transport. |

Possible tools include `meta_ads_get_insights`, `meta_ads_list_adsets`, `meta_ads_list_ads`, `google_ads_list_ad_groups` and `google_ads_search_terms`. Use only discovered, qualified tools and their current input/output schema. Confirm level, dates, returned metrics, attribution and paging explicitly. A capped projection without a usable continuation does not support a complete report; absent messaging actions or WhatsApp attribution cannot be inferred.

## Opening Ads Studio on screen (`canvas_open`)

Declared navigation sections and views in `screens/ads-studio/screens.json`:
- `overview` — saved seven-day summary (`range` omitted or `7d`, `platform`: `all|meta|google`)
- `campaigns` / `campaign_audit` — saved campaign table, not ad-level metrics (`range` omitted or `7d`, `platform`, `status`: `all|ACTIVE|PAUSED|LIMITED`, `q`)
- `campaign` — opens one saved campaign (`params.id` or `record_id` for the Ads Studio record)
- `creatives` — Workspace Media asset pointers and copy specs
- `accounts` — Meta/Google account connections and daily guardrails

Pass `app: "ads-studio"` with the declared `view` and its validated `params` to `canvas_open`. When showing live results in chat, label a companion Canvas as saved data; it cannot render an unsupported date or entity level.
