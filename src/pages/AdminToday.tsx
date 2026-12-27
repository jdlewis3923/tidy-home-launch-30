import "@/styles/admin-command.css";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, Calendar, Home, MessageSquare, MoreHorizontal, Search, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import { currentActionableAlerts } from "@/lib/actionableAlerts";
import tidyLogo from "@/assets/tidy-official-logo.webp";
import { buildDecisions, CHANNEL_NAME, coverageChip, coverageLine, parseSales, SERVICE_NAME, topPriority, type CmdAlert, type CmdService } from "@/lib/adminCommand";

/**
 * Tidy Command — the admin Today screen (owner-approved "Tidy Command V2" design, Dec 27 2026).
 * Every figure is read live: workforce-center (Road to 80, coverage, sales, growth signals), admin_alerts,
 * Pro paperwork, today's visits and the webhook_delivery KPI. Nothing here contacts anyone.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;
const IMG: Record<string, string> = { cleaning: "/founding-v5/house.webp", lawn: "/founding-v5/lawn.webp", car: "/founding-v5/car.webp" };
const CLS: Record<string, string> = { cleaning: "home", lawn: "lawn", car: "car" };
const NAV = [
  { to: "/admin/command", label: "Today", Icon: Home },
  { to: "/admin/leads", label: "Sales", Icon: MessageSquare },
  { to: "/admin/members", label: "Members", Icon: Calendar },
  { to: "/admin/workforce", label: "Workforce", Icon: UserRound },
  { to: "/admin/more", label: "More", Icon: MoreHorizontal },
];

export default function AdminToday() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const { pathname } = useLocation();
  const [wf, setWf] = useState<J>(null);
  const [alerts, setAlerts] = useState<CmdAlert[]>([]);
  const [paperwork, setPaperwork] = useState<number | null>(null);
  const [visits, setVisits] = useState<number | null>(null);
  const [webhook, setWebhook] = useState<number | null>(null);
  const [first, setFirst] = useState<string>("");
  const [initials, setInitials] = useState<string>("");
  const [err, setErr] = useState("");

  useEffect(() => { document.body.classList.add("admin-command"); return () => document.body.classList.remove("admin-command"); }, []);

  useEffect(() => {
    if (!hasRole) return;
    let alive = true;
    const load = async () => {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
      const [w, a, p, v, k, u] = await Promise.all([
        supabase.functions.invoke("workforce-center", { body: { action: "report" } }),
        supabase.from("admin_alerts").select("id,created_at,alert_type,title,dedupe_key,resolved_at,snoozed_until").is("resolved_at", null).limit(500),
        supabase.from("pro_pay_profiles").select("paperwork_complete").eq("is_test", false),
        supabase.from("jobber_visits").select("start_at").eq("is_test", false).is("deleted_at", null).gte("start_at", new Date(Date.now() - 86400000).toISOString()).lte("start_at", new Date(Date.now() + 2 * 86400000).toISOString()),
        supabase.from("kpi_snapshots").select("value,computed_at").eq("kpi_code", "webhook_delivery").not("value", "is", null).order("computed_at", { ascending: false }).limit(1),
        supabase.auth.getUser(),
      ]);
      if (!alive) return;
      const wfData = w.error || w.data?.error ? null : w.data;
      setWf(wfData);
      setAlerts(a.error ? [] : currentActionableAlerts(a.data ?? []));
      setPaperwork(p.error ? null : (p.data ?? []).filter((x) => !x.paperwork_complete).length);
      setVisits(v.error ? null : (v.data ?? []).filter((x) => new Date(x.start_at).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) === today).length);
      const kv = k.data?.[0]?.value;
      setWebhook(kv == null ? null : Math.round(Number(kv) * 10) / 10);
      const meta = u.data.user?.user_metadata ?? {};
      const full = String(meta.full_name ?? meta.name ?? [meta.first_name, meta.last_name].filter(Boolean).join(" ") ?? "").trim();
      setFirst(String(meta.first_name ?? full.split(" ")[0] ?? "") || "Justin");
      const parts = (full || "Justin Lewis").split(/\s+/);
      setInitials(((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase());
      setErr(!wfData ? "Live operating numbers could not load. Refresh in a minute." : [a.error, p.error, v.error].some(Boolean) ? "Some figures could not be checked." : "");
    };
    void load();
    const t = setInterval(load, 300000);
    return () => { alive = false; clearInterval(t); };
  }, [hasRole]);

  const services: CmdService[] = useMemo(() => {
    const order = ["cleaning", "lawn", "car"];
    return ((wf?.services ?? []) as CmdService[]).filter((s) => order.includes(s.service)).sort((a, b) => order.indexOf(a.service) - order.indexOf(b.service));
  }, [wf]);
  const sales = parseSales((wf?.executive ?? []).find((x: J) => x.system === "Sales Operations")?.what);
  const readyPros = services.length ? services.reduce((t, s) => t + (s.ready_pros ?? 0), 0) : null;
  const decisions = buildDecisions({ alerts, paperwork, webhookPct: webhook });
  const prio = topPriority(services);
  const booked = wf?.road80?.bookings_now ?? null;
  const goal = wf?.road80?.goal ?? 80;
  const target = wf?.road80?.target_today ?? null;
  const pct = booked == null ? 0 : Math.min(100, (booked / goal) * 100);
  const flags: string[] = wf?.data_flags ?? [];
  const paid = ((wf?.finance?.channels ?? []) as J[]).filter((c) => c.paid);
  const paying = wf?.finance?.paying_members ?? null;
  const reconciled = booked != null && paying != null && booked === paying;
  const date = new Date().toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" });

  if (isLoading) return <main className="tc"><div className="tc-wrap" style={{ paddingTop: 40 }}>Loading…</div></main>;
  if (!hasRole) return <Navigate to="/login" replace />;

  return (
    <main className="tc">
      <Helmet><title>Today · Tidy Command</title><meta name="robots" content="noindex,nofollow" /></Helmet>
      <div className="tc-wrap">
        <header className="tc-top">
          <div className="tc-brand"><img src={tidyLogo} alt="TIDY®" width={212} height={177} /><span>COMMAND</span></div>
          <div className="tc-top-r">
            <Link to="/admin/members" className="tc-circle" aria-label="Search members"><Search className="h-5 w-5" /></Link>
            <span className="tc-circle tc-avatar" aria-label="Signed in">{initials || "JL"}</span>
          </div>
        </header>

        <section className="tc-hello">
          <div className="tc-hello-row"><h1 className="tc-h">Today, {first || "Justin"}.</h1><Link to="/admin/quote" className="tc-btn tc-btn-y">+ Create quote</Link></div>
          <p>{date} · Launch operations</p>
        </section>
        {err && <p className="tc-err" role="alert">{err}</p>}

        <div className="tc-grid">
          <div className="tc-col">
            <section className="tc-road" aria-label="Road to 80">
              <div className="tc-eyebrow">February 28 goal</div>
              <h2 className="tc-h">Road to {goal}.</h2>
              <div className="tc-big"><b>{booked ?? "—"}</b><i>/ {goal}</i><span>booked households</span></div>
              <div className="tc-bar" aria-hidden><div style={{ width: `${pct}%` }} /></div>
              <div className="tc-road-row"><b>{booked == null ? "—" : `${Math.round(pct * 100) / 100}% of goal`}</b><span>{booked == null ? "" : `${goal - booked} remaining${target != null ? ` · ${target} target to date` : ""}`}</span></div>
              {flags.length > 0 && <Link to="/admin/workforce" className="tc-road-foot">Provisional: {flags.length} data check{flags.length === 1 ? "" : "s"} open. Reconcile →</Link>}
            </section>

            {prio ? (
              <section className="tc-prio" aria-label="Highest priority">
                <div className="tc-eyebrow"><span className="tc-dot red" />Highest priority</div>
                <h2 className="tc-h">{prio.headline}<em>ready.</em></h2>
                <p>{prio.body}</p>
                <Link to="/admin/workforce" className="tc-btn tc-btn-y lg">Review readiness <ArrowRight className="h-4 w-4" /></Link>
              </section>
            ) : wf && (
              <section className="tc-prio ok" aria-label="Highest priority">
                <div className="tc-eyebrow"><span className="tc-dot" />Highest priority</div>
                <h2 className="tc-h">Every booking<em>is covered.</em></h2>
                <p>No booked household is waiting on a Pro.</p>
              </section>
            )}

            <section className="tc-card tc-stats" aria-label="Key numbers">
              <div className="tc-stat"><h3>In-area leads</h3><b>{sales.inArea ?? "—"}</b><small>Last 30 days</small></div>
              <div className="tc-stat"><h3>Quote rate</h3><b className={sales.quoteRate != null && sales.quoteRate < 80 ? "bad" : ""}>{sales.quoteRate == null ? "—" : `${sales.quoteRate}%`}</b><small>Goal ≥ 80%</small></div>
              <div className="tc-stat"><h3>Ready Pros</h3><b className={readyPros === 0 ? "bad" : ""}>{readyPros ?? "—"}</b><small>All services</small></div>
              <div className="tc-stat"><h3>Visits today</h3><b>{visits ?? "—"}</b><small>Scheduled visits</small></div>
            </section>
          </div>

          <div className="tc-col">
            <div className="tc-sec" style={{ marginTop: 8 }}><h2 className="tc-h">Needs your decision</h2><Link to="/admin/alerts" className="tc-link">All exceptions →</Link></div>
            <ul className="tc-card tc-dec">
              {decisions.length === 0 && <li className="tc-empty">Nothing needs you right now.</li>}
              {decisions.map((d) => (
                <li key={d.key}>
                  <div className="tc-dec-h"><span className={`tc-dot ${d.tone === "red" ? "red" : ""}`} /><div><h3>{d.title}</h3><p>{d.detail}</p></div></div>
                  <div className="tc-dec-a"><Link to={d.to} className={`tc-pill ${d.strong ? "strong" : ""}`}>{d.cta} <ArrowRight className="h-3.5 w-3.5" /></Link></div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="tc-sec"><h2 className="tc-h">Service coverage</h2><Link to="/admin/workforce" className="tc-link">Workforce →</Link></div>
        <div className="tc-cov">
          {services.map((s) => {
            const chip = coverageChip(s);
            return (
              <Link key={s.service} to="/admin/workforce" className={`tc-svc ${CLS[s.service]}`}>
                <span className={`tc-chip ${chip.tone === "red" ? "" : chip.tone}`}>{chip.label}</span>
                <h3 className="tc-h">{SERVICE_NAME[s.service]}.</h3>
                <strong>{s.ready_pros} ready Pro{s.ready_pros === 1 ? "" : "s"}</strong>
                <span className="sub">{coverageLine(s)}</span>
                <img src={IMG[s.service]} alt="" loading="lazy" />
              </Link>
            );
          })}
          {!services.length && <div className="tc-card tc-empty">Coverage loads from the Workforce center.</div>}
        </div>

        <div className="tc-two">
          <section className="tc-card">
            <div className="tc-card-h"><h2 className="tc-h">Growth controls</h2><Link to="/admin/workforce" className="tc-link">Review →</Link></div>
            <div className="tc-ch">{paid.map((c) => <div key={c.channel}><span>{CHANNEL_NAME[c.channel] ?? c.channel}</span><span className={`tc-sig ${c.signal}`}>{c.signal}</span></div>)}</div>
            <p className="tc-note">Advisory{wf?.shadow ? " · Shadow mode" : ""}. Actual campaign status unverified.</p>
          </section>
          <section className="tc-card">
            <div className="tc-card-h"><h2 className="tc-h">System &amp; finance</h2><Link to="/admin/health" className="tc-link">Review →</Link></div>
            <div className="tc-row"><span>Webhook delivery</span><b className={webhook != null && webhook >= 99 ? "ok" : ""}>{webhook == null ? "No traffic" : `${webhook}%`}</b></div>
            <div className="tc-row"><span>Revenue / bookings {reconciled ? "reconciled" : "require reconciliation"}</span><Link to="/admin/kpis" className="tc-link">Review →</Link></div>
          </section>
        </div>
      </div>

      <nav className="tc-nav" aria-label="Command navigation">
        {NAV.map(({ to, label, Icon }) => <Link key={to} to={to} className={pathname === to ? "on" : ""} aria-current={pathname === to ? "page" : undefined}><Icon className="h-6 w-6" />{label}</Link>)}
      </nav>
    </main>
  );
}
