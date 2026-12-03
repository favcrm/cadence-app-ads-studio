import { ApiError, Button } from "@cadence/screen-ui";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { requestInvestigation } from "../../bridge/investigation";
import type { DisplayScope } from "../../bridge/scope";
import { useLocale } from "./locale";

type Outcome =
  | { state: "pending" }
  | { state: "refused"; detail: string }
  | { state: "unknown" }
  | { state: "submitted"; receipt: Awaited<ReturnType<typeof requestInvestigation>> };

const InvestigationContext = createContext<{
  outcomes: ReadonlyMap<string, Outcome>;
  start: (scope: DisplayScope, campaignId: string) => Promise<void>;
} | null>(null);

export function InvestigationProvider({ children }: { children: ReactNode }) {
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, Outcome>>(() => new Map());
  const current = useRef(outcomes);

  function update(campaignId: string, outcome: Outcome | null) {
    const next = new Map(current.current);
    if (outcome) next.set(campaignId, outcome);
    else next.delete(campaignId);
    current.current = next;
    setOutcomes(next);
  }

  async function start(scope: DisplayScope, campaignId: string) {
    const existing = current.current.get(campaignId);
    if (existing && existing.state !== "refused") return;
    update(campaignId, { state: "pending" });
    try {
      update(campaignId, { state: "submitted", receipt: await requestInvestigation(scope, campaignId) });
    } catch (error) {
      if (error instanceof ApiError && (error.code === "cancelled" || error.code === "expired" || error.code === "superseded")) {
        update(campaignId, null);
      } else if (error instanceof ApiError && error.status < 500 && error.code !== "failed" && error.code !== "uncertain" && error.code !== "outcome_unknown") {
        update(campaignId, { state: "refused", detail: error.code === "facts_changed"
          ? "Investigation scope changed. Refresh before trying again." : error.message });
      } else {
        update(campaignId, { state: "unknown" });
      }
    }
  }

  return <InvestigationContext.Provider value={{ outcomes, start }}>{children}</InvestigationContext.Provider>;
}

export function InvestigationAction({ scope, campaignId }: { scope: DisplayScope; campaignId: string }) {
  const { t } = useLocale();
  const investigation = useContext(InvestigationContext)!;
  const outcome = investigation.outcomes.get(campaignId);
  const pending = outcome?.state === "pending";

  return (
    <div className="ads-title-stack">
      <div>
        <Button size="sm" variant="primary" loading={pending} disabled={pending || outcome?.state === "submitted" || outcome?.state === "unknown"} onClick={() => void investigation.start(scope, campaignId)}>
          {t("Investigate with agent")}
        </Button>
      </div>
      {outcome && outcome.state !== "pending" && (
        <div className="text-label text-ink-400" role="status">
          {outcome.state === "refused" ? t(outcome.detail) : outcome.state === "unknown" ? (
            t("Investigation status is unknown. Check Workspace Chat before trying again.")
          ) : (
            <>
              {outcome.receipt.state === "failed" ? t("Investigation failed")
                : outcome.receipt.state === "answered" ? t("Investigation answered")
                  : outcome.receipt.state === "delivered" ? t("Investigation delivered") : t("Investigation queued")}
              {" · "}{outcome.receipt.alias}<br />
              <details className="ads-investigation-receipt">
                <summary>{t("Investigation receipts")}</summary>
                <div>{t("Request ID")}: <span className="num">{outcome.receipt.message}</span></div>
                <div>{t("Report receipt")}: <span className="num">{outcome.receipt.report_receipt}</span></div>
              </details>
            </>
          )}
        </div>
      )}
    </div>
  );
}
