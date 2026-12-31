import "@/styles/area-utilities.css";
import "@/styles/admin-sales-assist.css";
/**
 * Admin Sales Assist — /admin/sales-assist (owner, 29 Dec 2026; V2 layout = owner-approved design "Tidy Sales Assist V2").
 * Bilingual live-call copilot. Pick a customer -> "Call customer" (rings the owner's phone, then connects the customer
 * from the Tidy number via call-back) -> after the customer agrees, live transcription (Twilio, nothing recorded) turns
 * each customer question into a card: Spanish question, English meaning, a Spanish answer to read aloud, the next question.
 * Practice mode = typed questions only. The AI never speaks to the customer.
 * Admin-only (RLS + role check) and behind app_settings.sales_assist.enabled.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Home, MessageSquare, CalendarDays, UserRound, TrendingUp, CreditCard, CircleDot, Search, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import tidyLogo from "@/assets/tidy-official-logo.webp";
import { ADMIN_GROUPS, ADMIN_LAUNCHERS } from "@/lib/admin-navigation";
import { CLEANING_MONTHLY, BILLED_MONTHLY, SHINE_MONTHLY, CLEANING_BANDS, sizeFromHomeSqFt, type CanonCadence, type CleaningSize, type CanonSize } from "@/lib/pricing-canon";

type Lead = { id: string; first_name: string | null; last_name: string | null; phone: string | null; zip: string | null; lang: string | null; source: string | null; sms_consent: boolean | null; created_at: string; details: Record<string, unknown> | null };
type Answer = { question_es: string; question_en: string; answer_es: string; answer_en: string; next_es: string; next_en: string; facts: string[]; ready_to_enroll: boolean; confidence: number; needs_owner: boolean; note: string; timing_ms: { total: number; knowledge: number; model: number } };
type Card = Answer & { id: number; asked: string; source: "live" | "typed"; at: number; client_ms: number };
type Turn = { who: "customer" | "owner"; text: string };
type Svc = "cleaning" | "lawn" | "car";

const CONSENT_ES = "Para darte la información exacta, ¿te parece bien si uso un asistente que transcribe esta llamada en vivo? No se graba.";
const CONSENT_EN = "So I can give you exact information, is it OK if I use an assistant that transcribes this call live? Nothing is recorded.";
const ZIPS: Record<string, string> = { "33156": "Pinecrest", "33183": "Kendall", "33186": "Kendall West" };
const SVC_NAME: Record<Svc, string> = { cleaning: "Home cleaning", lawn: "Lawn care", car: "Car care" };
const SVC_SHORT: Record<Svc, string> = { cleaning: "Cleaning", lawn: "Lawn", car: "Car care" };
const CAD_NAME: Record<CanonCadence, string> = { monthly: "Monthly", biweekly: "Every 2 weeks", weekly: "Weekly" };
const CLOSED = new Set(["booked", "waitlist", "closed_no_response", "declined", "unqualified", "opted_out"]);
const STATUS_LABEL: Record<string, string> = { new: "New inquiry", qualifying: "Qualifying", quoted: "Quote sent", awaiting_confirm: "Ready to confirm", confirmed: "Confirmed", booked: "Booked", waitlist: "Waitlisted", closed_no_response: "Closed", declined: "Declined", unqualified: "Not qualified", opted_out: "Opted out" };
const SIDE = [
  { to: "/admin/command", label: "Today", Icon: Home },
  { to: "/admin/sales-assist", label: "Sales & care", Icon: MessageSquare },
  { to: "/admin/members", label: "Members & visits", Icon: CalendarDays },
  { to: "/admin/workforce", label: "Workforce", Icon: UserRound },
  { to: "/admin/demand", label: "Growth", Icon: TrendingUp },
  { to: "/admin/costs", label: "Finance", Icon: CreditCard },
  { to: "/admin/health", label: "System", Icon: CircleDot },
];
const TOOL_NAME: Record<string, string> = { "Open Jobber": "Jobber", "Open Connecteam": "Connecteam", "Open Stripe": "Stripe", "Open QuickBooks": "QuickBooks" };
const TOOL_ORDER = ["Open Jobber", "Open Connecteam", "Open Stripe", "Open QuickBooks"];

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("sales-assist", { body });
  if (error) {
    let msg = error.message;
    try { msg = JSON.parse(await (error as { context?: Response }).context!.text()).error ?? msg; } catch { /* keep */ }
    throw new Error(typeof msg === "string" ? msg : "Request failed");
  }
  return data as T;
}

