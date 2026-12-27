/**
 * Workforce & Capacity center (top of /admin/capacity). Reads `workforce-center` (admin):
 * labor-minute capacity per service, 6-week forecast lanes (committed / pipeline / Road to 80 — never added together),
 * requisitions, readiness gates and channel finance. Owner actions are audited server-side. Shadow mode until
 * workforce_config.alerts_enabled; nothing here contacts Pros, candidates or customers.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import WorkforceCoverage from "@/components/admin/WorkforceCoverage";
import { AlertOctagon, AlertTriangle, CheckCircle2, Eye, HelpCircle, Hourglass, RefreshCw, UserSearch, XCircle } from "lucide-react";

// deno-style loose shapes: the function's JSON is the contract.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;

const STATUS: Record<string, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  GREEN: { label: "Green", cls: "border-emerald-300 bg-emerald-50 text-emerald-900", Icon: CheckCircle2 },
  WATCH: { label: "Watch", cls: "border-amber-300 bg-amber-50 text-amber-900", Icon: Eye },
  RECRUIT: { label: "Recruit", cls: "border-orange-300 bg-orange-50 text-orange-900", Icon: UserSearch },
  EXPEDITE: { label: "Expedite", cls: "border-blue-300 bg-blue-50 text-blue-900", Icon: Hourglass },
  CRITICAL: { label: "Critical", cls: "border-rose-400 bg-rose-50 text-rose-900", Icon: AlertOctagon },
  UNVERIFIED: { label: "Unverified", cls: "border-slate-300 bg-slate-50 text-slate-800", Icon: HelpCircle },
  NO_READY_CAPACITY: { label: "No ready capacity", cls: "border-slate-400 bg-slate-100 text-slate-900", Icon: AlertTriangle },
};
const SIGNAL: Record<string, string> = { GO: "bg-emerald-100 text-emerald-900", HOLD: "bg-amber-100 text-amber-900", CUT: "bg-rose-100 text-rose-900", ACTIVE: "bg-slate-100 text-slate-800" };
const BAND: Record<string, string> = { eligible: "Eligible to scale", hold: "Hold increases", prioritize_capacity: "Prioritize ready capacity", pause: "Pause paid ads" };
const REQ_FLOW = ["review_needed", "approved_to_source", "sourcing", "screening", "candidate_identified", "orientation_in_progress", "capacity_ready", "closed"];
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);
const hrs = (m: number | null | undefined) => (m == null ? "—" : `${(m / 60).toFixed(1)} h`);
const money = (c: number | null | undefined) => (c == null ? "—" : `$${(c / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
const nice = (s: string) => s.replace(/_/g, " ");

function StatusChip({ s }: { s: string }) {
  const m = STATUS[s] ?? STATUS.UNVERIFIED;
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${m.cls}`}><m.Icon className="h-3.5 w-3.5" aria-hidden />{m.label}</span>;
}

export default function WorkforceCenter() {
  const [d, setD] = useState<J>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lane, setLane] = useState<"base" | "road80">("base");

  const call = useCallback(async (body: J) => {
    const { data, error } = await supabase.functions.invoke("workforce-center", { body });
    if (error || data?.error) throw new Error(data?.error ?? error?.message ?? "request failed");
    return data;
  }, []);
  const load = useCallback(async () => {
    setBusy(true); setErr(null);
    try { setD(await call({ action: "report" })); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }, [call]);
  useEffect(() => { void load(); }, [load]);

  const act = async (body: J) => { try { await call(body); await load(); } catch (e) { setErr((e as Error).message); } };

  const queue = useMemo(() => {
    if (!d) return [];
    const order = ["CRITICAL", "EXPEDITE", "RECRUIT", "NO_READY_CAPACITY", "UNVERIFIED", "WATCH"];
    const items: { key: string; text: string; due: string | null; status: string }[] = [];
    for (const s of d.services) if (order.includes(s.status)) items.push({ key: s.service, status: s.status, text: `${s.label}: ${s.reason}`, due: s.recruit_by });
    for (const r of d.roster) if (!r.ready && r.source === "roster") items.push({ key: `r:${r.id}`, status: "UNVERIFIED", text: `${r.name} (${r.service}) not ready: ${r.gates.filter((g: J) => g.ok !== true).map((g: J) => g.label).join(", ")}`, due: "2027-01-11" });
    return items.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  }, [d]);

  if (!d) return <section className="mb-8 rounded-xl border p-4 text-sm">{err ? <span className="text-rose-700">Workforce center: {err}</span> : "Loading workforce & capacity…"}</section>;
  const f = d.finance;

  return (
    <section className="mb-10" aria-label="Workforce and capacity">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-[#0B1F3A]">Tidy Operating Overview</h2>
          <p className="text-xs text-muted-foreground">As of {new Date(d.generated_at).toLocaleString()} · labor-hours, not member counts · {d.shadow ? <b>Shadow mode: no alerts or requisition notices sent</b> : "Alerts on"}</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={busy}><RefreshCw className={`mr-1 h-4 w-4 ${busy ? "animate-spin" : ""}`} />Refresh</Button>
      </header>
      {err && <p className="mb-3 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</p>}

      {d.executive && (
        <div className="mb-4 rounded-xl border bg-white p-3">
          <div className="mb-2 text-sm font-bold text-[#0B1F3A]">Executive overview · what, why, today&apos;s action</div>
          <div className="divide-y">{d.executive.map((x: J) => (
            <div key={x.system} className="grid gap-1 py-2 text-sm md:grid-cols-[180px_1fr_1fr_1fr] md:gap-3">
              <div><div className="font-extrabold">{x.system}</div><StatusChip s={x.status} /></div>
              <div><span className="text-[11px] font-semibold uppercase text-muted-foreground">What</span><div>{x.what}</div></div>
              <div><span className="text-[11px] font-semibold uppercase text-muted-foreground">Why</span><div>{x.why}</div></div>
              <div><span className="text-[11px] font-semibold uppercase text-muted-foreground">Action today</span><div className="font-semibold">{x.action}</div></div>
            </div>
          ))}</div>
        </div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Road to 80", `${d.road80.bookings_now} / 80`, d.road80.target_today != null ? `target today ${d.road80.target_today}` : ""],
          ["Ready Pros", d.services.reduce((t: number, s: J) => t + s.ready_pros, 0), "verified + signed off"],
          ["Future ready", d.services.reduce((t: number, s: J) => t + s.future_ready_pros, 0), "cleared, later start"],
          ["Not yet ready", d.roster.filter((r: J) => !r.ready).length, "roster + pipeline"],
          ["Open requisitions", d.requisitions.filter((r: J) => !r.closed_at).length, ""],
          ["Next saturation", d.services.map((s: J) => s.need_by).filter(Boolean).sort()[0] ?? "none in 6 wks", ""],
        ].map(([k, v, sub]) => (
          <div key={String(k)} className="rounded-lg border bg-white p-3"><div className="text-[11px] font-semibold uppercase text-muted-foreground">{k}</div><div className="text-lg font-extrabold text-[#0B1F3A]">{v}</div>{sub && <div className="text-[11px] text-muted-foreground">{sub}</div>}</div>
        ))}
      </div>

      {queue.length > 0 && (
        <div className="mb-4 rounded-xl border bg-white p-3">
          <div className="mb-2 text-sm font-bold">Action queue</div>
          <ul className="space-y-1.5">{queue.map((q) => <li key={q.key} className="flex flex-wrap items-center gap-2 text-sm"><StatusChip s={q.status} /><span>{q.text}</span>{q.due && <span className="text-xs text-muted-foreground">due {q.due}</span>}</li>)}</ul>
        </div>
      )}

      <Tabs defaultValue="services">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="services">Services</TabsTrigger>
          <TabsTrigger value="coverage">Coverage &amp; continuity</TabsTrigger>
          <TabsTrigger value="timeline">6-week forecast</TabsTrigger>
          <TabsTrigger value="recruiting">Recruiting</TabsTrigger>
          <TabsTrigger value="readiness">Readiness</TabsTrigger>
          <TabsTrigger value="finance">Finance</TabsTrigger>
        </TabsList>

        <TabsContent value="coverage">
          <WorkforceCoverage s={d.scheduling} onChanged={() => void load()} />
        </TabsContent>

        <TabsContent value="services">
          <div className="grid gap-3 md:grid-cols-3">
            {d.services.map((s: J) => (
              <article key={s.service} className="rounded-xl border bg-white p-4">
                <div className="mb-1 flex items-center justify-between"><h3 className="text-lg font-extrabold text-[#0B1F3A]">{s.label.toUpperCase()}</h3><StatusChip s={s.status} /></div>
                <p className="mb-2 text-xs text-muted-foreground">{s.reason}</p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                  <dt>Ready Pros</dt><dd className="font-semibold">{s.ready_pros}{s.future_ready_pros ? ` (+${s.future_ready_pros} later)` : ""}</dd>
                  <dt>Not yet ready</dt><dd className="font-semibold">{s.candidates}</dd>
                  <dt>Booked members</dt><dd className="font-semibold">{s.committed_members}{s.unscheduled_members ? ` · ${s.unscheduled_members} unscheduled` : ""}</dd>
                  <dt>Committed / week</dt><dd className="font-semibold">{hrs(s.committed_minutes)}</dd>
                  <dt>Capacity / week</dt><dd className="font-semibold">{hrs(s.supply_minutes)}{s.supply_assumed ? "*" : ""}</dd>
                  <dt>Utilization</dt><dd className="font-semibold">{pct(s.util_committed)} <span className="text-xs text-muted-foreground">(ceiling 80%)</span></dd>
                  <dt>Headroom</dt><dd className="font-semibold">{hrs(s.planning_headroom)}</dd>
                  <dt>Pipeline leads</dt><dd className="font-semibold">{s.pipeline_leads}</dd>
                  <dt>Need by</dt><dd className="font-semibold">{s.need_by ?? "—"}{s.need_by_lane ? ` (${s.need_by_lane})` : ""}</dd>
                  <dt>Recruit by</dt><dd className="font-semibold">{s.recruit_by ?? "—"}</dd>
                  <dt>Orientation by</dt><dd className="font-semibold">{s.orientation_by ?? "—"}</dd>
                  <dt>Extra needed</dt><dd className="font-semibold">{s.gap_minutes_week ? `${hrs(s.gap_minutes_week)}/wk${s.pro_equivalents != null ? ` · ${s.pro_equivalents} Pro` : ""}` : "—"}</dd>
                  <dt>Ads</dt><dd className="font-semibold">{BAND[s.ad_band]}</dd>
                  {s.scheduling_conflicts > 0 && <><dt>Visits at risk (7 d)</dt><dd className="font-semibold text-rose-700">{s.scheduling_conflicts}</dd></>}
                  {s.member_milestone && <><dt>Member milestone</dt><dd className="text-xs">{s.member_milestone.action} <span className="text-muted-foreground">(secondary to labor-hours)</span></dd></>}
                </dl>
                {s.supply_assumed && <p className="mt-2 text-[11px] text-muted-foreground">* capacity uses the planning assumption until the Pro declares weekly availability.</p>}
                {s.estimated_lines > 0 && <p className="mt-1 text-[11px] text-amber-800">{s.estimated_lines} plan line(s) with estimated size/frequency.</p>}
              </article>
            ))}
          </div>
          {d.data_flags.length > 0 && <ul className="mt-3 list-disc pl-5 text-xs text-muted-foreground">{d.data_flags.map((x: string) => <li key={x}>{x}</li>)}</ul>}
        </TabsContent>

        <TabsContent value="timeline">
          <div className="mb-2 flex items-center gap-2 text-sm">Forecast layer:
            <Button size="sm" variant={lane === "base" ? "default" : "outline"} onClick={() => setLane("base")}>Pipeline (25%)</Button>
            <Button size="sm" variant={lane === "road80" ? "default" : "outline"} onClick={() => setLane("road80")}>Road to 80 target</Button>
          </div>
          <p className="mb-2 text-xs text-muted-foreground">Committed = booked work only. The pipeline and Road to 80 layers are alternatives, never added together. Targets are not appointments.</p>
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="bg-[#0B1F3A] text-left text-white"><th className="p-2">Service</th>{d.services[0].timeline.map((w: J) => <th key={w.week_start} className="p-2">Wk of {w.week_start.slice(5)}</th>)}</tr></thead>
            <tbody>{d.services.map((s: J) => (
              <tr key={s.service} className="border-b align-top"><td className="p-2 font-semibold">{s.label}</td>{s.timeline.map((w: J) => {
                const u = lane === "base" ? w.util_base : w.util_road80; const dem = lane === "base" ? w.base : w.road80;
                const hot = u != null && u >= 0.8; const none = !w.supply;
                return <td key={w.week_start} className={`p-2 ${hot ? "bg-orange-50" : ""} ${none && dem ? "bg-rose-50" : ""}`}><div className="font-bold">{none ? (dem ? "NO READY" : "—") : pct(u)}{hot && <AlertTriangle className="ml-1 inline h-3.5 w-3.5" aria-label="over 80%" />}</div><div className="text-[11px] text-muted-foreground">{hrs(dem)} / {hrs(w.supply)} · booked {pct(w.util_committed)}</div></td>;
              })}</tr>
            ))}</tbody>
          </table></div>
        </TabsContent>

        <TabsContent value="recruiting">
          {d.requisitions.length === 0 ? <p className="text-sm text-muted-foreground">No requisitions. One opens automatically (for your review) when a service reaches RECRUIT, EXPEDITE or CRITICAL.</p> : (
            <div className="space-y-3">{d.requisitions.map((r: J) => (
              <article key={r.id} className="rounded-xl border bg-white p-4 text-sm">
                <div className="mb-1 flex flex-wrap items-center gap-2"><b className="uppercase">{r.service}</b><StatusChip s={r.trigger_status ?? "WATCH"} /><span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{nice(r.status)}</span>{r.shadow && <span className="text-xs text-muted-foreground">shadow</span>}</div>
                <p>{r.cause} · need {hrs(r.gap_minutes_week)}/wk{r.pro_equivalents != null ? ` (${r.pro_equivalents} Pro)` : ""} · need by {r.need_by ?? "—"} · recruit by {r.recruit_by ?? "—"} · orientation by {r.orientation_by ?? "—"}</p>
                <p className="text-xs text-muted-foreground">Next: {r.next_action ?? "—"}{r.next_action_due ? ` · due ${r.next_action_due}` : ""}{r.deferral_reason ? ` · deferred: ${r.deferral_reason} until ${r.deferred_until}` : ""}</p>
                {!r.closed_at && <div className="mt-2 flex flex-wrap gap-2">
                  {REQ_FLOW.filter((s) => REQ_FLOW.indexOf(s) === REQ_FLOW.indexOf(r.status) + 1).map((s) => <Button key={s} size="sm" onClick={() => act({ action: "req_update", id: r.id, status: s })}>Move to {nice(s)}</Button>)}
                  <Button size="sm" variant="outline" onClick={() => { const reason = window.prompt("Why defer?"); const until = reason ? window.prompt("Defer until (YYYY-MM-DD)?") : null; if (reason && until) void act({ action: "req_update", id: r.id, status: "deferred", reason, until }); }}>Defer</Button>
                </div>}
              </article>
            ))}</div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Requisitions are internal only. Job posts, candidate messages, offers and spending stay separate owner approvals.</p>
        </TabsContent>

        <TabsContent value="readiness">
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-xs">
            <thead><tr className="bg-[#0B1F3A] text-left text-white"><th className="p-2">Pro / candidate</th><th className="p-2">Service</th>{(d.roster[0]?.gates ?? []).filter((g: J) => g.key !== "record").map((g: J) => <th key={g.key} className="p-2">{g.label}</th>)}<th className="p-2">Status</th></tr></thead>
            <tbody>{d.roster.map((r: J) => (
              <tr key={r.id} className="border-b align-top">
                <td className="p-2 font-semibold">{r.name}<div className="font-normal text-muted-foreground">{r.source === "roster" ? "on roster" : "hiring pipeline"}</div></td>
                <td className="p-2">{r.service}</td>
                {r.gates.filter((g: J) => g.key !== "record").map((g: J) => <td key={g.key} className="p-2" title={g.detail ?? ""}>{g.ok === true ? <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-label="verified" /> : g.ok === false ? <XCircle className="h-4 w-4 text-rose-700" aria-label="missing" /> : <HelpCircle className="h-4 w-4 text-slate-500" aria-label="pending" />}{g.detail && <div className="text-[10px] text-muted-foreground">{g.detail}</div>}{g.key === "owner" && r.applicant_id && <button className="mt-1 block text-[10px] font-semibold text-[#2162CF] underline" onClick={() => act({ action: "owner_ready", applicant_id: r.applicant_id, ready: !g.ok })}>{g.ok ? "Remove sign-off" : "Sign off"}</button>}</td>)}
                <td className="p-2 font-bold">{r.ready ? "READY" : "Not ready"}{!r.applicant_id && <div className="font-normal text-rose-700">No hiring record linked</div>}</td>
              </tr>
            ))}</tbody>
          </table></div>
          <p className="mt-2 text-xs text-muted-foreground">Only Pros with every gate verified, your sign-off and a reached start date count as capacity. Tax and background details are never shown here.</p>
        </TabsContent>

        <TabsContent value="finance">
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
            <thead><tr className="bg-[#0B1F3A] text-left text-white">{["Channel", "Spend / cost", "Leads", "In-area", "Quoted", "Bookings", "Paying", "Cost / booking", "Cost / paying member", "Signal"].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>{f.channels.map((c: J) => (
              <tr key={c.channel} className="border-b"><td className="p-2 font-semibold">{nice(c.channel)}</td><td className="p-2">{money(c.spend_cents)}</td><td className="p-2">{c.leads}</td><td className="p-2">{c.in_area}</td><td className="p-2">{c.quoted}</td><td className="p-2">{c.bookings}</td><td className="p-2">{c.paying_members}</td><td className="p-2">{c.cpb != null ? `$${Math.round(c.cpb)}` : "—"}</td><td className="p-2">{c.cppm != null ? `$${Math.round(c.cppm)}` : "—"}</td><td className="p-2"><span className={`rounded px-2 py-0.5 text-xs font-bold ${SIGNAL[c.signal]}`}>{c.signal}</span><div className="text-[11px] text-muted-foreground">{c.why}</div></td></tr>
            ))}</tbody>
          </table></div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["Collected revenue", money(f.revenue_cents)], ["Pro pay", money(f.pro_pay_cents)], ["Processing (est.)", money(f.processing_cents_est)], ["Contribution margin", money(f.contribution_cents)], ["Founding credits outstanding", money(f.founding_outstanding_cents)], ["Referral credits issued / owed", `${money(f.referral_issued_cents)} / ${money(f.referral_outstanding_cents)}`], ["Cost per paying member", money(f.cost_per_paying_member_cents)], ["Payback", f.payback_months != null ? `${f.payback_months} mo` : "—"]].map(([k, v]) => <div key={k} className="rounded-lg border bg-white p-3"><div className="text-[11px] font-semibold uppercase text-muted-foreground">{k}</div><div className="font-extrabold">{v}</div></div>)}
          </div>
          <SpendForm onAdd={(b) => act({ action: "spend_add", ...b })} />
          <p className="mt-2 text-xs text-muted-foreground">GO means eligible to spend more, not required. Increases are the lowest of +25%, the week's channel max, the remaining approved budget and what verified capacity can serve. Leads still inside their decision window count as pending.</p>
        </TabsContent>
      </Tabs>
    </section>
  );
}

function SpendForm({ onAdd }: { onAdd: (b: { day: string; channel: string; cents: number; note: string; source: string }) => void }) {
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState("partners");
  const [amt, setAmt] = useState("");
  const [note, setNote] = useState("");
  return (
    <form className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border bg-white p-3 text-sm" onSubmit={(e) => { e.preventDefault(); const c = Math.round(Number(amt) * 100); if (c >= 0 && amt) { onAdd({ day, channel, cents: c, note, source: "manual" }); setAmt(""); setNote(""); } }}>
      <b className="w-full text-xs uppercase text-muted-foreground">Record a cost (acrylics, printing, LSA charges, etc.)</b>
      <label className="flex flex-col text-xs">Day<input id="wf-spend-day" type="date" className="rounded border px-2 py-1" value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <label className="flex flex-col text-xs">Channel<select id="wf-spend-channel" className="rounded border px-2 py-1" value={channel} onChange={(e) => setChannel(e.target.value)}>{["lsa", "meta", "partners", "community", "nextdoor", "referrals", "door_hangers", "organic"].map((c) => <option key={c} value={c}>{nice(c)}</option>)}</select></label>
      <label className="flex flex-col text-xs">Amount ($)<input id="wf-spend-amount" inputMode="decimal" className="w-24 rounded border px-2 py-1" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
      <label className="flex flex-1 flex-col text-xs">Note<input id="wf-spend-note" className="rounded border px-2 py-1" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <Button size="sm" type="submit">Save</Button>
    </form>
  );
}
