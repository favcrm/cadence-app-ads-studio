import { Button, EmptyState, Select } from "@cadence/screen-ui";
import type { DisplayScope } from "../../bridge/scope";
import {
  isStarterDataset,
  type AdAccountProfile,
  type AdCampaignProfile,
  type AuditEventProfile,
  type Platform,
  type StoredRecord,
} from "../../domain/ads";
import { isSavedWindow, linkedCampaignAccount } from "../../domain/campaignEvidence";
import { InvestigationAction } from "./InvestigationAction";
import { useLocale } from "./locale";
import type { ConnectedAssetsReply } from "./records";
import { campaignStatusLabel, StatusPill, statusTone } from "./StatusPill";

const PREVIEW_LIMIT = 6;

export function OverviewTab({
  accounts,
  campaigns,
  auditEvents,
  connectionsByPlatform,
  canWrite,
  seeding,
  investigationScope,
  requestedRange,
  platformFilter,
  onPlatformChange,
  onSeedStarter,
  onAddAccount,
  onChooseConnectedAccounts,
  onGoSection,
  onOpenCampaign,
  onPrepareInvestigation,
  onShowSaved,
}: {
  accounts: readonly StoredRecord<AdAccountProfile>[];
  campaigns: readonly StoredRecord<AdCampaignProfile>[];
  auditEvents: readonly StoredRecord<AuditEventProfile>[];
  connectionsByPlatform: Partial<Record<Platform, ConnectedAssetsReply>>;
  canWrite: boolean;
  seeding: boolean;
  investigationScope?: DisplayScope | undefined;
  requestedRange: string | undefined;
  platformFilter: "all" | Platform;
  onPlatformChange: (next: "all" | Platform) => void;
  onSeedStarter: () => void;
  onAddAccount: () => void;
  onChooseConnectedAccounts: () => void;
  onGoSection: (section: "campaigns" | "accounts") => void;
  onOpenCampaign: (id: string) => void;
  onPrepareInvestigation: (id: string) => void;
  onShowSaved: () => void;
}) {
  const { locale, canvas, t } = useLocale();
  const savedWindow = isSavedWindow(requestedRange);
  const preview: StoredRecord<AdCampaignProfile>[] = [];
  if (savedWindow) {
    for (const row of campaigns) {
      if (platformFilter !== "all" && row.profile.platform !== platformFilter) continue;
      preview.push(row);
      if (preview.length === PREVIEW_LIMIT) break;
    }
  }
  const sample = isStarterDataset(campaigns);
  const needsSetup = accounts.length === 0 && campaigns.length === 0;
  const platformLabel = (platform: Platform) => platform === "meta" ? t("Meta Ads") : t("Google Ads");

  return (
    <div className="ads-decision-overview">
      <header className="ads-row-between">
        <div className="ads-title-stack">
          <span className="text-label text-ink-400">{t("Decision workspace")}</span>
          <h3 className="ads-campaign-title">{t("What needs attention?")}</h3>
        </div>
        {sample && <StatusPill tone="info">{t("Sample workspace")}</StatusPill>}
      </header>

      <div className="ads-decision-grid">
        <section className="ads-card ads-report-gap" aria-labelledby="ads-attention-title">
          <div className="ads-row-between">
            <h4 className="text-cardtitle" id="ads-attention-title">{t("Needs attention")}</h4>
            <StatusPill tone="warn">{t("Reporting gap")}</StatusPill>
          </div>
          <div className="ads-title-stack">
            <strong>{t("Get comparable evidence before changing spend")}</strong>
            <p className="text-secondary text-ink-400">
              {t("A spend review needs two comparable, completed windows. Saved records cannot tell whether the sample is too small or whether tracking is missing.")}
            </p>
          </div>
          <div className="ads-toolbar">
            <Button variant="primary" onClick={() => onGoSection("accounts")}>{t("Review accounts")}</Button>
            {preview.length > 0 && <Button onClick={() => onGoSection("campaigns")}>{t("Open Campaigns")}</Button>}
          </div>
        </section>

        <section className="ads-card" aria-labelledby="ads-coverage-title">
          <h4 className="text-cardtitle" id="ads-coverage-title">{t("Reporting coverage")}</h4>
          <dl className="ads-coverage-list">
            <div><dt>{t("7 completed days vs previous 7")}</dt><dd>{t("Comparison unavailable")}</dd></div>
            <div><dt>{t("3-day pulse")}</dt><dd>{t("No qualified report")}</dd></div>
            <div><dt>{t("30-day context")}</dt><dd>{t("No qualified report")}</dd></div>
          </dl>
          <p className="text-label text-ink-400">
            {campaigns.length > 0
              ? t("Saved seven-day campaign snapshots have no verified dates. They are not a live report or account total.")
              : t("No campaign snapshots are saved yet.")}
          </p>
        </section>
      </div>

      {needsSetup ? (
        <OverviewSetup
          connectionsByPlatform={connectionsByPlatform}
          canWrite={canWrite}
          seeding={seeding}
          onSeedStarter={onSeedStarter}
          onAddAccount={onAddAccount}
          onChooseConnectedAccounts={onChooseConnectedAccounts}
        />
      ) : (
        <section className="ads-card" aria-labelledby="ads-saved-title">
          <div className="ads-row-between">
            <div className="ads-title-stack">
              <h4 className="text-cardtitle" id="ads-saved-title">{t("Saved campaign records")}</h4>
              <p className="text-label text-ink-400">{t("Delivery status is saved, not live. This preview is not ranked by performance.")}</p>
            </div>
            <Select
              aria-label={t("Platform")}
              size="sm"
              value={platformFilter}
              onChange={(value) => onPlatformChange(value as "all" | Platform)}
              options={[
                { value: "all", label: t("All platforms") },
                { value: "meta", label: platformLabel("meta") },
                { value: "google", label: platformLabel("google") },
              ]}
            />
          </div>
          {!savedWindow ? (
            <div className="ads-inset">
              <p>{t("The requested range is unavailable in the saved snapshot.")}</p>
              <div><Button size="sm" onClick={onShowSaved}>{t("Show saved 7-day data")}</Button></div>
            </div>
          ) : preview.length === 0 ? (
            <p className="text-secondary text-ink-400">{t("No saved campaigns match this platform.")}</p>
          ) : (
            <ul className="ads-review-list">
              {preview.map((row) => {
                const c = row.profile;
                const account = linkedCampaignAccount(c, accounts)?.profile;
                const missingOutcome = c.platform === "meta" ? !c.meta_actions_json?.length : c.google_conversions === null;
                return (
                  <li className="ads-review-row" key={row.id}>
                    <div className="ads-title-stack">
                      <div className="ads-toolbar">
                        <button type="button" className="lnk ads-review-name" onClick={() => onOpenCampaign(row.id)}>{c.name}</button>
                        <StatusPill tone={statusTone(c.status)}>{t(campaignStatusLabel(c.status))}</StatusPill>
                      </div>
                      <p className="text-label text-ink-400">{platformLabel(c.platform)} · {account?.display_name ?? t("Account link unavailable")}</p>
                      {c.status === "LIMITED" && <p className="text-label text-ink-300">{t("Check delivery before judging performance.")}</p>}
                      {missingOutcome && <p className="text-label text-ink-400">{t("Outcome counts were not saved; this is not zero results.")}</p>}
                    </div>
                    <div className="ads-toolbar">
                      <Button size="sm" onClick={() => onOpenCampaign(row.id)}>{t("Open evidence")}</Button>
                      {account && (c.platform === "meta" && investigationScope ? (
                        <InvestigationAction scope={investigationScope} campaignId={row.id} />
                      ) : (
                        <Button size="sm" onClick={() => onPrepareInvestigation(row.id)}>{t("Prepare investigation")}</Button>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {!canvas && auditEvents.length > 0 && (
        <details className="ads-inset ads-campaign-audit">
          <summary className="text-cardtitle">{t("Workspace audit log")}</summary>
          <p className="text-label text-ink-400">{t("Workspace events are not measured campaign outcomes.")}</p>
          <div className="ads-audit-list">
            {auditEvents.slice(0, 4).map(({ id, profile }) => (
              <div key={id} className="ads-audit-item">
                <div className="ads-row-between">
                  <StatusPill tone={statusTone(profile.kind)}>{t(profile.kind)}</StatusPill>
                  <span className="text-label text-ink-400 num">{profile.occurred_at}</span>
                </div>
                <div>{locale === "zh-TW" ? profile.summary_zh ?? profile.summary : profile.summary}</div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function OverviewSetup({
  connectionsByPlatform, canWrite, seeding, onSeedStarter, onAddAccount, onChooseConnectedAccounts,
}: {
  connectionsByPlatform: Partial<Record<Platform, ConnectedAssetsReply>>;
  canWrite: boolean;
  seeding: boolean;
  onSeedStarter: () => void;
  onAddAccount: () => void;
  onChooseConnectedAccounts: () => void;
}) {
  const { canvas, t } = useLocale();
  const connected = (["meta", "google"] as const).some((platform) => connectionsByPlatform[platform]?.connected === true);
  const expired = (["meta", "google"] as const).some((platform) => connectionsByPlatform[platform]?.needs_reconnect === true);
  return (
    <EmptyState name="overview" title={t(connected && canWrite ? "Choose ad accounts" : "Set up Ads Studio")}>
      {canWrite ? (
        <div className="ads-title-stack">
          <p>{t(connected
            ? "Your ad platforms are linked. Choose which ad accounts to track and import their campaigns into this workspace."
            : expired
              ? "Your linked ad platform needs to reconnect before choosing ad accounts."
              : "Connect a Meta Ads or Google Ads account to choose accounts, track spend limits, and import campaigns, or load the synthetic sample dataset.")}</p>
          <div className="ads-toolbar">
            {connected || expired ? (
              <Button variant="primary" onClick={onChooseConnectedAccounts}>{t("Choose ad accounts")}</Button>
            ) : (
              <Button variant="primary" onClick={onAddAccount}>{t("Add ad account")}</Button>
            )}
            <Button loading={seeding} onClick={onSeedStarter}>{t("Load sample workspace")}</Button>
          </div>
        </div>
      ) : (
        <p>{t(canvas ? "Nothing here yet." : "The workspace owner has not set up Ads Studio yet.")}</p>
      )}
    </EmptyState>
  );
}
