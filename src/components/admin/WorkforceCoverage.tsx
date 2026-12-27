/**
 * Stage 2 (Dec 26 2026): Coverage & Continuity for /admin/workforce.
 * Coverage calendar (served days, regular Pros, extra availability, members, requests), continuity
 * (regular + backup Pro per member-service, absence preference, open Customer Care items) and demand gaps
 * (3+ distinct prospects in 14 days on a day no Pro covers → targeted recruitment review, never an automatic hire).
 */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;
const DAY = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SVC: Record<string, string> = { cleaning: "Cleaning", lawn: "Lawn", detailing: "Car care" };
const PREF: Record<string, string> = { ask: "Ask first", alternate: "Alternate OK", reschedule: "Move with same Pro" };
const th = "p-2 text-left";
const wrap = "overflow-x-auto rounded-xl border";

export default function WorkforceCoverage({ s, onChanged }: { s: J; onChanged: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  if (!s) return <p className="text-sm text-muted-foreground">Coverage data not available yet.</p>;
  const setBackup = async (booking: string, pro: string) => {
    setErr(null);
    const { error } = await supabase.rpc("admin_set_booking_backup" as never, { _booking: booking, _pro: pro || null } as never);
    if (error) setErr(error.message); else onChanged();
  };
  const t = s.totals ?? {};
  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-4">
        {[["Served days", t.served_days], ["Request-only days", t.request_only_days], ["Members without backup", t.without_backup], ["Gaps for review", t.gaps_for_review]].map(([k, v]) => (
          <div key={k as string} className="rounded-xl border bg-white p-3"><p className="text-xs text-muted-foreground">{k}</p><p className="text-2xl font-bold">{v ?? 0}</p></div>
        ))}
      </div>

      <section>
        <h3 className="mb-2 text-sm font-bold">Demand gaps (last 14 days)</h3>
        {(s.demand_gaps ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No requests for uncovered days.</p> : (
          <div className={wrap}><table className="w-full text-sm"><thead><tr className="bg-[#0B1F3A] text-white"><th className={th}>Service</th><th className={th}>ZIP</th><th className={th}>Day</th><th className={th}>Prospects</th><th className={th}>From</th><th className={th}>Status</th></tr></thead>
            <tbody>{s.demand_gaps.map((g: J) => (
              <tr key={`${g.service}${g.zip}${g.weekday}`} className="border-t"><td className="p-2">{SVC[g.service] ?? g.service}</td><td className="p-2">{g.zip}</td><td className="p-2">{DAY[g.weekday]}</td><td className="p-2 font-semibold">{g.prospects}</td><td className="p-2 text-xs">{g.sources.join(", ").replace(/_/g, " ")}</td>
                <td className="p-2">{g.review ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Recruitment review</span> : <span className="text-xs text-muted-foreground">Watching</span>}</td></tr>
            ))}</tbody></table></div>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-bold">Coverage calendar</h3>
        <div className={wrap}><table className="w-full text-sm"><thead><tr className="bg-[#0B1F3A] text-white"><th className={th}>Service</th><th className={th}>ZIP</th><th className={th}>Day</th><th className={th}>State</th><th className={th}>Regular Pro</th><th className={th}>Extra windows</th><th className={th}>Members</th><th className={th}>Requests 14 d</th></tr></thead>
          <tbody>{(s.coverage ?? []).map((c: J) => (
            <tr key={`${c.service}${c.zip}${c.weekday}`} className="border-t">
              <td className="p-2">{SVC[c.service] ?? c.service}</td><td className="p-2">{c.zip}</td><td className="p-2">{DAY[c.weekday]}</td>
              <td className="p-2">{c.state === "covered" ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">Bookable</span> : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">Request only</span>}</td>
              <td className="p-2">{c.regular_pros.join(", ") || "—"}</td>
              <td className="p-2 text-xs">{c.confirmed_extra} confirmed · {c.potential_extra} unconfirmed</td>
              <td className="p-2">{c.members}</td><td className="p-2">{c.requests_14d}</td>
            </tr>
          ))}</tbody></table></div>
        <p className="mt-1 text-xs text-muted-foreground">Unconfirmed windows are potential supply only. Confirm a window with the Pro before offering it to a member.</p>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-bold">Continuity</h3>
        {(s.continuity ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No scheduled member-services yet.</p> : (
          <div className={wrap}><table className="w-full text-sm"><thead><tr className="bg-[#0B1F3A] text-white"><th className={th}>Service</th><th className={th}>ZIP · day</th><th className={th}>Regular Pro</th><th className={th}>Backup Pro</th><th className={th}>If regular is out</th><th className={th}>Open item</th></tr></thead>
            <tbody>{s.continuity.map((c: J) => (
              <tr key={c.booking_id} className={`border-t ${c.risk ? "bg-amber-50/60" : ""}`}>
                <td className="p-2">{SVC[c.service] ?? c.service}</td><td className="p-2">{c.zip} · {DAY[c.weekday]}</td><td className="p-2">{c.regular ?? "—"}</td>
                <td className="p-2">
                  <select aria-label="Backup Pro" className="rounded-md border px-2 py-1 text-sm" defaultValue="" onChange={(e) => void setBackup(c.booking_id, e.target.value)}>
                    <option value="">{c.backup ?? "Choose backup"}</option>
                    {((s.backup_candidates ?? {})[c.service] ?? []).filter((p: J) => p.name !== c.regular).map((p: J) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </td>
                <td className="p-2 text-xs">{PREF[c.absence_preference] ?? c.absence_preference}</td>
                <td className="p-2 text-xs">{c.open_item ? c.open_item.replace(/_/g, " ") : "—"}</td>
              </tr>
            ))}</tbody></table></div>
        )}
      </section>
      {err && <p className="text-sm font-semibold text-destructive">{err}</p>}
    </div>
  );
}
