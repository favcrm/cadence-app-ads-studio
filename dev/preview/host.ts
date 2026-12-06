import { operations } from "../../app/screens/ads-studio/screens.json";

type SectionId = "overview" | "campaigns" | "proposals" | "creatives" | "accounts";

interface StoredRow {
  id: string;
  revision: number;
  profile: Record<string, unknown>;
}

const SECTIONS: { id: SectionId; en: string; zh: string }[] = [
  { id: "overview", en: "Overview", zh: "總覽" },
  { id: "campaigns", en: "Campaigns", zh: "廣告活動" },
  { id: "proposals", en: "Changes", zh: "變更提案" },
  { id: "creatives", en: "Creatives", zh: "廣告素材" },
  { id: "accounts", en: "Accounts", zh: "帳號與連線" },
];

const VIEW_PRESETS: Record<string, { section: SectionId; params: Record<string, string> }> = {
  default: { section: "overview", params: {} },
  oauth_return_google: { section: "accounts", params: { connect_provider: "googleads" } },
  oauth_return_meta: { section: "accounts", params: { connect_provider: "metaads" } },
  partial_retry: { section: "overview", params: {} },
  campaign_audit: {
    section: "campaigns",
    params: { range: "7d", platform: "meta", status: "LIMITED" },
  },
  overview_range: {
    section: "overview",
    params: { range: "30d", platform: "google" },
  },
};

function randomNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const DIGEST = `sha256:${"a".repeat(64)}`;
const TABLES = new Map<string, StoredRow[]>([
  ["ad_accounts", []],
  ["ad_campaigns", []],
  ["ad_proposals", []],
  ["creative_assets", []],
  ["audit_events", []],
]);

let seq = 1;
let googleFailOnce = false;
const metaReloadFixture = new URLSearchParams(window.location.search).get("meta_reload") === "1";
const metaFixtureKey = "ads-studio-preview-meta-reload";
// AOS-861 shared qualification account fixture (the picker requests account totals).
const metaReportAccounts = [
  { connection_id: "con_meta_report_test", account_id: "act_600", name: "Same Brand", currency: "HKD", timezone: "Asia/Hong_Kong", is_default: true },
  { connection_id: "con_meta_report_test", account_id: "act_601", name: "Same Brand", currency: "USD", timezone: "America/Los_Angeles", is_default: false },
];
const metaFixtureToday = Date.UTC(2026, 10, 8);
type SyntheticReport = {
  connection_id: unknown; account_id: unknown; days: unknown; since: string; until: string;
  timezone: string; currency: string; fetched_at: string; attribution: string; status: string;
  report_receipt: string; metrics: { spend: number; impressions: number; clicks: number; link_clicks: number; messaging_starts: null };
};
type MetaFixture = { count: number; attempts: Record<string, SyntheticReport> };
let metaFixture: MetaFixture = metaReloadFixture
  ? JSON.parse(sessionStorage.getItem(metaFixtureKey) ?? '{"count":0,"attempts":{}}')
  : { count: 0, attempts: {} };
function saveMetaFixture(): void {
  if (metaReloadFixture) {
    sessionStorage.setItem(metaFixtureKey, JSON.stringify(metaFixture));
    document.documentElement.dataset.metaProviderReads = String(metaFixture.count);
  }
}
saveMetaFixture();
const state = {
  nonce: randomNonce(),
  generation: 1,
  section: "overview" as SectionId,
  recordId: null as string | null,
  params: {} as Record<string, string>,
  canvas: false,
  theme: "dark" as "dark" | "light",
  locale: "en" as "en" | "zh-TW",
  port: null as MessagePort | null,
  ready: false,
};

// Mirror the host's `ads`, `record` and `p.*` URL contract in the synthetic rig.
function readRoute(): void {
  const query = new URLSearchParams(window.location.search);
  state.section = SECTIONS.find(({ id }) => id === query.get("ads"))?.id ?? "overview";
  state.recordId = query.get("record");
  state.params = Object.fromEntries(
    [...query].filter(([key]) => key.startsWith("p.")).map(([key, value]) => [key.slice(2), value]),
  );
}

