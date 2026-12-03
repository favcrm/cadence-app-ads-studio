import { Button, DataTable, Detail, EmptyState } from "@cadence/screen-ui";
import { useEffect, useRef } from "react";
import type { DisplayScope } from "../../bridge/scope";
import type {
  AdAccountProfile,
  AdCampaignProfile,
  AuditEventProfile,
  StoredRecord,
} from "../../domain/ads";
import { isSavedWindow, linkedCampaignAccount, savedInvestigationScope } from "../../domain/campaignEvidence";
import { fmtMoney } from "../../domain/money";
import { InvestigationAction } from "./InvestigationAction";
import { InvestigationBrief } from "./InvestigationBrief";
import { useLocale } from "./locale";
import { campaignStatusLabel, StatusPill, statusTone } from "./StatusPill";

export function CampaignWorkspace({
  campaign,
  accounts,
  auditEvents,
  range,
  investigationScope,
  briefOpen,
  onPrepareBrief,
  onCloseBrief,
  onShowSaved,
  onBack,
}: {
  campaign: StoredRecord<AdCampaignProfile> | undefined;
  accounts: readonly StoredRecord<AdAccountProfile>[];
  auditEvents: readonly StoredRecord<AuditEventProfile>[];
  range: string | undefined;
  investigationScope?: DisplayScope | undefined;
  briefOpen: boolean;
  onPrepareBrief: () => void;
  onCloseBrief: () => void;
  onShowSaved: () => void;
  onBack: () => void;
}) {
  const { locale, t } = useLocale();
  const title = useRef<HTMLHeadingElement>(null);
  const recordId = campaign?.id;

  const c = campaign?.profile;
  const accountRecord = c && linkedCampaignAccount(c, accounts);
  const account = accountRecord?.profile;
  const currency = account?.currency;
  const money = (minor: number | null) => currency ? fmtMoney(minor, currency) : "—";
  const savedRange = isSavedWindow(range);

  useEffect(() => {
    if (briefOpen) return;
    const heading = title.current;
    heading?.ownerDocument.scrollingElement?.scrollTo({ top: 0 });
    heading?.focus({ preventScroll: true });
  }, [recordId, savedRange, briefOpen]);

  return (
    <div className="ads-campaign-workspace">
      <header className="ads-row-between">
        <div className="ads-title-stack">
          <h3 className="ads-campaign-title" ref={title} tabIndex={-1}>
            {c?.name ?? t("Campaign unavailable")}
          </h3>
          {c && (
            <p className="text-micro text-ink-400" style={{ margin: 0 }}>
              {t(c.platform === "meta" ? "Meta Ads" : "Google Ads")} · {account?.display_name ?? c.account_key} · {currency ?? t("Currency unavailable")}
              {account?.timezone ? ` · ${account.timezone}` : ""}
            </p>
          )}
        </div>
        <Button size="sm" onClick={onBack}>{t("Back to campaigns")}</Button>
      </header>
      {!c ? (
        <EmptyState name="campaign-not-available" title={t("No saved campaign matches this link.")} />
      ) : (
        <>
          <Detail items={[
            { key: "status", term: t("Status"), value: <StatusPill tone={statusTone(c.status)}>{t(campaignStatusLabel(c.status))}</StatusPill> },
            { key: "objective", term: t("Objective"), value: c.objective },
            { key: "budget", term: t("Budget/d"), value: <span className="num">{money(c.daily_budget_minor)}</span> },
          ]} />
          {briefOpen ? (
            <InvestigationBrief
              key={recordId}
              scope={campaign ? savedInvestigationScope(campaign, accountRecord, range) : null}
              onClose={onCloseBrief}
            />
          ) : savedRange && account && recordId && c.platform === "meta" && investigationScope ? (
            <InvestigationAction key={recordId} scope={investigationScope} campaignId={recordId} />
          ) : savedRange && account ? (
            <div className="ads-toolbar">
              <Button size="sm" onClick={onPrepareBrief}>{t("Prepare investigation")}</Button>
              <span className="text-label text-ink-400">{t("Saved-evidence brief only")}</span>
            </div>
          ) : null}
          <section className="ads-inset" aria-labelledby="campaign-performance">
            <h4 id="campaign-performance" className="text-cardtitle" style={{ margin: 0 }}>
              {t("Saved seven-day campaign snapshot")}
            </h4>
            {!savedRange ? (
              <div className="ads-row-between">
                <p className="text-label text-ink-400" style={{ margin: 0 }}>
                  {t("The requested range is unavailable in the saved snapshot.")}
                </p>
                <Button size="sm" onClick={onShowSaved}>{t("Show saved 7-day data")}</Button>
              </div>
            ) : (
              <>
                <p className="text-label text-ink-400" style={{ margin: 0 }}>
                  {t("Exact dates are not saved. Use a dated report to compare periods.")}
                </p>
                <dl className="ads-campaign-kpis">
                  <div className="ads-campaign-kpi">
                    <dt className="text-micro text-ink-500">{t("7d Spend")}</dt>
                    <dd className="num">{money(c.spend_7d_minor)}</dd>
                  </div>
                  <div className="ads-campaign-kpi">
                    <dt className="text-micro text-ink-500">{t("Clicks & CTR")}</dt>
                    <dd className="num">
                      {c.clicks_7d.toLocaleString(locale)}
                      {c.impressions_7d > 0 ? ` (${((c.clicks_7d / c.impressions_7d) * 100).toFixed(2)}%)` : " (—)"}
                    </dd>
                  </div>
                  <div className="ads-campaign-kpi">
                    <dt className="text-label text-ink-400">{t("Impressions")}</dt>
                    <dd className="num">{c.impressions_7d.toLocaleString(locale)}</dd>
                  </div>
                  <div className="ads-campaign-kpi">
                    <dt className="text-micro text-ink-500">{t("CPA")}</dt>
                    <dd className="num">{money(c.cpa_minor)}</dd>
                  </div>
                </dl>
                {c.platform === "google" ? (
                  <Detail items={[{
                    key: "conversions",
                    term: t("Conversions"),
                    value: <span className="num">{c.google_conversions?.toLocaleString(locale) ?? "—"}</span>,
                  }]} />
                ) : (
                  <div className="ads-title-stack">
                    <strong className="text-label">{t("Meta actions")}</strong>
                    {c.meta_actions_json?.length ? (
                      <>
                        <p className="text-label text-ink-400" style={{ margin: 0 }}>
                          {t("Action types can overlap. Do not add these counts together.")}
                        </p>
                        <ul className="ads-campaign-actions">
                          {c.meta_actions_json.map(({ actionType, value }, index) => (
                            <li key={index} className="ads-scope-tag num">
                              {actionType}: {value.toLocaleString(locale)}
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <p className="text-label text-ink-400" style={{ margin: 0 }}>{t("No Meta action counts were saved.")}</p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
          {savedRange && (
            <section className="ads-inset" aria-labelledby="campaign-ad-sets">
              <h4 id="campaign-ad-sets" className="text-cardtitle" style={{ margin: 0 }}>{t("Ad Sets / Groups")}</h4>
              {c.ad_sets_json.length === 0 ? (
                <p className="text-label text-ink-400" style={{ margin: 0 }}>
                  {t("This campaign sync captures campaign settings and 7-day metrics. Ad sets, ad groups, and individual ads are not imported yet.")}
                </p>
              ) : (
                <>
                  <p className="text-label text-ink-400" style={{ margin: 0 }}>
                    {t("These are saved summaries. Individual ads are not available.")}
                  </p>
                  <DataTable
                    label={t("Ad Sets / Groups")}
                    rows={c.ad_sets_json}
                    rowKey={(_, index) => index}
                    columns={[
                      { key: "name", header: t("Name"), cell: (row) => row.name },
                      { key: "status", header: t("Status"), cell: (row) => <StatusPill tone={statusTone(row.status)}>{t(campaignStatusLabel(row.status))}</StatusPill> },
                      { key: "budget", header: t("Budget/d"), cellClassName: "ads-num-col num", cell: (row) => money(row.budgetMinor) },
                      { key: "spend", header: t("7d Spend"), cellClassName: "ads-num-col num", cell: (row) => money(row.spendMinor) },
                    ]}
                  />
                </>
              )}
            </section>
          )}
          {auditEvents.length > 0 && (
            <details className="ads-inset ads-campaign-audit">
              <summary className="text-cardtitle">{t("Workspace audit log")}</summary>
              <p className="text-label text-ink-400" style={{ margin: 0 }}>
                {t("These events are not scoped to this campaign.")}
              </p>
              <div className="ads-audit-list">
                {auditEvents.map((event) => (
                  <div key={event.id} className="ads-audit-item">
                    <div className="ads-row-between">
                      <StatusPill tone={statusTone(event.profile.kind)}>{t(event.profile.kind)}</StatusPill>
                      <span className="text-micro text-ink-500 num">{event.profile.occurred_at}</span>
                    </div>
                    <div>{locale === "zh-TW" ? event.profile.summary_zh ?? event.profile.summary : event.profile.summary}</div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}
