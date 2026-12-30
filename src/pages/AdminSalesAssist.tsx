import "@/styles/area-utilities.css";
/**
 * Admin Sales Assist — /admin/sales-assist (owner, 29 Dec 2026)
 * Bilingual live-call copilot. Pick a lead -> "Call with Sales Assist" (rings the owner's phone,
 * then connects the customer from the Tidy number via call-back) -> after the customer agrees,
 * live transcription (Twilio, nothing recorded) turns each customer question into a card:
 * Spanish question, English meaning, a short Spanish answer to read aloud, follow-ups.
 * The manual question box always works. The AI never speaks to the customer.
 * Admin-only (RLS + role check) and behind app_settings.sales_assist.enabled.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Headphones, Loader2, PhoneCall, Mic, MicOff, Send, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Lead = { id: string; first_name: string | null; last_name: string | null; phone: string | null; zip: string | null; lang: string | null; source: string | null; created_at: string; details: Record<string, unknown> | null };
type Answer = { question_es: string; question_en: string; answer_es: string; answer_en: string; next_es: string; next_en: string; facts: string[]; ready_to_enroll: boolean; confidence: number; needs_owner: boolean; note: string; timing_ms: { total: number; knowledge: number; model: number } };
type Card = Answer & { id: number; asked: string; source: "live" | "typed"; at: number; client_ms: number };
type Turn = { who: "customer" | "owner"; text: string };

const CONSENT_ES = "Para darte la información exacta, ¿te parece bien si uso un asistente que transcribe esta llamada en vivo? No se graba.";

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("sales-assist", { body });
  if (error) {
    let msg = error.message;
    try { msg = JSON.parse(await (error as { context?: Response }).context!.text()).error ?? msg; } catch { /* keep */ }
    throw new Error(typeof msg === "string" ? msg : "Request failed");
  }
  return data as T;
}

