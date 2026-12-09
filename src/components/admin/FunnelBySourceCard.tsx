import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type Row = { grp: string; zip: number; services: number; sizes: number; price: number; reserve: number; reserved: number };
type Report = { today: Row[]; week: Row[] };
const STAGES: { key: keyof Omit<Row, "grp">; label: string }[] = [
  { key: "zip", label: "ZIP" }, { key: "services", label: "Services" }, { key: "sizes", label: "Sizes" },
  { key: "price", label: "Price" }, { key: "reserve", label: "Reserve opened" }, { key: "reserved", label: "Reserved" },
];
const GROUPS: [string, string][] = [["hanger", "Hanger"], ["meta", "Meta"], ["direct", "Direct"], ["other", "Other"]];

function Table({ title, rows }: { title: string; rows: Row[] }) {
  const by = Object.fromEntries(rows.map(r => [r.grp, r]));
  const total = (key: keyof Omit<Row, "grp">) => rows.reduce((n, r) => n + (r[key] ?? 0), 0);
  return (
    <div className="min-w-0 overflow-x-auto">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <table className="w-full text-sm tabular-nums">
        <thead><tr className="text-left text-[11px] text-muted-foreground"><th className="py-1 pr-2 font-medium">Source</th>{STAGES.map(s => <th key={s.key} className="px-1 py-1 text-right font-medium">{s.label}</th>)}</tr></thead>
        <tbody>
          {GROUPS.map(([key, label]) => <tr key={key} className="border-t border-border"><td className="py-1 pr-2">{label}</td>{STAGES.map(s => <td key={s.key} className="px-1 py-1 text-right">{by[key]?.[s.key] ?? 0}</td>)}</tr>)}
          <tr className="border-t border-border font-semibold"><td className="py-1 pr-2">All</td>{STAGES.map(s => <td key={s.key} className="px-1 py-1 text-right">{total(s.key)}</td>)}</tr>
        </tbody>
      </table>
    </div>
  );
}

/** /founding funnel by source for today and the last 7 days: visits that reached each step, tests and bots excluded. */
export default function FunnelBySourceCard() {
  const q = useQuery({
    queryKey: ["admin-founding-funnel-by-source"],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_founding_funnel" as never);
      if (error) throw error;
      return data as unknown as Report;
    },
  });
  return (
    <section className="rounded-lg border border-border bg-card p-5 text-foreground" data-testid="admin-funnel-by-source">
      <h2 className="text-lg font-semibold">Funnel today / 7 days · by source</h2>
      <p className="mt-1 text-sm text-muted-foreground">Visits that reached each step. Tests and bots are excluded.</p>
      {q.isError && <p className="mt-3 text-sm text-destructive">Couldn't load the funnel.</p>}
      {!q.data && !q.isError && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
      {q.data && <div className="mt-4 grid gap-6 lg:grid-cols-2"><Table title="Today" rows={q.data.today} /><Table title="Last 7 days" rows={q.data.week} /></div>}
    </section>
  );
}
