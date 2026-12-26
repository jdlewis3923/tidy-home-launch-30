/**
 * /founding visit tracker. Batches rows into founding_events; never records typed values —
 * only field ids, valid/invalid, button labels (page copy), timings and outcomes.
 */
type Ctx = { session: string; src: string | null; zip: string | null; lang: string; step: string };
type Row = { session_id: string; event: string; step: string | null; src: string | null; zip: string | null; lang: string; detail: Record<string, unknown>; ms: number | null; user_agent: string };

import { repeatedTapDetector } from "./foundingFlow";
import { isInternalDevice } from "./internalDevice";

const URL_BASE = import.meta.env.VITE_SUPABASE_URL as string;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
let ctx: Ctx | null = null;
let queue: Row[] = [];
let timer: number | undefined;
let stepAt = Date.now();
let pageAt = Date.now();
const focusAt = new Map<string, number>();
let installed = false;
let errorsSent = 0;
let bearer: string | null = null;
const repeated = repeatedTapDetector();
/** Signed-in visitors (admins) send their token so the database marks their rows as test. */
export function setTrackerToken(token: string | null) { bearer = token; }

function flush(keepalive = false) {
  if (timer) { clearTimeout(timer); timer = undefined; }
  if (isInternalDevice()) { queue = []; return; }
  if (!queue.length || !URL_BASE) return;
  const rows = queue.splice(0, 50);
  void fetch(`${URL_BASE}/rest/v1/founding_events`, {
    method: "POST", keepalive,
    headers: { apikey: KEY, Authorization: `Bearer ${bearer ?? KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(rows),
  }).catch(() => {});
  if (queue.length) flush(keepalive);
}

/** Sent at once: failures, exits, and the first-screen milestones a visitor who closes the app would otherwise lose. */
const SEND_NOW = new Set(["js_error", "submit_failed", "price_fallback", "page_leave", "referral_share_click", "call_tap", "text_tap", "hold_price_saved", "reserve_submit_error", "first_screen", "alive", "web_vitals", "hero_zip_tap", "submit_attempt", "submit_retry", "booking_persisted"]);
const KEEPALIVE = new Set(["page_leave", "referral_share_click", "call_tap", "text_tap", "web_vitals", "alive"]);

export function track(event: string, detail: Record<string, unknown> = {}, ms: number | null = null, stepOverride?: string) {
  if (!ctx || isInternalDevice()) return; // owner devices write no funnel rows
  queue.push({ session_id: ctx.session, event, step: (stepOverride ?? ctx.step)?.slice(0, 40) || null, src: ctx.src, zip: ctx.zip, lang: ctx.lang, detail, ms: ms == null ? null : Math.round(ms), user_agent: navigator.userAgent.slice(0, 300) });
  // A share tap opens Messages or WhatsApp and a call tap opens the dialer; both can leave the page, so they are sent at once.
  if (SEND_NOW.has(event)) flush(KEEPALIVE.has(event));
  else if (!timer) timer = window.setTimeout(() => flush(), performance.now() < 15000 ? 1000 : 3000);
}

/** Called on every render-relevant change; logs step_leave with time on the previous step. */
export function setTrackerContext(next: Ctx) {
  const prevStep = ctx?.step;
  ctx = { ...next, src: next.src?.slice(0, 60) || null, zip: next.zip && /^\d{5}$/.test(next.zip) ? next.zip : null };
  if (prevStep && prevStep !== next.step) {
    track("step_leave", { from: prevStep, to: next.step }, Date.now() - stepAt, prevStep);
    stepTime(prevStep);
  }
}

/** Seconds spent on a step since it was entered (or since the last report), so rows for one step add up. */
function stepTime(step: string | undefined) {
  const ms = Date.now() - stepAt;
  stepAt = Date.now();
  if (step && ms >= 1000) track("step_time", { seconds: Math.round(ms / 1000) }, ms, step);
  // Hesitation on the two steps where visitors stall, in milliseconds; rows for one visit add up.
  if ((step === "services" || step === "sizes") && ms >= 1000) track(`${step}_dwell_ms`, {}, ms, step);
}

/** Core Web Vitals from the browser, no library: FCP, LCP, CLS and a worst-interaction INP estimate. */
const vitals = { fcp: null as number | null, lcp: null as number | null, cls: 0, inp: null as number | null };
let vitalsSent = false;
function observeVitals() {
  if (typeof PerformanceObserver === "undefined") return;
  const on = (type: string, fn: (e: PerformanceEntry) => void, extra: Record<string, unknown> = {}) => {
    try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...extra } as PerformanceObserverInit); } catch { /* unsupported */ }
  };
  on("paint", (e) => { if (e.name === "first-contentful-paint") vitals.fcp = Math.round(e.startTime); });
  on("largest-contentful-paint", (e) => { vitals.lcp = Math.round(e.startTime); });
  on("layout-shift", (e) => { const x = e as PerformanceEntry & { value: number; hadRecentInput: boolean }; if (!x.hadRecentInput) vitals.cls = Math.round((vitals.cls + x.value) * 1000) / 1000; });
  on("event", (e) => { vitals.inp = Math.max(vitals.inp ?? 0, Math.round(e.duration)); }, { durationThreshold: 40 });
}
function sendVitals() {
  if (vitalsSent) return; vitalsSent = true;
  track("web_vitals", { fcp: vitals.fcp, lcp: vitals.lcp, cls: vitals.cls, inp: vitals.inp }, performance.now());
}

const labelOf = (el: Element) => (el.getAttribute("data-track") || el.getAttribute("aria-label") || (el as HTMLElement).innerText || "").replace(/\s+/g, " ").trim().slice(0, 60);
const fieldOf = (el: Element) => (el.id || el.getAttribute("name") || "").slice(0, 40);

/** Installs delegated listeners on the page root. Returns cleanup. */
export function installFoundingTracker(root: HTMLElement, validity: () => Record<string, boolean>) {
  if (installed) return () => {};
  installed = true; pageAt = Date.now(); stepAt = Date.now();
  // Clock origin is navigation start (performance.now), not page mount, so time spent before the page
  // appeared (download, app start, site checks) is counted. shell_ms: when index.html painted the first screen.
  const w = window as unknown as { __tidyShellAt?: number };
  observeVitals();
  requestAnimationFrame(() => track("first_screen", { shell_ms: w.__tidyShellAt != null ? Math.round(w.__tidyShellAt) : null, mount_ms: Math.round(performance.now()), in_app: /FBAN|FBAV|FB_IAB|Instagram/i.test(navigator.userAgent), kind: `arm_${(window as unknown as { __tidyFV?: string }).__tidyFV ?? "a"}` }, performance.now()));
  // Heartbeats: time on page survives even when the in-app browser closes without a page-hide event.
  const beats = [3000, 8000, 15000, 30000].map((t) => window.setTimeout(() => { if (document.visibilityState === "visible") track("alive", { nav_ms: Math.round(performance.now()) }, Date.now() - pageAt); if (t === 30000) sendVitals(); }, t));
  const onClick = (e: Event) => {
    const el = (e.target as Element | null)?.closest("button, a, [role=button], [role=radio], [role=checkbox], label, summary");
    if (!el || !root.contains(el) || el.closest("form input, textarea")) return;
    const label = labelOf(el);
    const editor = el.closest('.founding-size-editor');
    const detail: Record<string, unknown> = { label };
    if (editor) {
      for (const key of ['service', 'size', 'frequency']) {
        detail[key] = el.getAttribute(`data-${key}`) ?? editor.getAttribute(`data-${key}`) ?? '';
      }
      if (el.getAttribute('data-track')?.startsWith('Bathrooms ')) detail.bathrooms = el.getAttribute('data-track')?.slice(10);
    }
    if (label) track("click", detail);
    // The same control tapped 3 times within 5 seconds: the visitor did not see it respond.
    const taps = label ? repeated(`${ctx?.step}|${label}`, Date.now()) : null;
    if (taps) track("repeated_tap", { label, count: taps });
  };
  const onFocus = (e: Event) => {
    const el = e.target as Element;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
    const f = fieldOf(el); if (!f || f === "website") return;
    focusAt.set(f, Date.now()); track("field_focus", { field: f });
  };
  const onBlur = (e: Event) => {
    const el = e.target as Element;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
    const f = fieldOf(el); if (!f || f === "website") return;
    const v = validity();
    const valid = f in v ? v[f] : (el as HTMLInputElement).checkValidity?.() ?? true;
    const ms = focusAt.has(f) ? Date.now() - (focusAt.get(f) as number) : null;
    track("field_blur", { field: f, valid }, ms);
    // The reserve form gets its own row per field so the admin funnel can show where people stop.
    if (ctx?.step === "reserve") track("reserve_field_blur", { field: f, valid }, ms);
  };
  const onError = (ev: ErrorEvent | PromiseRejectionEvent) => {
    const msg = "reason" in ev ? String((ev.reason as Error)?.message ?? ev.reason) : ev.message;
    if (!msg || /ResizeObserver loop|Script error\.?$/i.test(msg) || errorsSent >= 3) return;
    errorsSent++; track("js_error", { message: msg.slice(0, 160) });
  };
  const onHide = () => {
    if (document.visibilityState !== "hidden") { stepAt = Date.now(); return; }
    const v = validity();
    const missing = Object.entries(v).filter(([, ok]) => !ok).map(([k]) => k).join(",");
    // Left the page from the Size step: the step where most visitors stop.
    if (ctx?.step === "sizes") track("sizes_exit", {}, Date.now() - stepAt, "sizes");
    // Left from the ZIP step without ever choosing a ZIP.
    if (ctx?.step === "zip" && !ctx.zip) track("zip_exit", {}, Date.now() - stepAt, "zip");
    stepTime(ctx?.step);
    sendVitals();
    track("page_leave", { ...(ctx?.step === "reserve" ? { missing } : {}), nav_ms: Math.round(performance.now()) }, Date.now() - pageAt);
  };
  root.addEventListener("click", onClick, true);
  root.addEventListener("focusin", onFocus);
  root.addEventListener("focusout", onBlur);
  addEventListener("error", onError);
  addEventListener("unhandledrejection", onError);
  document.addEventListener("visibilitychange", onHide);
  addEventListener("pagehide", onHide);
  return () => {
    installed = false;
    beats.forEach((b) => clearTimeout(b));
    root.removeEventListener("click", onClick, true); root.removeEventListener("focusin", onFocus); root.removeEventListener("focusout", onBlur);
    removeEventListener("error", onError); removeEventListener("unhandledrejection", onError);
    document.removeEventListener("visibilitychange", onHide); removeEventListener("pagehide", onHide);
    flush(true);
  };
}

/** Price lookup with two retries; records outcome, source, reason and latency. */
export async function fetchFoundingPrices(invoke: () => Promise<{ data: { prices?: Record<string, number>; source?: string } | null; error: unknown }>) {
  const t0 = performance.now();
  let reason = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { data, error } = await invoke();
      if (!error && data?.prices && Object.keys(data.prices).length) {
        track("price_fetch", { outcome: attempt === 1 ? "ok" : "retry_ok", source: data.source ?? "", attempt, reason }, performance.now() - t0);
        return data.prices;
      }
      reason = error ? String((error as Error)?.message ?? error).slice(0, 120) : "empty price list";
    } catch (e) { reason = String((e as Error)?.message ?? e).slice(0, 120); }
    if (attempt < 3) await new Promise((r) => setTimeout(r, attempt === 1 ? 600 : 1500));
  }
  track("price_fetch", { outcome: "fallback", reason, attempt: 3 }, performance.now() - t0);
  track("price_fallback", { reason }, performance.now() - t0);
  return {};
}
