import { ApiError, Button } from "@cadence/screen-ui";
import { useRef, useState } from "react";
import { requestInvestigation } from "../../bridge/investigation";
import type { DisplayScope } from "../../bridge/scope";
import { useLocale } from "./locale";

type Outcome =
  | { state: "refused"; detail: string }
  | { state: "unknown" }
  | { state: "submitted"; receipt: Awaited<ReturnType<typeof requestInvestigation>> };

export function InvestigationAction({ scope, campaignId }: { scope: DisplayScope; campaignId: string }) {
  const { t } = useLocale();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function start() {
    if (inFlight.current || outcome?.state === "submitted" || outcome?.state === "unknown") return;
    inFlight.current = true;
    setPending(true);
    setOutcome(null);
    try {
      setOutcome({ state: "submitted", receipt: await requestInvestigation(scope, campaignId) });
    } catch (error) {
      if (error instanceof ApiError && (error.code === "cancelled" || error.code === "expired" || error.code === "superseded")) return;
      if (error instanceof ApiError && error.status < 500 && error.code !== "failed") {
        setOutcome({ state: "refused", detail: error.message });
      } else {
        setOutcome({ state: "unknown" });
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="ads-title-stack">
      <div>
        <Button size="sm" variant="primary" loading={pending} disabled={outcome?.state === "submitted" || outcome?.state === "unknown"} onClick={() => void start()}>
          {t("Investigate with agent")}
        </Button>
      </div>
      {outcome && (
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