const spokenEs = (t: string) => /[¿¡ñáéíóú]|\b(hola|que|cuanto|precio|tengo|casa|limpieza|grama)\b/i.test(t);
const fullName = (l: Lead) => [l.first_name, l.last_name].filter(Boolean).join(" ") || "Customer";
const initials = (l: Lead) => (fullName(l).split(/\s+/).map((w) => w[0]).join("").slice(0, 2) || "C").toUpperCase();
const pipeline = (l: Lead) => ((l.details ?? {}) as { pipeline?: Record<string, unknown> }).pipeline ?? {};
const blob = (l: Lead) => JSON.stringify(l.details ?? {}).toLowerCase();

function serviceOf(l: Lead): Svc {
  const b = blob(l);
  if (/limpieza|clean|limp/.test(b)) return "cleaning";
  if (/grama|lawn|c[eé]sped|yard/.test(b)) return "lawn";
  if (/carro|car care|detail|wash|auto/.test(b)) return "car";
  return "cleaning";
}
function cadenceOf(l: Lead): CanonCadence {
  // Only a frequency the customer actually chose; a quote that lists all three options means "not chosen" → monthly.
  const d = (l.details ?? {}) as { plan?: unknown };
  const q = (pipeline(l) as { quote?: unknown }).quote;
  const pick = (t: string): CanonCadence | null => {
    const hits = [/(?<!bi-?)weekly|semanal/.test(t) ? "weekly" : null, /biweekly|bi-weekly|every 2 weeks|cada 2 semanas|cada dos semanas/.test(t) ? "biweekly" : null, /once a month|monthly|una vez al mes|mensual/.test(t) ? "monthly" : null].filter(Boolean) as CanonCadence[];
    return hits.length === 1 ? hits[0] : null;
  };
  if (q && typeof q === "object") {
    const f = String((q as { frequency?: unknown; cadence?: unknown }).frequency ?? (q as { cadence?: unknown }).cadence ?? "").toLowerCase();
    const c = f && !/not chosen/.test(f) ? pick(f) : null;
    if (c) return c;
  }
  for (const t of [typeof q === "string" ? q : "", typeof d.plan === "string" ? d.plan : ""]) { const c = t ? pick(t.toLowerCase()) : null; if (c) return c; }
  return "monthly";
}
function sqftOf(l: Lead): number | null {
  const m = blob(l).match(/(\d{1,2},?\d{3})\s*(sq|pies|square)/);
  return m ? Number(m[1].replace(",", "")) : null;
}
function cleaningSize(l: Lead): { size: CleaningSize | null; confirmed: boolean } {
  const b = blob(l);
  const cs = b.match(/cs=([1-5])/) ?? b.match(/size\s*([1-3])\b/);
  if (/estate plus/.test(b)) return { size: 5, confirmed: true };
  if (/estate/.test(b)) return { size: 4, confirmed: true };
  if (cs) return { size: Number(cs[1]) as CleaningSize, confirmed: true };
  const sq = sqftOf(l);
  // Same size rule as checkout: extra bathrooms move the home up one size.
  const baths = Number(b.match(/(\d(?:\.5)?)\s*(?:bath|ba\b|baño)/)?.[1] ?? 0);
  if (sq) { const s = sizeFromHomeSqFt(sq, baths); return { size: s === "quote" ? null : s, confirmed: false }; }
  return { size: null, confirmed: false };
}
function quoteOf(l: Lead) {
  const svc = serviceOf(l); const cad = cadenceOf(l);
  if (svc === "cleaning") {
    const { size, confirmed } = cleaningSize(l);
    const s = (size ?? 1) as CleaningSize;
    const band = CLEANING_BANDS.find((x) => x.size === s)!;
    return { svc, cad: size ? cad : ("monthly" as CanonCadence), monthly: CLEANING_MONTHLY[s][size ? cad : "monthly"], plan: size ? `${band.name}${confirmed ? "" : " (estimate)"}` : "Starting price · size not confirmed", sizeKnown: !!size };
  }
  if (svc === "lawn") {
    const m = blob(l).match(/ls=([1-3])/); const named = /large/.test(blob(l)) ? 3 : /standard/.test(blob(l)) ? 2 : /small/.test(blob(l)) ? 1 : null;
    const s = (m ? Number(m[1]) : named) as CanonSize | null;
    return { svc, cad: s ? cad : ("monthly" as CanonCadence), monthly: BILLED_MONTHLY.lawn[(s ?? 1) as CanonSize][s ? cad : "monthly"], plan: s ? ["", "Small", "Standard", "Large"][s] : "Starting price · yard size not confirmed", sizeKnown: !!s };
  }
  const v = /truck|3-row|van/.test(blob(l)) ? 3 : /suv|crossover/.test(blob(l)) ? 2 : 1;
  return { svc, cad: "monthly" as CanonCadence, monthly: SHINE_MONTHLY[v as CanonSize], plan: ["", "Sedan / coupe", "SUV / crossover", "Truck / 3-row / van"][v], sizeKnown: true };
}
function statusLine(l: Lead): { text: string; amber: boolean } {
  const p = pipeline(l) as { status?: string; owner_intervention?: unknown; next_action?: string };
  if (String(p.owner_intervention) === "true" || /^owner/i.test(String(p.next_action ?? ""))) return { text: "Follow-up requested", amber: true };
  const s = String(p.status ?? "new");
  return { text: STATUS_LABEL[s] ?? s.replace(/_/g, " "), amber: s === "awaiting_confirm" };
}