function writeRoute(replace = false): void {
  if (state.canvas) return;
  const url = new URL(window.location.href);
  if (state.section === "overview") url.searchParams.delete("ads");
  else url.searchParams.set("ads", state.section);
  if (state.recordId === null) url.searchParams.delete("record");
  else url.searchParams.set("record", state.recordId);
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith("p.")) url.searchParams.delete(key);
  }
  for (const [key, value] of Object.entries(state.params)) url.searchParams.set(`p.${key}`, value);
  if (url.href !== window.location.href) {
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }
}

const frame = document.getElementById("ads-frame") as HTMLIFrameElement;
const frameWrap = document.getElementById("pv-frame-wrap")!;
const tabsEl = document.getElementById("pv-tabs")!;
const statusEl = document.getElementById("pv-status")!;
const btnSurface = document.getElementById("btn-surface") as HTMLButtonElement;
const selView = document.getElementById("sel-view") as HTMLSelectElement;
const btnTheme = document.getElementById("btn-theme") as HTMLButtonElement;
const btnLocale = document.getElementById("btn-locale") as HTMLButtonElement;
const btnReset = document.getElementById("btn-reset") as HTMLButtonElement;

function tableRows(name?: unknown): StoredRow[] | null {
  const key = typeof name === "string" && name.length > 0 ? name : "ad_accounts";
  return TABLES.get(key) ?? null;
}

function rowCountSummary(): string {
  let total = 0;
  for (const list of TABLES.values()) total += list.length;
  return `${state.ready ? "ready" : "connecting"} · ${total} rows · ${state.canvas ? "canvas(ro)" : "primary"}`;
}

function renderChrome(): void {
  document.documentElement.setAttribute("data-theme", state.theme);
  frameWrap.classList.toggle("is-canvas", state.canvas);
  btnSurface.textContent = state.canvas ? "Surface: Chat Canvas" : "Surface: Full App";
  btnSurface.setAttribute("aria-pressed", String(state.canvas));
  btnTheme.textContent = state.theme === "light" ? "Theme: Light" : "Theme: Dark";
  btnTheme.setAttribute("aria-pressed", String(state.theme === "light"));
  btnLocale.textContent = state.locale === "zh-TW" ? "Locale: zh-TW" : "Locale: EN";
  btnLocale.setAttribute("aria-pressed", String(state.locale === "zh-TW"));
  statusEl.textContent = rowCountSummary();

  tabsEl.innerHTML = "";
  for (const sec of SECTIONS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pv-tab";
    btn.dataset.section = sec.id;
    btn.textContent = state.locale === "zh-TW" ? sec.zh : sec.en;
    btn.setAttribute("aria-selected", String(state.section === sec.id));
    btn.addEventListener("click", () => {
      state.section = sec.id;
      state.recordId = null;
      delete state.params.id;
      writeRoute();
      pushScreen();
      renderChrome();
    });
    tabsEl.appendChild(btn);
  }
}

function pushScreen(): void {
  if (!state.port) return;
  state.port.postMessage({
    v: 2,
    op: "screen",
    tag: "ads-studio",
    install_id: "install_ads_preview",
    context_id: "default",
    digest: DIGEST,
    installation: {
      install_id: "install_ads_preview",
      name: "ads-studio",
      title: "Ads Studio",
      version: "0.1.0",
      digest: DIGEST,
      summary: "Synthetic Ads Studio host preview.",
    },
    contexts: SECTIONS.map((s) => ({
      id: s.id,
      label: state.locale === "zh-TW" ? s.zh : s.en,
    })),
    actions: operations,
    presentation_locale: state.locale,
    route: {
      section: state.section,
      view: "list",
      record_id: state.recordId,
      segment_id: null,
      params: { ...state.params },
    },
  });
}

function pushSurface(): void {
  if (!state.port) return;
  if (state.canvas) {
    state.port.postMessage({ v: 1, op: "surface", role: "canvas", modal: false, readOnly: true });
  } else {
    state.port.postMessage({ v: 1, op: "surface", role: "primary", modal: false });
  }
}

function okReply(id: string, data: unknown): void {
  state.port?.postMessage({ v: 2, op: "reply", id, ok: true, data });
}

function failReply(id: string, code: string, text: string): void {
  state.port?.postMessage({ v: 2, op: "reply", id, ok: false, refusal: { code, text } });
}


