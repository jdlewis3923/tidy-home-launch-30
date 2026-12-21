import "@/styles/area-utilities.css";
import { Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import HangerFunnelPanel from "@/components/admin/HangerFunnelPanel";
import { Switch } from "@/components/ui/switch";
import { FIELD_LABEL, RANGES, SRC_LABEL, rangeStart, secs, stepRates, type FunnelReport, type RangeKey } from "@/lib/foundingFunnel";

type Partial = { id: string; first_name: string | null; last_name: string | null; email: string | null; phone: string | null; zip: string | null; services: string[]; last_step: string | null; src: string | null; sms_consent: boolean; created_at: string; updated_at: string; followed_up_at: string | null };
const et = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const card = "rounded-lg border border-border bg-card p-4";

export default function AdminFunnel() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const [params, setParams] = useSearchParams();
  const range = (params.get("range") as RangeKey) in RANGES ? (params.get("range") as RangeKey) : "today";
  const includeBots = params.get("bots") === "1";
  const report = useQuery({
    queryKey: ["founding-dropoff", range, includeBots],
    enabled: hasRole, refetchInterval: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_founding_dropoff", { _since: rangeStart(range), _until: new Date().toISOString(), _include_bots: includeBots });
      if (error) throw error;
      return data as unknown as FunnelReport;
    },
  });
  const partials = useQuery({
    queryKey: ["founding-partials"],
    enabled: hasRole, refetchInterval: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("founding_partial_leads").select("id, first_name, last_name, email, phone, zip, services, last_step, src, sms_consent, created_at, updated_at, followed_up_at").eq("is_test", false).is("converted_reservation_id", null).order("updated_at", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as Partial[];
    },
  });
  if (isLoading) return <main className="admin-page p-8">Loading…</main>;
  if (!hasRole) return <Navigate to="/login" replace />;
  const r = report.data;
  const max = r ? Math.max(1, ...r.steps.map((s) => s.sessions)) : 1;
  return (
    <main className="admin-page">
      <Helmet><title>Funnel · Tidy Admin</title><meta name="robots" content="noindex,nofollow" /></Helmet>
      <header className="admin-page-header px-4 py-6 sm:px-6">
        <h1 className="text-2xl font-semibold sm:text-3xl">Founding funnel</h1>
        <p className="mt-1 text-sm text-muted-foreground">Real visitors by default. Test and admin visits are always excluded. Updates every minute.</p>
        <label className="mt-4 flex w-fit min-h-[40px] items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium">
          <Switch checked={includeBots} onCheckedChange={(checked) => setParams((p) => { const n = new URLSearchParams(p); if (checked) n.set("bots", "1"); else n.delete("bots"); return n; })} />
          Include bots
        </label>
        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Time range">
          {(Object.keys(RANGES) as RangeKey[]).map((k) => (
            <button key={k} role="tab" aria-selected={range === k} onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set("range", k); return n; })}
              className={`min-h-[40px] rounded-full border px-4 text-sm font-medium ${range === k ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>{RANGES[k]}</button>
          ))}
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:px-6">
        {report.isError && <p role="alert" className="text-destructive">Couldn't load the funnel: {(report.error as Error).message}</p>}
        {!r && !report.isError && <p className="text-muted-foreground">Loading…</p>}
        {r && (<>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={includeBots ? "Hanger scans incl. bots" : "Real hanger scans today"} value={r.hanger_scans_today} />
            <Stat label="Unfinished reservations" value={r.partial_leads} />
            <Stat label="Technical failures" value={r.tech_failures} danger={r.tech_failures > 0} />
            <Stat label="Live price checks" value={r.prices ? `${r.prices.ok + r.prices.retry_ok}/${r.prices.fetches}` : "—"} sub={r.prices ? `median ${secs(r.prices.p50_ms)} · ${r.prices.fallback} backup` : undefined} />
          </div>

          <section className={card}>
            <h2 className="font-semibold">Steps</h2>
            <ol className="mt-3 grid gap-2">
              {stepRates(r.steps).map((s) => (
                <li key={s.key} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[10rem_1fr_9rem]">
                  <span className="font-medium">{s.label}</span>
                  <span className="h-6 rounded bg-muted"><span className="block h-6 rounded bg-primary" style={{ width: `${(s.sessions / max) * 100}%` }} /></span>
                  <span className="tabular-nums text-right">{s.sessions} <span className="text-muted-foreground">· {s.pctOfPrev}%{r.step_time[s.key] ? ` · ${secs(r.step_time[s.key].median_ms)}` : ""}</span></span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-xs text-muted-foreground">% = share of the step before · time = median time spent on that step</p>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className={card}>
              <h2 className="font-semibold">Why visits stopped</h2>
              {r.causes.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No drop-offs in this range.</p> :
                <ul className="mt-2 divide-y divide-border text-sm">{r.causes.map((c) => <li key={c.cause} className="flex justify-between gap-3 py-2"><span className={c.cause.startsWith("technical") ? "font-semibold text-destructive" : ""}>{c.cause}</span><span className="tabular-nums">{c.sessions}</span></li>)}</ul>}
            </section>
            <section className={card}>
              <h2 className="font-semibold">Form fields</h2>
              {r.fields.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No one has reached the form in this range.</p> :
                <ul className="mt-2 divide-y divide-border text-sm">{r.fields.map((f) => <li key={f.field} className="flex justify-between gap-3 py-2"><span>{FIELD_LABEL[f.field] ?? f.field}</span><span className="tabular-nums">{f.focuses} tapped · <span className={f.invalid ? "text-destructive" : ""}>{f.invalid} left invalid</span></span></li>)}</ul>}
              <p className="mt-2 text-xs text-muted-foreground">Only field names are recorded, never what visitors type.</p>
            </section>
          </div>

          <section className={card}>
            <h2 className="font-semibold">Most-tapped options</h2>
            {r.top_clicks.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No taps recorded yet.</p> :
              <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">{r.top_clicks.map((c, i) => <li key={i} className="flex justify-between gap-3 rounded bg-muted/40 px-2 py-1"><span className="truncate">{c.label} <span className="text-muted-foreground">· {c.step ?? "—"}</span></span><span className="tabular-nums">{c.sessions}</span></li>)}</ul>}
          </section>

          <section className={card}>
            <h2 className="font-semibold">Recent visits</h2>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1 pr-3">Started</th><th className="py-1 pr-3">Source</th><th className="py-1 pr-3">ZIP</th><th className="py-1 pr-3">Stopped at</th><th className="py-1 pr-3">Time</th><th className="py-1 pr-3">Last tap</th><th className="py-1">Cause</th></tr></thead>
                <tbody>{r.sessions.map((s) => (
                  <tr key={s.session + s.started_at} className="border-t border-border">
                    <td className="py-2 pr-3 whitespace-nowrap">{et(s.started_at)}</td>
                    <td className="py-2 pr-3">{s.src ? SRC_LABEL[s.src] ?? s.src : "direct"}</td>
                    <td className="py-2 pr-3">{s.zip ?? "—"}</td>
                    <td className="py-2 pr-3">{s.cause === "reserved" ? "reserved" : s.stop_step}</td>
                    <td className="py-2 pr-3 tabular-nums">{s.seconds}s</td>
                    <td className="py-2 pr-3 max-w-[12rem] truncate">{s.last_click ?? "—"}</td>
                    <td className={`py-2 ${s.cause.startsWith("technical") ? "font-semibold text-destructive" : ""}`}>{s.cause}</td>
                  </tr>))}
                </tbody>
              </table>
              {r.sessions.length === 0 && <p className="py-3 text-sm text-muted-foreground">No visits in this range.</p>}
            </div>
          </section>
        </>)}

        <section className={card}>
          <h2 className="font-semibold">Unfinished reservations</h2>
          <p className="text-xs text-muted-foreground">Typed a name and email or phone but didn't submit. Nothing is sent to them automatically.</p>
          {partials.isError && <p className="mt-2 text-sm text-destructive">Couldn't load.</p>}
          {partials.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">None right now.</p>}
          <ul className="mt-2 divide-y divide-border text-sm">{partials.data?.map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span><span className="font-medium">{[p.first_name, p.last_name].filter(Boolean).join(" ")}</span> · {p.zip ?? "—"} · {p.services.join(", ") || "no services"}{p.src ? ` · ${SRC_LABEL[p.src] ?? p.src}` : ""}</span>
              <span className="text-muted-foreground">{p.phone && <a className="text-primary underline" href={`tel:${p.phone}`}>{p.phone}</a>}{p.phone && p.email && " · "}{p.email && <a className="text-primary underline" href={`mailto:${p.email}`}>{p.email}</a>} · {et(p.updated_at)}</span>
            </li>))}
          </ul>
        </section>

        <HangerFunnelPanel includeBots={includeBots} />
      </div>
    </main>
  );
}

function Stat({ label, value, sub, danger }: { label: string; value: number | string; sub?: string; danger?: boolean }) {
  return <div className={`${card} ${danger ? "border-destructive" : ""}`}><p className="text-xs text-muted-foreground">{label}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${danger ? "text-destructive" : ""}`}>{value}</p>{sub && <p className="text-xs text-muted-foreground">{sub}</p>}</div>;
}
