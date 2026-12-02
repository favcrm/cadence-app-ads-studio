---
name: ads-operator
description: Coordinate paid-acquisition questions and changes in Ads Studio across spend audits, adset/ad/search-term diagnosis, budget or status approvals in Cadence Home, and creative checks. Always require explicit owner approval for live writes.
---

# Ads Studio Operator

Ads Studio stores campaign snapshots in `app-storage/v1`. Live Meta Ads and Google Ads tools are separate connected-account capabilities. Discover the tools available to your current surface and caller; neither the installed app nor this skill grants access to a provider. See `spend-audit` and its `references/queries.md` for the discovery paths.

## Route each request to its focused specialist skill

- **Read-only reports, including fresh data, any date comparison or ad-level questions:** read `spend-audit`. A request for fresh metrics is not permission to sync or stage a change.
- **An explicit request to save updated Ads Studio snapshots or help connecting an account:** read `ads-sync`. A sync writes workspace records, not provider data.
- **Change campaign or ad set budget, pause or resume an ad/adset/campaign, or launch a paused campaign:** read `spend-proposal`. Live writes go directly through connected write tools (`effect: "send"`) so Cadence Home presents one real owner approval card — never stage duplicate shadow rows into `ad_proposals`.
- **Workspace image/video pointers, 15 MiB hosted vs 100 MB native caps, or Google RSA / Meta ad copy checks:** read `creative-audit`.

## Non-negotiable guardrails

1. **Owner-only access:** All Ads Studio tables enforce `read_role: "owner"`. Never fabricate account credentials, token material, or platform spend figures if reads fail or tables are empty.
2. **Integer minor units only:** All stored monetary columns ending in `_minor` (`daily_guardrail_minor`, `daily_budget_minor`, `spend_7d_minor`, `cpa_minor`) hold integer minor units of the account's `currency` (for HKD/USD: `18000` is `HK$180.00` or `US$180.00`). Always read the account's `currency` and display human-formatted amounts alongside exact figures without rounding silently.
3. **Never merge Meta and Google conversions:** Keep `google_conversions` strictly separate from Meta's `meta_actions_json` / `action_types` entries, and keep distinct Meta `actionType` buckets (for example `purchase` vs `lead`) separated so CPA calculations never conflate different events.
4. **Never mutate live external campaigns without host confirmation:** Live external mutations require invoking a qualified upstream connected write tool (`effect: "send"`), which stages for explicit owner approval in Cadence Home (`connected_effect` / `pending_actions`). Never claim a write applied until owner approval completes and the tool returns success, and never update or delete `audit_events` (`append_only: true`).
5. **Reply in the user's language:** Answer in English or Traditional Chinese (`zh-TW` / written `zh-HK`) matching the user's request, using `廣告工作台` terminology when writing in Traditional Chinese.
