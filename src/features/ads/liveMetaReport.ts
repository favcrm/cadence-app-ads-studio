import type { HostCall } from "../../bridge/services";

export type ReportDays = 3 | 7 | 30;
export interface MetaAccount {
  connection_id: string; account_id: string; name: string;
  currency: string | null; timezone: string | null; is_default: boolean;
}
export interface MetaReport {
  connection_id: string; account_id: string; days: ReportDays;
  since: string; until: string; timezone: string; currency: string | null;
  fetched_at: string; attribution: "7d_click"; status: "complete" | "empty";
  report_receipt: string;
  metrics: { spend: number | null; impressions: number | null; clicks: number | null; link_clicks: number | null; messaging_starts: number | null } | null;
}
const bag = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const nullableText = (value: unknown): value is string | null => value === null || text(value);
const periodMs = (day: string) => {
  const ms = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day ? ms : NaN;
};
export const accountKey = (a: MetaAccount) => JSON.stringify([a.connection_id, a.account_id]);

export function parseAccounts(value: unknown): { accounts: MetaAccount[]; incomplete: boolean } {
  if (!bag(value) || value.reload_safe !== true || !Array.isArray(value.accounts) || typeof value.incomplete !== "boolean") throw new Error("Invalid accounts receipt");
  const seen = new Set<string>();
  const accounts = value.accounts.map((a: unknown): MetaAccount => {
    if (!bag(a) || !text(a.connection_id) || typeof a.account_id !== "string" || !/^act_\d+$/.test(a.account_id) || !text(a.name) || !nullableText(a.currency) || !nullableText(a.timezone) || typeof a.is_default !== "boolean") throw new Error("Invalid account");
    const account: MetaAccount = { connection_id: a.connection_id, account_id: a.account_id, name: a.name, currency: a.currency, timezone: a.timezone, is_default: a.is_default };
    const key = accountKey(account);
    if (seen.has(key)) throw new Error("Duplicate account");
    seen.add(key);
    return account;
  });
  return { accounts, incomplete: value.incomplete };
}

export function parseReport(value: unknown, account: MetaAccount, days: ReportDays): MetaReport {
  if (!bag(value) || value.connection_id !== account.connection_id || value.account_id !== account.account_id || value.days !== days ||
      !text(value.since) || !text(value.until) || periodMs(value.until) - periodMs(value.since) !== (days - 1) * 86_400_000 ||
      !text(value.timezone) || !nullableText(value.currency) || !text(value.fetched_at) || !Number.isFinite(Date.parse(value.fetched_at)) ||
      value.attribution !== "7d_click" || (value.status !== "complete" && value.status !== "empty") || !text(value.report_receipt)) {
    throw new Error("Invalid report receipt");
  }
  if (value.status === "empty" ? value.metrics !== null : !bag(value.metrics)) throw new Error("Invalid report metrics");
  if (bag(value.metrics)) {
    for (const key of ["spend", "impressions", "clicks", "link_clicks", "messaging_starts"]) {
      const n = value.metrics[key];
      if (n !== null && (typeof n !== "number" || !Number.isFinite(n) || n < 0)) throw new Error("Invalid report metric");
    }
  }
  return value as unknown as MetaReport;
}

export interface LiveState {
  accounts: MetaAccount[] | null; incomplete: boolean; accountsError: boolean;
  selected: string; days: ReportDays; loading: boolean; error: "unavailable" | "outcome_unknown" | null; report: MetaReport | null;
  staleReceipt: string | null; notSent: "insufficient_balance" | "released" | null;
}
export class LiveMetaController {
  state: LiveState = { accounts: null, incomplete: false, accountsError: false, selected: "", days: 7, loading: false, error: null, report: null, staleReceipt: null, notSent: null };
  private generation = 0;
  constructor(private call: HostCall, private changed: (state: LiveState) => void) {}
  private update(patch: Partial<LiveState>) { this.state = { ...this.state, ...patch }; this.changed(this.state); }
  dispose() { this.generation++; }
  async loadAccounts() {
    const generation = ++this.generation;
    try {
      const result = parseAccounts(await this.call("connections.ads.report.accounts", {}));
      if (generation !== this.generation) return;
      const defaults = result.accounts.filter((a) => a.is_default);
      const initial = result.accounts.length === 1 ? result.accounts[0] : defaults.length === 1 ? defaults[0] : undefined;
      this.update({ ...result, selected: initial ? accountKey(initial) : "", accountsError: false });
    } catch { if (generation === this.generation) this.update({ accountsError: true }); }
  }
  select(selected: string) { this.generation++; this.update({ selected, report: null, staleReceipt: null, notSent: null, error: null, loading: false }); }
  period(days: ReportDays) { this.generation++; this.update({ days, report: null, staleReceipt: null, notSent: null, error: null, loading: false }); }
  async read() {
    const account = this.state.accounts?.find((a) => accountKey(a) === this.state.selected);
    if (!account || this.state.loading) return;
    const days = this.state.days;
    const afterReceipt = this.state.report?.report_receipt ?? this.state.staleReceipt;
    const recoverOnly = this.state.error === "outcome_unknown";
    const generation = ++this.generation;
    this.update({ report: null, staleReceipt: null, notSent: null, error: null, loading: true });
    try {
      const result = await this.call("connections.ads.report.read", {
        connection_id: account.connection_id, account_id: account.account_id, days,
        ...(afterReceipt ? { after_receipt: afterReceipt } : recoverOnly ? { recover_only: true as const } : {}),
      });
      if (bag(result) && (result.status === "not_sent" || result.status === "previous_report_unavailable")) {
        if (result.connection_id !== account.connection_id || result.account_id !== account.account_id || result.days !== days) throw new Error("Invalid decision scope");
        if (result.status === "not_sent") {
          if ((result.reason !== "insufficient_balance" && result.reason !== "released") ||
              Object.keys(result).some((key) => !["status", "reason", "connection_id", "account_id", "days"].includes(key))) throw new Error("Invalid report decision");
          if (generation === this.generation) this.update({ notSent: result.reason, loading: false });
        } else {
          if (!text(result.report_receipt) ||
              Object.keys(result).some((key) => !["status", "report_receipt", "connection_id", "account_id", "days"].includes(key))) throw new Error("Invalid report decision");
          if (generation === this.generation) this.update({ staleReceipt: result.report_receipt, loading: false });
        }
        return;
      }
      const report = parseReport(result, account, days);
      if (generation === this.generation) this.update({ report, loading: false });
    } catch (err) {
      const code = err && typeof err === "object" && "code" in err ? err.code : null;
      const error = !code || code === "connection_lost" || code === "failed" || code === "uncertain" || code === "report_outcome_unknown"
        ? "outcome_unknown" : "unavailable";
      if (generation !== this.generation) return;
      this.update({ error, loading: false });
    }
  }
}
