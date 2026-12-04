import type { AdAccountProfile, AdCampaignProfile, StoredRecord } from "./ads";

export function isSavedWindow(range: string | undefined): boolean {
  return range === undefined || range === "7d";
}

function matchesCampaignAccount(campaign: AdCampaignProfile, account: AdAccountProfile): boolean {
  return campaign.account_key === account.account_key && campaign.platform === account.platform;
}

export function linkedCampaignAccount(
  campaign: AdCampaignProfile,
  accounts: readonly StoredRecord<AdAccountProfile>[],
): StoredRecord<AdAccountProfile> | undefined {
  return accounts.find(({ profile }) => matchesCampaignAccount(campaign, profile));
}

/** A saved record reference, not a report receipt or permission to run an agent. */
export function savedInvestigationScope(
  campaign: StoredRecord<AdCampaignProfile>,
  account: StoredRecord<AdAccountProfile> | undefined,
  range: string | undefined,
) {
  if (!isSavedWindow(range) || !account || !matchesCampaignAccount(campaign.profile, account.profile)) return null;
  const c = campaign.profile;
  const a = account.profile;
  return {
    source: "ads-studio/saved-campaign",
    level: "campaign",
    platform: c.platform,
    account: { record_id: account.id, revision: account.revision },
    campaign: { record_id: campaign.id, revision: campaign.revision },
    currency: a.currency,
    timezone: a.timezone,
    nominal_window: "7d",
    dates: null,
    comparison: null,
    report_receipt: null,
    coverage: {
      campaign: "saved_record_only",
      delivery_metrics: "Zero spend, impressions, or clicks may be placeholders and are unavailable; positive saved values are not live or verified complete.",
      outcomes: "Explicit Meta action entries are retained separately. A Google conversion zero does not establish tracking completeness when delivery is unknown.",
      ad_sets: "unavailable",
      ads: "unavailable",
      crm_linked_enquiries: "unavailable",
      freshness: "unverified",
    },
    metric_definition: c.platform === "meta"
      ? "Meta action types are separate platform-reported counts; messaging starts are not CRM-verified enquiries or WhatsApp-only outcomes."
      : "Google Ads reported conversions are not Meta actions or CRM-verified enquiries.",
  };
}