function handleCall(id: string, verb: string, args: Record<string, unknown>): void {
  if (!operations.includes(verb)) {
    return failReply(id, "forbidden", `Operation ${verb} is not declared by this screen`);
  }
  if (verb === "connections.ads.report.accounts") {
    okReply(id, { accounts: metaReportAccounts, incomplete: false, reload_safe: true });
    return;
  }
  if (verb === "connections.ads.report.read") {
    const selected = metaReportAccounts.find(
      (account) => account.connection_id === args.connection_id && account.account_id === args.account_id,
    );
    if (!selected || ![3, 7, 30].includes(args.days as number) ||
        Object.keys(args).some((key) => !["connection_id", "account_id", "days", "after_receipt", "recover_only"].includes(key)) ||
        (args.after_receipt !== undefined && typeof args.after_receipt !== "string") ||
        (args.recover_only !== undefined && args.recover_only !== true) ||
        (args.recover_only === true && args.after_receipt !== undefined)) {
      return failReply(id, "invalid", "Invalid synthetic report request");
    }
    const key = JSON.stringify([args.connection_id, args.account_id, args.days]);
    let report = metaFixture.attempts[key];
    if (!report && args.recover_only === true) {
      return failReply(id, "report_not_started", "No synthetic report attempt exists");
    }
    if (!report && args.after_receipt !== undefined) {
      return failReply(id, "report_unavailable", "No synthetic report receipt exists");
    }
    if (!report || args.after_receipt === report.report_receipt) {
      const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
      report = {
        connection_id: selected.connection_id, account_id: selected.account_id, days: args.days,
        since: date(metaFixtureToday - (args.days as number) * 86400000), until: "2026-11-07",
        timezone: selected.timezone, currency: selected.currency,
        fetched_at: "2026-11-08T12:00:00Z", attribution: "7d_click", status: "complete",
        report_receipt: `synthetic_${++metaFixture.count}`,
        metrics: { spend: 14.28, impressions: 205, clicks: 30, link_clicks: 20, messaging_starts: null },
      };
      metaFixture.attempts[key] = report;
      saveMetaFixture();
      if (metaReloadFixture && metaFixture.count === 1) {
        return failReply(id, "report_outcome_unknown", "Synthetic report outcome unknown");
      }
    }
    okReply(id, report);
    return;
  }


  if (verb === "screen.route.patch") {
    if (typeof args.section === "string" && SECTIONS.some((s) => s.id === args.section)) {
      state.section = args.section as SectionId;
    }
    if (typeof args.record_id === "string" || args.record_id === null) {
      state.recordId = args.record_id;
    }
    if (args.params && typeof args.params === "object" && !Array.isArray(args.params)) {
      state.params = { ...(args.params as Record<string, string>) };
    }
    writeRoute(args.replace === true);
    okReply(id, {});
    pushScreen();
    renderChrome();
    return;
  }

  if (verb === "records.list") {
    const rows = tableRows(args.table);
    if (!rows) return failReply(id, "not_found", "Unknown table");
    const limit = typeof args.limit === "number" ? args.limit : 100;
    const slice = rows.slice(0, limit).map((r) => ({
      id: r.id,
      revision: r.revision,
      profile: structuredClone(r.profile),
    }));
    okReply(id, { records: slice, total: rows.length, truncated: false, next_cursor: null });
    return;
  }

  if (verb === "records.show") {
    const rows = tableRows(args.table);
    const found = rows?.find((r) => r.id === args.record_id);
    if (!found) return failReply(id, "not_found", "Record not found");
    okReply(id, { record: structuredClone(found) });
    return;
  }

  if (verb === "records.create") {
    const rows = tableRows(args.table);
    if (!rows) return failReply(id, "invalid", "Unknown table");
    const recId = typeof args.record_id === "string" ? args.record_id : `rec_${seq++}`;
    if (rows.some((r) => r.id === recId)) {
      return failReply(id, "conflict", `Duplicate record_id: ${recId}`);
    }
    const created: StoredRow = {
      id: recId,
      revision: 1,
      profile: structuredClone(args.profile as Record<string, unknown>),
    };
    rows.push(created);
    okReply(id, { record: created });
    renderChrome();
    return;
  }

  if (verb === "records.update") {
    if (args.table === "audit_events") {
      return failReply(id, "conflict", "audit_events is append_only");
    }
    const rows = tableRows(args.table);
    const found = rows?.find((r) => r.id === args.record_id);
    if (!found) return failReply(id, "not_found", "Record not found");
    if (args.expected_revision !== found.revision) {
      return failReply(id, "stale_revision", "Expected revision does not match current row");
    }
    found.revision += 1;
    found.profile = structuredClone(args.profile as Record<string, unknown>);
    okReply(id, { record: structuredClone(found) });
    renderChrome();
    return;
  }

  if (verb === "records.batch") {
    const items = Array.isArray(args.items) ? args.items : [];
    const created: StoredRow[] = [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Record<string, unknown>;
      const rows = tableRows(entry.table);
      if (!rows) return failReply(id, "invalid", `Unknown table: ${String(entry.table)}`);
      const recId = typeof entry.record_id === "string" ? entry.record_id : `rec_${seq++}`;
      const row: StoredRow = {
        id: recId,
        revision: 1,
        profile: structuredClone(entry.profile as Record<string, unknown>),
      };
      rows.push(row);
      created.push(row);
    }
    okReply(id, { created_count: created.length });
    renderChrome();
    return;
  }

  if (verb === "connections.assets") {
    if (args.toolkit === "metaads") {
      okReply(id, {
        toolkit: "metaads",
        connected: true,
        needs_reconnect: false,
        connections: [
          {
            connection_id: "con_pv_meta",
            account: "ads@specialtyroast.example",
            kind: "meta_ad_account",
            selected: "act_872629204289636",
            assets: [
              {
                value: "act_872629204289636",
                label: "Roastery Main Meta",
                permission: "active",
                selectable: true,
                currency: "HKD",
                timezone: "Asia/Hong_Kong",
              },
              {
                value: "act_112233445566",
                label: "Holiday Pop-up Meta",
                permission: "active",
                selectable: true,
                currency: "HKD",
                timezone: "Asia/Hong_Kong",
              },
            ],
          },
        ],
      });
      return;
    }
    if (args.toolkit === "googleads") {
      okReply(id, {
        toolkit: "googleads",
        connected: true,
        needs_reconnect: false,
        connections: [
          {
            connection_id: "con_pv_google",
            account: "mcc@specialtyroast.example",
            kind: "google_ads_customer",
            selected: "4128903310",
            assets: [
              {
                value: "9012240018",
                label: "Agency MCC",
                permission: "manager",
                selectable: false,
                currency: "HKD",
                timezone: "Asia/Hong_Kong",
              },
              {
                value: "4128903310",
                label: "Brand HK Client",
                permission: "accessible",
                selectable: true,
                currency: "HKD",
                timezone: "Asia/Hong_Kong",
                login_customer_id: "9012240018",
              },
            ],
          },
        ],
      });
      return;
    }
  }

  if (verb === "connections.connect") {
    const toolkit = args.toolkit === "googleads" ? "googleads" : "metaads";
    state.section = "accounts";
    state.params = { connect_provider: toolkit };
    okReply(id, { started: true });
    pushScreen();
    renderChrome();
    return;
  }

  if (verb === "connections.ads.campaigns") {
    if (args.toolkit === "googleads" && googleFailOnce) {
      googleFailOnce = false;
      return failReply(id, "rate_limited", "Google Ads quota throttled briefly. Retry sync to finish.");
    }
    if (args.toolkit === "metaads") {
      okReply(id, {
        toolkit: "metaads",
        platform: "meta",
        connection_id: String(args.connection_id ?? "con_pv_meta"),
        account_id: String(args.account_id ?? "act_872629204289636"),
        login_customer_id: null,
        currency: "HKD",
        status: "ok",
        truncated: false,
        synced_at: new Date().toISOString(),
        levels: { campaigns: 2, ads: null },
        ads_status: "not_imported",
        warnings: [],
        campaigns: [
          {
            external_campaign_id: "1202091100",
            name: "Single Origin Bean Subscription",
            objective: "OUTCOME_SALES",
            status: "ACTIVE",
            daily_budget_minor: 50000,
            spend_7d_minor: 285000,
            impressions_7d: 24500,
            clicks_7d: 790,
            google_conversions: null,
            meta_actions_json: [
              { actionType: "purchase", value: 22 },
              { actionType: "lead", value: 9 },
            ],
            cpa_minor: 12955,
          },
          {
            external_campaign_id: "1202091199",
            name: "Winter Tasting Waitlist (Paused)",
            objective: "OUTCOME_LEADS",
            status: "PAUSED",
            daily_budget_minor: 25000,
            spend_7d_minor: 0,
            impressions_7d: 0,
            clicks_7d: 0,
            google_conversions: null,
            meta_actions_json: [],
            cpa_minor: null,
          },
        ],
      });
      return;
    }
    if (args.toolkit === "googleads") {
      okReply(id, {
        toolkit: "googleads",
        platform: "google",
        connection_id: String(args.connection_id ?? "con_pv_google"),
        account_id: String(args.account_id ?? "4128903310"),
        login_customer_id: typeof args.login_customer_id === "string" ? args.login_customer_id : "9012240018",
        currency: "HKD",
        status: "ok",
        truncated: false,
        synced_at: new Date().toISOString(),
        levels: { campaigns: 1, ads: null },
        ads_status: "not_imported",
        warnings: [],
        campaigns: [
          {
            external_campaign_id: "88019944",
            name: "Search — Specialty Beans HK",
            objective: "SEARCH",
            status: "ACTIVE",
            daily_budget_minor: 60000,
            spend_7d_minor: 310000,
            impressions_7d: 19400,
            clicks_7d: 880,
            google_conversions: 31,
            meta_actions_json: null,
            cpa_minor: 10000,
          },
        ],
      });
      return;
    }
  }

  failReply(id, "forbidden", `Operation ${verb} is unavailable`);
}