export default function AdminSalesAssist() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const linkedLead = params.get("lead"); // one-tap link from an owner alert
  const [flags, setFlags] = useState<{ enabled: boolean; live_transcription: boolean } | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [lead, setLead] = useState<Lead | null>(null);
  const [mode, setMode] = useState<"practice" | "live">("practice");
  const [tab, setTab] = useState<"action" | "all">("action");
  const [filter, setFilter] = useState("");
  const [find, setFind] = useState("");
  const [foundingOpen, setFoundingOpen] = useState<boolean | null>(null);
  const [callSid, setCallSid] = useState<string | null>(null);
  const [callState, setCallState] = useState<"idle" | "starting" | "ringing" | "error">("idle");
  const [consent, setConsent] = useState(false);
  const [live, setLive] = useState(false);
  const [cards, setCards] = useState<Card[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState("");
  const [summary, setSummary] = useState<{ summary: string; next_step: string; interest: string } | null>(null);
  const lastId = useRef(0);
  const turnsRef = useRef<Turn[]>([]);
  turnsRef.current = turns;

  useEffect(() => { document.body.classList.add("admin-sa"); return () => document.body.classList.remove("admin-sa"); }, []);

  useEffect(() => {
    if (!hasRole) return;
    void invoke<{ enabled: boolean; live_transcription: boolean }>({ action: "status" }).then(setFlags).catch((e) => setErr(e.message));
    void supabase.from("leads").select("id, first_name, last_name, phone, zip, lang, source, sms_consent, created_at, details").order("created_at", { ascending: false }).limit(80)
      .then(({ data }) => {
        const rows = ((data ?? []) as Lead[]).filter((l) => !(l.details as { is_test?: boolean } | null)?.is_test && /^\+?\d{10,}$/.test((l.phone ?? "").replace(/[^\d+]/g, "")));
        setLeads(rows);
        setLead((cur) => cur ?? rows.find((l) => !CLOSED.has(String(pipeline(l).status ?? "new"))) ?? rows[0] ?? null);
      });
  }, [hasRole]);

  useEffect(() => {
    if (!hasRole || !linkedLead || !/^[0-9a-f-]{36}$/i.test(linkedLead)) return;
    void supabase.from("leads").select("id, first_name, last_name, phone, zip, lang, source, sms_consent, created_at, details").eq("id", linkedLead).maybeSingle()
      .then(({ data }) => { if (data) setLead(data as Lead); else setErr("That customer was not found."); });
  }, [hasRole, linkedLead]);

  useEffect(() => {
    if (!lead?.zip || !ZIPS[lead.zip]) { setFoundingOpen(false); return; }
    let alive = true;
    void (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown }>)("founding_offer_open", { _zip: lead.zip })
      .then(({ data }) => { if (alive) setFoundingOpen(data === true); }, () => { if (alive) setFoundingOpen(null); });
    return () => { alive = false; };
  }, [lead?.zip]);

  const ask = useCallback(async (text: string, source: "live" | "typed") => {
    const t = text.trim(); if (!t) return;
    const history = turnsRef.current.slice(-10);
    setTurns((p) => [...p, { who: "customer", text: t }]);
    setBusy((n) => n + 1); setErr("");
    const t0 = performance.now();
    try {
      const { answer } = await invoke<{ answer: Answer }>({ action: "ask", question: t, lead_id: lead?.id, history });
      const safe: Answer = { question_es: t, question_en: "", answer_es: "", answer_en: "", next_es: "", next_en: "", ready_to_enroll: false, confidence: 0, needs_owner: true, note: "", ...answer, facts: Array.isArray(answer?.facts) ? answer.facts : [], timing_ms: answer?.timing_ms ?? { total: 0, knowledge: 0, model: 0 } };
      setCards((p) => [{ ...safe, id: Date.now(), asked: t, source, at: Date.now(), client_ms: Math.round(performance.now() - t0) }, ...p]);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy((n) => n - 1); }
  }, [lead?.id]);

  // Poll live transcript lines while transcription is on.
  useEffect(() => {
    if (!live || !callSid) return;
    const iv = window.setInterval(async () => {
      try {
        const { events } = await invoke<{ events: { id: number; track: string; text: string }[] }>({ action: "events", call_sid: callSid, after_id: lastId.current });
        for (const ev of events) {
          lastId.current = Math.max(lastId.current, ev.id);
          if (ev.track === "customer") void ask(ev.text, "live");
          else setTurns((p) => [...p, { who: "owner", text: ev.text }]);
        }
      } catch { /* keep polling */ }
    }, 1200);
    return () => window.clearInterval(iv);
  }, [live, callSid, ask]);

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return leads.filter((l) => (tab === "all" || !CLOSED.has(String(pipeline(l).status ?? "new"))) && (!f || `${fullName(l)} ${l.zip ?? ""} ${l.phone ?? ""}`.toLowerCase().includes(f)));
  }, [leads, tab, filter]);

  if (isLoading) return <main className="sa"><div className="sa-main"><Loader2 className="animate-spin" /></div></main>;
  if (!hasRole) return <Navigate to="/login" replace />;

  const pick = (l: Lead) => { setLead(l); setCards([]); setTurns([]); setSummary(null); setCallSid(null); setCallState("idle"); setLive(false); setConsent(false); };
  const call = async () => {
    if (!lead?.phone) return;
    setMode("live");
    setCallState("starting"); setErr(""); setCards([]); setTurns([]); setSummary(null); setConsent(false); setLive(false); lastId.current = 0;
    const { data, error } = await supabase.functions.invoke("call-back", { body: { phone: lead.phone, name: lead.first_name ?? undefined, target_kind: "lead", target_id: lead.id } });
    if (error || !data?.ok) { setCallState("error"); setErr("The call could not be started."); return; }
    setCallSid(data.call_sid ?? null); setCallState("ringing");
  };
  const startLive = async () => {
    if (!callSid || !consent) return;
    try { await invoke({ action: "start", call_sid: callSid, consent: true }); setLive(true); } catch (e) { setErr((e as Error).message); }
  };
  const stopLive = async () => { if (callSid) await invoke({ action: "stop", call_sid: callSid }).catch(() => {}); setLive(false); };
  const finish = async () => {
    await stopLive();
    if (!turns.length) return;
    try { setSummary(await invoke({ action: "summary", lead_id: lead?.id, call_sid: callSid ?? undefined, turns })); } catch (e) { setErr((e as Error).message); }
  };
  const onFind = (e: React.FormEvent) => {
    e.preventDefault();
    const f = find.trim().toLowerCase(); if (!f) return;
    const hit = ADMIN_GROUPS.flatMap((g) => g.items).find((i) => i.label.toLowerCase().includes(f));
    if (hit) navigate(hit.to);
  };

  const quote = lead ? quoteOf(lead) : null;
  const credit = foundingOpen ? 50 : 0;
  const first = quote ? Math.max(0, quote.monthly - credit) : 0;
  const lang = lead?.lang === "es" ? "Spanish" : lead?.lang === "en" ? "English" : "Not recorded";
  const sq = lead ? sqftOf(lead) : null;
  const card = cards[0];
  const enrollHref = lead ? `/admin/quote?first=${encodeURIComponent(lead.first_name ?? "")}&phone=${encodeURIComponent(lead.phone ?? "")}&zip=${encodeURIComponent(lead.zip ?? "")}` : "/admin/quote";
  const sourceName = (s: string | null) => (s ?? "").startsWith("meta") ? "Meta" : (s ?? "").startsWith("lsa") ? "Google" : (s ?? "").startsWith("map") ? "Phone" : (s ?? "").includes("sms") ? "Text" : (s ?? "").includes("instagram") ? "Instagram" : (s ?? "").includes("facebook") ? "Facebook" : "Website";

  return (
    <div className="sa">
      <Helmet><title>Sales Assist · Tidy Command</title><meta name="robots" content="noindex,nofollow" /></Helmet>
      <aside className="sa-side" aria-label="Admin navigation">
        <div className="sa-brand"><img src={tidyLogo} alt="TIDY®" width={212} height={177} /><div><b>COMMAND</b><small>ADMIN CENTER</small></div></div>
        <nav className="sa-nav">{SIDE.map(({ to, label, Icon }) => <Link key={to} to={to} className={to === "/admin/sales-assist" ? "on" : ""} aria-current={to === "/admin/sales-assist" ? "page" : undefined}><Icon />{label}</Link>)}</nav>
        <div className="sa-tools"><p>Connected tools</p><div>{TOOL_ORDER.map((k) => { const t = ADMIN_LAUNCHERS.find((x) => x.label === k); return t ? <a key={k} href={t.url} target="_blank" rel="noopener noreferrer">{TOOL_NAME[k]} ↗</a> : null; })}</div></div>
        <div className="sa-side-foot">Tidy Home Concierge<br />Admin · Sales Assist</div>
      </aside>

      <main className="sa-main">
        <div className="sa-top">
          <div className="min-w-0">
            <div className="sa-crumb"><Link to="/admin/leads">Sales &amp; care</Link> &nbsp;/&nbsp; Sales Assist</div>
            <h1 className="sa-h sa-title">Sales Assist.</h1>
            <p className="sa-sub">Bilingual call support. You speak. Tidy assists.</p>
          </div>
          <div className="sa-topr">
            <div className="sa-topr-row">
              <form className="sa-find" onSubmit={onFind} role="search"><Search className="h-4 w-4 text-[#52637A]" /><input aria-label="Find a workflow" placeholder="Find a workflow" value={find} onChange={(e) => setFind(e.target.value)} /><kbd>/</kbd></form>
              <span className="sa-avatar" aria-label="Signed in">JL</span>
            </div>
            <div className="sa-mode" role="tablist" aria-label="Mode">
              <button type="button" role="tab" aria-selected={mode === "practice"} className={mode === "practice" ? "on" : ""} onClick={() => setMode("practice")}>Practice</button>
              <button type="button" role="tab" aria-selected={mode === "live"} className={mode === "live" ? "on" : ""} onClick={() => setMode("live")}>Live call</button>
            </div>
          </div>
        </div>

        {lead && (
          <section className="sa-banner" aria-label="Selected customer">
            <span className="sa-banner-av">{initials(lead)}</span>
            <div className="min-w-0">
              <h2 className="sa-h">{fullName(lead)}</h2>
              <p>{lang} · {lead.zip ? `${ZIPS[lead.zip] ?? "Outside service area"} ${lead.zip}` : "ZIP unknown"} · {quote ? SVC_NAME[quote.svc] : ""} · {sourceName(lead.source)}</p>
            </div>
            <div className="sa-banner-r">
              <span className="sa-pill">{statusLine(lead).text}</span>
              <Link to="/admin/leads" className="sa-btn white">View customer ↗</Link>
              <button type="button" className="sa-btn yellow" disabled={callState === "starting" || !flags?.enabled || !lead.phone} onClick={() => void call()}>{callState === "ringing" ? "Ringing your phone…" : callState === "starting" ? "Calling…" : "Call customer →"}</button>
            </div>
          </section>
        )}
        {flags && !flags.enabled && <p className="sa-err">Sales Assist is turned off.</p>}
        {err && <p role="alert" className="sa-err">{err}</p>}

        <div className="sa-grid">
          <section className="sa-card" aria-label="Customers">
            <h3 className="sa-h">Customers</h3>
            <label className="sa-search"><Search className="h-4 w-4 text-[#52637A]" /><input aria-label="Search customers" placeholder="Search customers" value={filter} onChange={(e) => setFilter(e.target.value)} /></label>
            <div className="sa-tabs">
              <button type="button" className={tab === "action" ? "on" : ""} onClick={() => setTab("action")}>Needs action</button>
              <button type="button" className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>All</button>
            </div>
            <ul className="sa-list">
              {shown.map((l) => { const s = statusLine(l); return (
                <li key={l.id}><button type="button" className={lead?.id === l.id ? "on" : ""} onClick={() => pick(l)}>
                  <b>{fullName(l)}</b><span>{SVC_SHORT[serviceOf(l)]} · {l.lang === "es" ? "Spanish" : "English"}</span><em className={s.amber ? "amber" : ""}>{s.text}</em>
                </button></li>
              ); })}
              {shown.length === 0 && <li className="sa-empty">No customers here.</li>}
            </ul>
            <p className="sa-note">Closed, waitlisted and opted-out customers are excluded from the action queue.</p>
          </section>

          <section className="sa-card" aria-label="Conversation">
            <div className="sa-conv-head"><h3 className="sa-h">Conversation</h3><span className={`sa-chip ${live ? "live" : ""}`}>{live ? "Live · ES → EN" : mode === "live" ? "Live call · ES → EN" : "Practice · ES → EN"}</span></div>

            <div className="sa-consent" role="note" aria-label="Permission to say before live assist">
              <div className="sa-eyebrow">Say first · permission</div>
              <p className="es">“{CONSENT_ES}”</p>
              <p className="en">“{CONSENT_EN}”</p>
            </div>

            {mode === "live" && (
              <div className="sa-live">
                {callState === "idle" && <p>Press <b>Call customer</b>. Your phone rings first; the customer sees the Tidy number.</p>}
                {callState === "error" && <p>The call could not be started. Type their questions below.</p>}
                {(callState === "ringing" || callState === "starting") && <>
                  <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Customer said yes to live transcription</label>
                  <div className="row">
                    {!live ? <button type="button" className="sa-btn navy" disabled={!consent || !flags?.live_transcription || !callSid} onClick={() => void startLive()}>Start live assist</button>
                      : <button type="button" className="sa-btn ice" onClick={() => void stopLive()}>Pause live assist</button>}
                    <button type="button" className="sa-btn ice" onClick={() => void finish()}>End call + summary</button>
                  </div>
                  {live && <p className="sa-hint">Listening… each customer question appears here. Nothing is recorded.</p>}
                </>}
              </div>
            )}

            {busy > 0 && <p className="sa-hint flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Preparing the answer…</p>}
            {card ? <>
              <div className="sa-said">
                <div className="sa-eyebrow">Customer said · {spokenEs(card.asked) ? "Spanish" : "English"}</div>
                <h4>{card.question_es}</h4>
                {card.question_en && <p>{card.question_en}</p>}
              </div>
              <div className={`sa-read ${card.needs_owner ? "warn" : ""}`}>
                <div className="sa-eyebrow">Read aloud · {spokenEs(card.answer_es) ? "Spanish" : "English"}</div>
                <p>{card.answer_es}</p>
                <small>{card.source === "live" ? "Heard" : "Typed"} · {Math.round(card.client_ms / 100) / 10}s · prices checked against the Tidy pricing engine</small>
              </div>
              <div className="sa-mean"><div className="sa-eyebrow">English meaning</div><p>{card.answer_en}</p></div>
              {card.note && <div className="sa-flag">{card.needs_owner ? "Check before answering: " : ""}{card.note}</div>}
              {card.next_es && <div className="sa-next"><div className="sa-eyebrow">Next question</div><p>{card.next_es}</p></div>}
              {card.ready_to_enroll && <div className="sa-stack"><Link to={enrollHref} className="sa-btn navy">Ready to enroll · Prepare enrollment →</Link></div>}
            </> : <div className="sa-empty">{mode === "practice" ? "Type a customer question below to practice. Spanish or English both work." : "Customer questions appear here once live assist is on, or type them below."}</div>}

            <form className="sa-ask" onSubmit={(e) => { e.preventDefault(); const t = q; setQ(""); void ask(t, "typed"); }}>
              <input aria-label="Type a question or customer response" placeholder="Type a question or customer response..." value={q} onChange={(e) => setQ(e.target.value)} />
              <button type="submit" className="sa-btn navy" disabled={!q.trim()}>Ask Tidy →</button>
            </form>
            <p className="sa-hint">Manual questions are available when live listening is off.</p>

            {summary && <div className="sa-summary"><b>Call summary</b> ({summary.interest} interest)<p className="mt-1">{summary.summary}</p><p className="mt-1"><b>Next:</b> {summary.next_step}</p></div>}
            {cards.length > 1 && (
              <details className="sa-earlier"><summary>Earlier in this call ({cards.length - 1})</summary>
                <ul>{cards.slice(1).map((c) => <li key={c.id}><b>{c.question_es}</b> — {c.answer_es}</li>)}</ul>
              </details>
            )}
          </section>

          <div className="grid gap-[14px] min-w-0">
            <section className="sa-card" aria-label="Current quote">
              <h3 className="sa-h">Current quote</h3>
              {quote ? <>
                <div className="sa-svc">{SVC_NAME[quote.svc]}</div>
                <div className="sa-plan">{CAD_NAME[quote.cad]} · {quote.plan}</div>
                <div className="sa-price"><b>${quote.monthly}</b><span>/ month</span></div>
                {credit > 0 && <div className="sa-first"><div>First month with ${credit} credit</div><b>${first}</b></div>}
                <div className="sa-row"><span>Due today</span><b>$0</b></div>
                <div className="sa-row"><span>Frequency</span><b>{CAD_NAME[quote.cad]}</b></div>
                <div className="sa-warn">{quote.sizeKnown ? "Confirm availability before promising a visit date." : "Confirm the size before quoting the final price. Confirm availability before promising a visit date."}</div>
                <div className="sa-stack">
                  <Link to={enrollHref} className="sa-btn ice">Review quote ↗</Link>
                  <Link to={enrollHref} className="sa-btn navy">Prepare enrollment →</Link>
                </div>
              </> : <p className="sa-hint">Pick a customer.</p>}
            </section>
            <section className="sa-card" aria-label="Customer details">
              <h3 className="sa-h">Customer details</h3>
              {lead ? <dl className="sa-det">
                <dt>Home size</dt><dd>{sq ? `${sq.toLocaleString()} sq ft` : quote?.svc === "cleaning" && quote.sizeKnown ? quote.plan : "Not confirmed"}</dd>
                <dt>Language</dt><dd>{lang}</dd>
                <dt>Contact permissions</dt><dd>{lead.sms_consent ? "Texts allowed" : "Verify before outreach"}</dd>
              </dl> : <p className="sa-hint">Pick a customer.</p>}
            </section>
          </div>
        </div>

        <footer className="sa-foot"><b>Tidy Home Concierge</b><span>Nothing is recorded · Tidy suggests, you speak · prices from the Tidy pricing canon</span></footer>
      </main>
    </div>
  );
}