export default function AdminSalesAssist() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const [flags, setFlags] = useState<{ enabled: boolean; live_transcription: boolean } | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [lead, setLead] = useState<Lead | null>(null);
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

  useEffect(() => {
    if (!hasRole) return;
    void invoke<{ enabled: boolean; live_transcription: boolean }>({ action: "status" }).then(setFlags).catch((e) => setErr(e.message));
    void supabase.from("leads").select("id, first_name, last_name, phone, zip, lang, source, created_at, details").order("created_at", { ascending: false }).limit(60)
      .then(({ data }) => setLeads(((data ?? []) as Lead[]).filter((l) => !(l.details as { is_test?: boolean } | null)?.is_test && /^\+?\d{10,}$/.test((l.phone ?? "").replace(/[^\d+]/g, "")))));
  }, [hasRole]);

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

  if (isLoading) return <main className="p-8"><Loader2 className="animate-spin" /></main>;
  if (!hasRole) return <Navigate to="/login" replace />;

  const call = async () => {
    if (!lead?.phone) return;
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

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 text-foreground">
      <h1 className="mb-1 flex items-center gap-3 text-2xl font-semibold"><Headphones />Sales Assist</h1>
      <p className="mb-4 text-sm text-muted-foreground">Bilingual call copilot. It suggests; you speak. Nothing is recorded.</p>
      {flags && !flags.enabled && <p className="mb-4 text-destructive">Sales Assist is turned off.</p>}
      {err && <p role="alert" className="mb-4 break-words text-destructive">{err}</p>}
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="min-w-0">
          <h2 className="mb-2 text-sm font-semibold">Leads</h2>
          <ul className="max-h-[70vh] space-y-1 overflow-y-auto">
            {leads.map((l) => (
              <li key={l.id}><button type="button" onClick={() => { setLead(l); setCards([]); setTurns([]); setSummary(null); setCallSid(null); setCallState("idle"); }} className={`w-full rounded border px-3 py-2 text-left text-sm ${lead?.id === l.id ? "border-primary bg-primary/10" : "border-border"}`}>
                <b>{[l.first_name, l.last_name].filter(Boolean).join(" ") || "Lead"}</b> · {l.zip ?? "—"} · {(l.lang ?? "").toUpperCase()}
                <div className="text-xs text-muted-foreground">{l.source} · {String(((l.details ?? {}) as { pipeline?: { status?: string } }).pipeline?.status ?? "")}</div>
              </button></li>
            ))}
          </ul>
        </aside>
        <section className="min-w-0">
          {!lead ? <p className="text-muted-foreground">Pick a lead (or just type a question below to practice).</p> : (
            <div className="mb-4 rounded border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-base">{[lead.first_name, lead.last_name].filter(Boolean).join(" ")}</b><span>{lead.phone}</span><span>ZIP {lead.zip ?? "—"}</span>
                <Button size="sm" className="min-h-[44px] gap-1.5" disabled={callState === "starting" || !flags?.enabled} onClick={() => void call()}><PhoneCall className="h-4 w-4" />{callState === "ringing" ? "Ringing your phone…" : "Call with Sales Assist"}</Button>
              </div>
              {callState === "ringing" && (
                <div className="mt-3 space-y-2">
                  <p className="rounded bg-muted p-2"><b>Ask first:</b> “{CONSENT_ES}”</p>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Customer said yes to live transcription</label>
                  <div className="flex flex-wrap gap-2">
                    {!live ? <Button size="sm" variant="outline" className="min-h-[44px] gap-1.5" disabled={!consent || !flags?.live_transcription} onClick={() => void startLive()}><Mic className="h-4 w-4" />Start live assist</Button>
                      : <Button size="sm" variant="outline" className="min-h-[44px] gap-1.5" onClick={() => void stopLive()}><MicOff className="h-4 w-4" />Pause live assist</Button>}
                    <Button size="sm" variant="outline" className="min-h-[44px] gap-1.5" onClick={() => void finish()}><FileText className="h-4 w-4" />End call + summary</Button>
                  </div>
                  {!flags?.live_transcription && <p className="text-xs text-muted-foreground">Live transcription is off. Type what the customer asks below.</p>}
                  {live && <p className="text-xs text-green-700">Listening… customer questions appear as cards.</p>}
                </div>
              )}
            </div>
          )}
          <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = q; setQ(""); void ask(t, "typed"); }}>
            <Input className="min-h-[48px] flex-1 text-base" placeholder="Type the customer's question (Spanish or English)…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Customer question" />
            <Button type="submit" className="min-h-[48px] gap-1.5" disabled={!q.trim()}><Send className="h-4 w-4" />Ask</Button>
          </form>
          {busy > 0 && <p className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Preparing answer…</p>}
          {summary && (
            <div className="mb-4 rounded border-l-4 border-primary bg-muted p-3 text-sm"><b>Call summary</b> ({summary.interest} interest)<p className="mt-1">{summary.summary}</p><p className="mt-1"><b>Next:</b> {summary.next_step}</p></div>
          )}
          <div className="space-y-3">
            {cards.map((c) => (
              <article key={c.id} className={`rounded border p-4 ${c.needs_owner ? "border-amber-500" : c.ready_to_enroll ? "border-green-600" : "border-border"}`}>
                <div className="text-xs text-muted-foreground">{c.source === "live" ? "Heard" : "Typed"} · {Math.round(c.client_ms / 100) / 10}s{c.needs_owner ? " · check before answering" : ""}{c.ready_to_enroll ? " · ready to enroll" : ""}</div>
                <p className="mt-1 text-sm"><b>Customer (ES):</b> {c.question_es}</p>
                <p className="text-sm text-muted-foreground"><b>EN:</b> {c.question_en}</p>
                <p className="mt-3 whitespace-pre-line text-xl font-semibold leading-relaxed">{c.answer_es}</p>
                <p className="mt-1 text-sm text-muted-foreground">{c.answer_en}</p>
                {c.next_es && <p className="mt-3 rounded bg-primary/10 p-2 text-base"><b>Next:</b> {c.next_es} <span className="text-sm text-muted-foreground">({c.next_en})</span></p>}
                {c.note && <p className="mt-2 text-xs text-amber-700">Note: {c.note}</p>}
                {c.ready_to_enroll && lead && (
                  <Button asChild size="sm" className="mt-2 min-h-[44px]"><Link to={`/admin/quote?first=${encodeURIComponent(lead.first_name ?? "")}&phone=${encodeURIComponent(lead.phone ?? "")}&zip=${encodeURIComponent(lead.zip ?? "")}`}>Enroll now (Quote)</Link></Button>
                )}
                {c.facts.length > 0 && (
                  <details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">Supporting info</summary><ul className="mt-1 list-disc pl-5">{c.facts.map((f, i) => <li key={i}>{f}</li>)}</ul></details>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
