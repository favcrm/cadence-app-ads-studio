---
app: ads-studio
title: Ads Studio
version: '0.10.0'
summary: Cross-channel Meta Ads and Google Ads console for spend guardrails, owner-approved live changes, and Workspace creative assets.
needs:
  connections: []
  requires:
    contracts: {app-screens: [1], screen-records: [1], screen-startup: [1], app-storage: [1]}
listing:
  tagline: Review Meta and Google Ads spend with owner-approved changes
  category: marketing
  tags: [ads, meta, google]
  icon: assets/ads-studio.svg
  publisher:
    name: Cadence
  about: Ads Studio brings Meta Ads and Google Ads campaigns into one Cadence workspace. Connect ad platforms directly from the Accounts tab, enable or disable accounts, track daily spend limits, and review saved campaign reports with separate conversion metrics. Exact report dates and freshness depend on your latest sync. Copy a brief for read-only review in chat, approve live campaign changes in Cadence Home, and link creative assets stored in Workspace Files.
  can:
    - Connect Meta Ads and Google Ads accounts and choose which ones to track
    - Track Meta Ads and Google Ads campaigns with separate conversion reporting
    - Review daily spend guardrails and saved campaign reports
    - Submit live campaign and ad-set changes to Cadence Home for owner approval
    - Link ad image and video assets stored in Workspace Files
  screenshots: []
  setup: []
  data:
    stores:
      - Ad accounts, campaigns, and daily spend guardrails
      - Append-only audit events and Workspace creative asset records
    personal: false
  i18n:
    zh-HK:
      title: 廣告工作台
      tagline: 統一檢視 Meta 與 Google 廣告支出並以擁有人審批控管變更
      summary: 在同一工作區追蹤 Meta 與 Google 廣告活動、設定每日支出上限、透過主頁審批控管預算與狀態調整，並連結工作區廣告素材。
      about: 廣告工作台將 Meta Ads 與 Google Ads 廣告活動整合至同一 Cadence 工作區。您可在帳號分頁直接連接廣告平台、啟用或停用帳號、追蹤每日支出上限，並檢視分別統計轉換數據的已儲存廣告報告。報告實際日期與更新時間依最新同步為準；您亦可複製摘要到對話作唯讀檢視、在 Cadence 主頁審批即時廣告變更，並連結儲存於工作區檔案的廣告素材。
      can:
        - 直接連接 Meta Ads 與 Google Ads 帳號，並切換啟用或停用狀態
        - 追蹤 Meta Ads 與 Google Ads 廣告活動並分開檢視轉換報表
        - 檢視每日支出護欄及已儲存的廣告活動表現報告
        - 將即時廣告活動與廣告組合變更提交至 Cadence 主頁由擁有人審批
        - 連結並管理儲存於工作區檔案的圖片與影片廣告素材
    zh-TW:
      title: 廣告工作台
      tagline: 統一檢視 Meta 與 Google 廣告支出並以負責人審批控管變更
      summary: 在同一工作區追蹤 Meta 與 Google 廣告活動、設定每日支出上限、透過主頁審批控管預算與狀態調整，並連結工作區廣告素材。
      about: 廣告工作台將 Meta Ads 與 Google Ads 廣告活動整合至同一 Cadence 工作區。您可在帳號分頁直接連接廣告平台、啟用或停用帳號、追蹤每日支出上限，並檢視分開統計轉換數據的已儲存廣告報告。報告實際日期與更新時間依最新同步為準；您亦可複製摘要到對話進行唯讀檢視、在 Cadence 主頁審核即時廣告變更，並連結儲存於工作區檔案的廣告素材。
      can:
        - 直接連接 Meta Ads 與 Google Ads 帳號，並切換啟用或停用狀態
        - 追蹤 Meta Ads 與 Google Ads 廣告活動並分開檢視轉換報表
        - 檢視每日支出護欄與已儲存的廣告活動表現報告
        - 將即時廣告活動與廣告組合變更提交至 Cadence 主頁由負責人審核
        - 連結並管理儲存於工作區檔案的圖片與影片廣告素材
  changes:
    - version: '0.10.0'
      notes:
        - Choose a Meta account in Overview and request a report for the last 3, 7, or 30 completed account days
        - Retry an unfinished report after reload without starting a second request
      keeps: Existing saved reports, connection defaults, and approval controls stay intact
    - version: '0.9.1'
      notes:
        - Open saved campaign evidence from Campaigns and return with the list filters intact
      keeps: Existing saved reports, account connections, and ad settings stay intact
    - version: '0.9.0'
      notes:
        - Review saved 7-day campaign evidence with missing data shown explicitly; exact dates and freshness are unverified
        - Copy a saved-evidence brief to paste manually into chat for read-only review
      keeps: Existing ad accounts, campaigns, historical proposals rows, creative pointers, and audit events stay intact
    - version: '0.8.0'
      notes:
        - Remove shadow Proposals tab so live spend and status changes approve once in Cadence Home
        - Simplify navigation to Overview, Campaigns, Creatives, and Accounts with compatible v1 storage
        - Update bundled skills for Meta conversions, adsets, ads, Google search terms, and UI, MCP, CLI
      keeps: Existing ad accounts, campaigns, historical proposals rows, creative pointers, and audit events stay intact
    - version: '0.7.0'
      notes:
        - Open focused Accounts picker immediately on post-OAuth return with sole preselect and explicit multi-select
        - Persist selected ad accounts first and import existing campaigns plus 7-day metrics sequentially via host read verb
        - Distinguish Google MCC manager accounts from client accounts, expired connections, and empty account lists
        - Keep individual ad import out of scope (Campaigns only) with per-account Retry sync on partial failures
      keeps: Existing ad accounts, campaigns, staged proposals, creative pointers, and audit events stay unchanged
