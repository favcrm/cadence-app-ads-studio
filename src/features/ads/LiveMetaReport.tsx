import { Button, ErrorNotice, Loading, Select } from "@cadence/screen-ui";
import { useEffect, useState } from "react";
import type { DisplayScope } from "../../bridge/scope";
import { clientFor } from "../../bridge/services";
import { accountKey, LiveMetaController, type LiveState, type ReportDays } from "./liveMetaReport";
import { useLocale } from "./locale";

export function LiveMetaReport({ scope }: { scope: DisplayScope }) {
  const { t, locale } = useLocale();
  const [controller] = useState(() => new LiveMetaController(clientFor(scope), (next) => setState(next)));
  const [state, setState] = useState<LiveState>(controller.state);
  useEffect(() => { void controller.loadAccounts(); return () => controller.dispose(); }, [controller]);
  const report = state.report;
  const number = (value: number | null) => value === null ? "—" : new Intl.NumberFormat(locale, { maximumFractionDigits: 20 }).format(value);
  return (
    <section className="ads-card ads-title-stack" aria-labelledby="live-meta-title">
      <h4 className="text-cardtitle" id="live-meta-title">{t("Live Meta account report")}</h4>
      <p className="text-label text-ink-400">{t("Does not update saved campaigns or account defaults. A live read may use workspace credits.")}</p>
      {state.accountsError ? <ErrorNotice>{t("Meta accounts are unavailable.")}</ErrorNotice> : state.accounts === null ? (
        <Loading>{t("Loading Meta accounts…")}</Loading>
      ) : state.accounts.length === 0 ? <>{state.incomplete && <p>{t("Some accounts may be missing.")}</p>}<p>{t("No Meta accounts are available.")}</p></> : (
        <>
          {state.incomplete && <p>{t("Some accounts may be missing.")}</p>}
          <div className="ads-toolbar">
            <Select id="live-meta-account" aria-label={t("Choose a Meta account")} size="sm" value={state.selected} onChange={(value) => controller.select(value)} options={[
              { value: "", label: t("Select an account") },
              ...state.accounts.map((a) => ({ value: accountKey(a), label: `${a.name} · ${a.account_id} · ${a.connection_id}` })),
            ]} />
            <Select aria-label={t("Completed days")} size="sm" value={String(state.days)} onChange={(value) => controller.period(Number(value) as ReportDays)} options={[
              { value: "3", label: t("Last 3 completed days") },
              { value: "7", label: t("Last 7 completed days") },
              { value: "30", label: t("Last 30 completed days") },
            ]} />
            <Button size="sm" variant="primary" disabled={!state.selected || state.loading} onClick={() => void controller.read()}>{t(report || state.staleReceipt ? "Load a fresh live report" : state.error === "outcome_unknown" ? "Check previous report" : "Load live report")}</Button>
          </div>
          {state.loading && <Loading>{t("Loading live report…")}</Loading>}
          {state.error && <ErrorNotice>{state.error === "outcome_unknown"
            ? t("Report outcome unknown. Check the previous report or recent workspace usage before requesting a fresh one.")
            : t("Live report unavailable for this account.")}</ErrorNotice>}
          {state.notSent && <p role="status">{state.notSent === "insufficient_balance"
            ? t("The report was not sent because the workspace balance is insufficient. No credits were charged.")
            : t("The previous request was not charged. You can try again.")}</p>}
          {state.staleReceipt && <p role="status">{t("The previous report is unavailable. Loading a fresh report may use workspace credits.")}</p>}
          {report && <div aria-live="polite" className="ads-title-stack">
            <dl className="ads-coverage-list">
              <div><dt>{t("Date range")}</dt><dd>{report.since} – {report.until}</dd></div>
              <div><dt>{t("Account timezone")}</dt><dd>{report.timezone}</dd></div>
              <div><dt>{t("Currency")}</dt><dd>{report.currency ?? "—"}</dd></div>
              <div><dt>{t("Fetched")}</dt><dd>{report.fetched_at}</dd></div>
              {report.metrics && <>
                <div><dt>{t("Spend")}</dt><dd>{number(report.metrics.spend)} {report.currency ?? ""}</dd></div>
                <div><dt>{t("Impressions")}</dt><dd>{number(report.metrics.impressions)}</dd></div>
                <div><dt>{t("All clicks")}</dt><dd>{number(report.metrics.clicks)}</dd></div>
                <div><dt>{t("Link clicks")}</dt><dd>{number(report.metrics.link_clicks)}</dd></div>
                <div><dt>{t("Messaging starts")}</dt><dd>{number(report.metrics.messaging_starts)}</dd></div>
              </>}
            </dl>
            {report.status === "empty" && <p>{t("No report data for this period.")}</p>}
            <p className="text-label text-ink-400">{t("All clicks include interactions beyond link clicks. Messaging starts are not CRM-verified enquiries.")}</p>
            <p className="text-label text-ink-400">{t("Meta attribution: 7-day click. A dash means unavailable, not zero.")}</p>
          </div>}
        </>
      )}
    </section>
  );
}
