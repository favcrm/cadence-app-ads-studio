import { ApiError } from "@cadence/screen-ui";
import { channel } from "./channel";
import type { DisplayScope } from "./scope";
import { ADS_INVESTIGATION_SLOT } from "./services";

interface InvestigationReceipt {
  message: string;
  alias: string;
  state: "queued" | "delivered" | "answered" | "failed";
  mode: "read_only";
  report_receipt: string;
}

function boundedText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 128;
}

export function parseInvestigationReceipt(value: unknown): InvestigationReceipt | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const receipt = value as Record<string, unknown>;
  if (
    receipt.mode !== "read_only" || !boundedText(receipt.message) || !boundedText(receipt.alias) ||
    !boundedText(receipt.report_receipt) ||
    (receipt.state !== "queued" && receipt.state !== "delivered" && receipt.state !== "answered" && receipt.state !== "failed")
  ) return null;
  return receipt as unknown as InvestigationReceipt;
}

export async function requestInvestigation(scope: DisplayScope, campaignId: string): Promise<InvestigationReceipt> {
  const value = await channel.bridge.slot(scope, ADS_INVESTIGATION_SLOT, { campaign_id: campaignId });
  const receipt = parseInvestigationReceipt(value);
  if (!receipt) throw new ApiError("Invalid investigation receipt", 502, { code: "outcome_unknown" });
  return receipt;
}