---

# Ads Studio

This bundle carries the installed app identity `ads-studio` and one
app-owned screen (`ads-studio`) with four sections under
`screens/ads-studio/`: Overview, Campaigns, Creatives, and Accounts.

Shared controls come from the pinned `@cadence/screen-ui` SDK and
`@cadence/app-kit@0.8.0` (`screen.v2`, `screen-records.v1`,
`screen-surfaces.v1`, `screen-canvas.v1`, `screen-route-params.v1`,
`screen-locale.v1`). Scoped storage, authorization, and the audit journal
remain host-owned.

## Storage & Media Architecture

Five owner-only tables live in `app-storage.json` (`storage/001-initial.json`):
- `ad_accounts` (default table, immutable `account_key`)
- `ad_campaigns` (references `ad_accounts.account_key`)
- `ad_proposals` (retained for storage schema compatibility; live changes use host connected-tool approvals in Home)
- `creative_assets` (scalar metadata + `wiki_path` + `sha256` pointers only — binary images/videos stay in Workspace Files R2 blobs)
- `audit_events` (`append_only` journal)

All monetary figures use integer minor units (`*_minor`) paired with currency.
Account selection (`Settings -> Connections` asset pinning) and qualified media signing (`/api/wiki/media/sign` for `<= 15 MiB` `Range` delivery or `youtube_video_id:<id>` for `> 15 MiB` Google Ads videos) are host-enforced.

## Assistant access

The assistant reads and writes records through the five `records.*` verbs (`records.list`, `records.show`, `records.create`, `records.update`, and `records.batch`) declared by `screens/ads-studio/screens.json`, alongside published Meta Ads and Google Ads connected tools across UI (`find_tools` / `use_tool`), MCP (`connected_tools_list` / `connected_read` / `connected_stage`), and CLI (`platform connected-tools` / `platform call` / `platform stage`). The UI screen also declares owner-only `connections.assets`, `connections.connect`, and `connections.ads.campaigns` so it can start platform links, list authorized ad accounts, and import existing campaigns plus 7-day reporting without ever reading OAuth credentials. All tables require owner reads, and staged writes await explicit owner approval in Cadence Home.

Five bundled skills under `skills/` guide assistant workflows:
- `ads-operator` — routes paid-acquisition questions and enforces owner-approval, multi-currency minor-unit, and separated-conversion rules
- `ads-sync` — checks `metaads`/`googleads` OAuth status, normalizes live campaign & 7-day insights (`cost_micros / 10000` for Google), and batch-writes `ad_accounts`/`ad_campaigns`/`audit_events`
- `spend-audit` — read-only spend pacing, CPA outlier, adset/ad/search-term, and audit-log inspection via paginated `records.list` / live read tools and declared `canvas_open` views with typed range, platform, status, and campaign filters
- `spend-proposal` — validates daily guardrails (`daily_guardrail_minor`) and stages live Meta Ads / Google Ads mutations directly for single-step owner approval in Cadence Home
- `creative-audit` — discovers Workspace media via `wiki_list({ media: "all" })`, registers verified `creative_assets` pointers (`15 MiB` hosted / `100 MB` native), and audits CJK half-width Google RSA / Meta ad copy against `rubrics/ad-policy.md`
