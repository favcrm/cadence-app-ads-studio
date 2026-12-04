import { Button, DataTable, EmptyState, type DataTableColumn } from "@cadence/screen-ui";
import {
  filterCampaigns,
  type AdAccountProfile,
  type AdCampaignProfile,
  type CampaignStatus,
  type Platform,
  type StoredRecord,
} from "../../domain/ads";
import { linkedCampaignAccount } from "../../domain/campaignEvidence";
import { fmtMoney } from "../../domain/money";
import { useLocale } from "./locale";
import { campaignStatusLabel, StatusPill, statusTone } from "./StatusPill";

export function CampaignsTab({
  accounts,
  campaigns,
  search,
  platformFilter,
  statusFilter,
  onSearchChange,
  onPlatformChange,
  onStatusChange,
  onClearFilters,
  onInspectCampaign,
}: {
  accounts: readonly StoredRecord<AdAccountProfile>[];
  campaigns: readonly StoredRecord<AdCampaignProfile>[];
  search: string;
  platformFilter: "all" | Platform;
  statusFilter: "all" | CampaignStatus;
  onSearchChange: (next: string) => void;
  onPlatformChange: (next: "all" | Platform) => void;
  onStatusChange: (next: "all" | CampaignStatus) => void;
  onClearFilters: () => void;
  onInspectCampaign: (recordId: string) => void;
}) {
  const { locale, t } = useLocale();
  const money = (minor: number | null, campaign: AdCampaignProfile) => {
    const currency = linkedCampaignAccount(campaign, accounts)?.profile.currency;
    return currency ? fmtMoney(minor, currency) : t("Currency unavailable");
  };
  const rows = filterCampaigns(campaigns, {
    platform: platformFilter,
    status: statusFilter,
    query: search,
  });

  const columns: DataTableColumn<StoredRecord<AdCampaignProfile>>[] = [
    {
      key: "name",
      header: t("Campaign"),
      cell: ({ id, profile: c }) => (
        <div data-record-id={id}>
          <button
            type="button"
            className="lnk"
            style={{ fontWeight: 600, textAlign: "left" }}
            onClick={() => onInspectCampaign(id)}
          >
            {c.name}
          </button>
          <div className="text-micro text-ink-500 num">
            {c.objective} · #{c.external_campaign_id}
          </div>
        </div>
      ),
    },
    {
      key: "platform",
      header: t("Channel"),
      cell: ({ profile: c }) => (
        <div>
          <span style={{ whiteSpace: "nowrap" }}>
            <span className={`ads-dot ads-dot-${c.platform}`} style={{ marginRight: "6px" }} />
            {c.platform === "meta" ? t("Meta Ads") : t("Google Ads")}
          </span>
          <div className="text-micro text-ink-500 num">{c.account_key}</div>
        </div>
      ),
    },
    {
      key: "status",
      header: t("Status"),
      cell: ({ profile: c }) => (
        <StatusPill tone={statusTone(c.status)}>{t(campaignStatusLabel(c.status))}</StatusPill>
      ),
    },
    {
      key: "budget",
      header: t("Budget/d"),
      cellClassName: "ads-num-col num",
      cell: ({ profile: c }) => money(c.daily_budget_minor, c),
    },
    {
      key: "spend",
      header: t("7d Spend"),
      cellClassName: "ads-num-col num",
      cell: ({ profile: c }) => c.spend_7d_minor > 0 ? money(c.spend_7d_minor, c) : t("Not available"),
    },
    {
      key: "clicks",
      header: t("Clicks"),
      cellClassName: "ads-num-col num",
      cell: ({ profile: c }) => {
        const ctr = c.clicks_7d > 0 && c.impressions_7d > 0
          ? `${((c.clicks_7d / c.impressions_7d) * 100).toFixed(2)}%`
          : null;
        return (
          <>
            <div>{c.clicks_7d > 0 ? c.clicks_7d.toLocaleString(locale) : t("Not available")}</div>
            {ctr && <div className="text-micro text-ink-500">{ctr}</div>}
          </>
        );
      },
    },
    {
      key: "conversions",
      header: t("Conversions"),
      cellClassName: "ads-num-col num",
      cell: ({ profile: c }) => {
        if (c.platform === "google") {
          return c.google_conversions !== null && (c.google_conversions > 0 || (c.spend_7d_minor > 0 && c.impressions_7d > 0 && c.clicks_7d > 0)) ? c.google_conversions.toLocaleString(locale) : t("Not available");
        }
        if (!Array.isArray(c.meta_actions_json) || c.meta_actions_json.length === 0) return "—";
        return (
          <div style={{ display: "grid", gap: "2px" }}>
            {c.meta_actions_json.map((a, index) => (
              <span key={index} className="text-micro">
                <strong>{a.value}</strong> {a.actionType}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      key: "cpa",
      header: t("CPA"),
      cellClassName: "ads-num-col num",
      cell: ({ profile: c }) => c.spend_7d_minor > 0 && c.cpa_minor !== null && c.cpa_minor > 0 ? money(c.cpa_minor, c) : t("Not available"),
    },
    {
      key: "action",
      header: t("Action"),
      cellClassName: "ads-num-col",
      cell: ({ id }) => (
        <Button size="sm" onClick={() => onInspectCampaign(id)}>
          {t("Open campaign")}
        </Button>
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gap: "14px" }}>
      <p className="text-label text-ink-400">{t("Exact dates and freshness are unverified. Saved values are not live or verified complete. Zero spend, impressions, and clicks may be placeholders and are unavailable.")}</p>
      <div className="ads-toolbar" role="region" aria-label={t("Search campaigns")}>
        <div className="ads-search-wrap">
          <label htmlFor="ads-camp-search" className="sr-only">
            {t("Search campaigns")}
          </label>
          <input
            id="ads-camp-search"
            type="search"
            maxLength={200}
            className="field"
            style={{ width: "100%", height: "28px" }}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("Search campaigns or IDs…")}
          />
        </div>
        <div className="ads-chips" role="group" aria-label={t("All platforms")}>
          <button
            type="button"
            className="ads-chip"
            aria-pressed={platformFilter === "all"}
            onClick={() => onPlatformChange("all")}
          >
            {t("All platforms")}
          </button>
          <button
            type="button"
            className="ads-chip"
            aria-pressed={platformFilter === "meta"}
            onClick={() => onPlatformChange("meta")}
          >
            <span className="ads-dot ads-dot-meta" />
            Meta
          </button>
          <button
            type="button"
            className="ads-chip"
            aria-pressed={platformFilter === "google"}
            onClick={() => onPlatformChange("google")}
          >
            <span className="ads-dot ads-dot-google" />
            Google
          </button>
        </div>
        <div className="ads-chips" role="group" aria-label={t("All statuses")}>
          {(["all", "ACTIVE", "PAUSED", "LIMITED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              className="ads-chip"
              aria-pressed={statusFilter === st}
              onClick={() => onStatusChange(st)}
            >
              {st === "all" ? t("All statuses") : t(campaignStatusLabel(st))}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState name="campaigns" title={t("No campaigns match these filters")}>
          <div style={{ display: "grid", gap: "10px" }}>
            <p style={{ margin: 0 }}>
              {t("Adjust the search query, platform, or status filters to inspect campaigns.")}
            </p>
            <div>
              <Button onClick={onClearFilters}>{t("Clear filters")}</Button>
            </div>
          </div>
        </EmptyState>
      ) : (
        <DataTable
          label={t("Campaigns")}
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          tableClassName="ads-table ads-campaigns-table"
        />
      )}
    </div>
  );
}
