import "@/styles/area-utilities.css";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { QUIT_RULE_PROFIT } from "@/lib/pathToAugust";

type Row = { month: string; target_active: number; target_profit_cents: number; quit_rule: boolean; actual_active: number; revenue_cents: number; pro_pay_cents: number; fixed_cents: number; other_cost_cents: number; actual_profit_cents: number; is_future: boolean };
const usd = (c: number) => `${c < 0 ? "−" : ""}$${Math.abs(Math.round(c / 100)).toLocaleString("en-US")}`;
const label = (m: string) => new Date(`${m}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });

export default function PathToAugustCard() {
  const q = useQuery({
    queryKey: ["path-to-august"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_path_to_august" as never);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });
  // Neighbor notes (5-Around, src=neighbor) reported as their own channel per month.
  const nn = useQuery({
    queryKey: ["path-to-august-neighbor"],
    queryFn: async () => {
      const [ev, res] = await Promise.all([
        supabase.from("founding_events").select("session_id, created_at, is_bot").eq("src", "neighbor").eq("is_test", false),
        supabase.from("reservations").select("created_at").eq("src", "neighbor").eq("is_test_row", false),
      ]);
      const m = new Map<string, { scans: Set<string>; res: number }>();
      const get = (t: string) => { const k = `${t.slice(0, 7)}-01`; if (!m.has(k)) m.set(k, { scans: new Set(), res: 0 }); return m.get(k)!; };
      for (const e of ev.data ?? []) if (!e.is_bot) get(e.created_at).scans.add(e.session_id ?? e.created_at);
      for (const r of res.data ?? []) get(r.created_at).res++;
      return m;
    },
  });
  const cell = (ok: boolean, future: boolean) => (future ? "text-muted-foreground" : ok ? "text-emerald-700 font-semibold" : "text-rose-700 font-semibold");
  return (
    <section className="admin-page-surface rounded-lg border overflow-hidden">
      <div className="bg-primary text-primary-foreground px-5 py-4">
        <h2 className="text-lg font-bold">Path to August</h2>
        <p className="text-xs text-primary-foreground/75">Month-end active members and monthly profit vs plan. Profit = revenue − Pro pay − $1,100 fixed − ops help & marketing (<Link to="/admin/costs" className="underline">Costs</Link>). May–Jul must reach {usd(QUIT_RULE_PROFIT * 100)} for the quit rule.</p>
      </div>
      {q.isLoading ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : q.error ? <p className="p-4 text-sm text-rose-700">Couldn't load the scorecard: {(q.error as Error).message}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="px-3 py-2">Month</th><th className="px-3 py-2">Active (plan)</th><th className="px-3 py-2">Profit (plan)</th><th className="px-3 py-2">Neighbor notes</th></tr></thead>
            <tbody>
              {q.data!.map((r) => {
                const activeOk = r.actual_active >= r.target_active;
                const profitOk = r.actual_profit_cents >= r.target_profit_cents;
                return (
                  <tr key={r.month} className="border-t">
                    <td className="px-3 py-2 font-medium">{label(r.month)}{r.quit_rule && <span className="ml-1 text-[10px] uppercase text-amber-700">quit rule</span>}</td>
                    <td className="px-3 py-2"><span className={cell(activeOk, r.is_future)}>{r.is_future ? "—" : r.actual_active}</span> <span className="text-muted-foreground">({r.target_active})</span></td>
                    <td className="px-3 py-2" title={r.is_future ? "" : `Revenue ${usd(r.revenue_cents)} − Pro pay ${usd(r.pro_pay_cents)} − fixed ${usd(r.fixed_cents)} − other ${usd(r.other_cost_cents)}`}>
                      <span className={cell(profitOk, r.is_future)}>{r.is_future ? "—" : usd(r.actual_profit_cents)}</span> <span className="text-muted-foreground">({usd(r.target_profit_cents)})</span>
                    </td>
                    <td className="px-3 py-2 text-xs">{r.is_future ? "—" : (() => { const n = nn.data?.get(r.month.slice(0, 10)); return `${n?.scans.size ?? 0} scans · ${n?.res ?? 0} res.`; })()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