window.addEventListener("message", (ev) => {
  if (ev.origin !== window.location.origin || ev.source !== frame.contentWindow) return;
  const msg = ev.data;
  if (
    !msg ||
    typeof msg !== "object" ||
    msg.v !== 1 ||
    msg.op !== "init" ||
    msg.tag !== "ads-studio" ||
    msg.bridge_nonce !== state.nonce ||
    msg.generation !== state.generation
  ) {
    return;
  }
  const port = ev.ports[0];
  if (!port) return;
  state.port?.close();
  state.port = port;
  state.ready = false;

  port.onmessage = (portEv) => {
    const packet = portEv.data;
    if (!packet || typeof packet !== "object") return;
    if (packet.op === "ready") {
      state.ready = true;
      pushScreen();
      pushSurface();
      renderChrome();
      return;
    }
    if (packet.v === 2 && packet.op === "call" && typeof packet.id === "string") {
      handleCall(packet.id, String(packet.verb ?? ""), (packet.args ?? {}) as Record<string, unknown>);
    }
  };
  port.start();
});

function mountFrame(): void {
  state.nonce = randomNonce();
  state.generation += 1;
  state.ready = false;
  const qs = new URLSearchParams({
    nonce: state.nonce,
    gen: String(state.generation),
    origin: window.location.origin,
    theme: state.theme,
  });
  frame.src = `/dev/preview/frame.html?${qs.toString()}`;
  renderChrome();
}

btnSurface.addEventListener("click", () => {
  state.canvas = !state.canvas;
  pushSurface();
  pushScreen();
  renderChrome();
});

selView.addEventListener("change", () => {
  googleFailOnce = selView.value === "partial_retry";
  const preset = VIEW_PRESETS[selView.value] ?? VIEW_PRESETS.default;
  state.section = preset.section;
  state.recordId = null;
  state.params = { ...preset.params };
  writeRoute();
  pushScreen();
  renderChrome();
});

btnTheme.addEventListener("click", () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  frame.contentWindow?.postMessage(
    { type: "preview-theme", theme: state.theme },
    window.location.origin,
  );
  renderChrome();
});

btnLocale.addEventListener("click", () => {
  state.locale = state.locale === "en" ? "zh-TW" : "en";
  pushScreen();
  renderChrome();
});

btnReset.addEventListener("click", () => {
  for (const rows of TABLES.values()) rows.length = 0;
  metaFixture = { count: 0, attempts: {} };
  saveMetaFixture();
  state.section = "overview";
  state.recordId = null;
  state.params = {};
  writeRoute(true);
  selView.value = "default";
  mountFrame();
});

window.addEventListener("popstate", () => {
  readRoute();
  pushScreen();
  renderChrome();
});
readRoute();
renderChrome();
mountFrame();
