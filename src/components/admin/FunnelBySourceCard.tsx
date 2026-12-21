import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type Row = {
  grp: string; zip: number; services: number; sizes: number; price: number; reserve: number; reserved: number;
  services_dwell_s?: number | null; sizes_dwell_s?: number | null; repeated_tap?: number; defaults_accepted?: number; autosize_used?: number;
  size_reselect?: number; bath_bump?: number; sizes_exit?: number; quote_path_shown?: number;
};
type Report = { today: Row[]; week: Row[]; all_today?: Row | null; all_week?: Row | null };
type Key = keyof Omit<Row, "grp">;
const STAGES: { key: Key; label: string }[] = [
  { key: "zip", label: "ZIP" }, { key: "services", label: "Services" }, { key: "sizes", label: "Sizes" },
  { key: "price", label: "Price" }, { key: "reserve", label: "Reserve opened" }, { key: "reserved", label: "Reserved" },
];
/** Services → Size → Price hesitation: typical seconds on each step, and visits that showed each signal. */
const SIGNALS: { key: Key; label: string; seconds?: boolean }[] = [
  { key: "services_dwell_s", label: "Time on Services", seconds: true }, { key: "sizes_dwell_s", label: "Time on Sizes", seconds: true },
  { key: "repeated_tap", label: "Repeated taps" }, { key: "defaults_accepted", label: "Kept pre-filled" }, { key: "autosize_used", label: "Sized by address" },
];
/** Size step: visits that changed a size twice or more, had bathrooms move the size, left from the step, or saw the large-home "From" price. */
const SIZE_SIGNALS: { key: Key; label: string }[] = [
  { key: "size_reselect", label: "Changed size 2+ times" }, { key: "bath_bump", label: "Bathrooms moved the size" },
  { key: "sizes_exit", label: "Left at Size" }, { key: "quote_path_shown", label: "Large home price shown" },
];
const GROUPS: [string, string][] = [["hanger", "Hanger"], ["meta", "Meta"], ["direct", "Direct"], ["other", "Other"]];
export const funnelCell = (value: number | null | undefined, seconds?: boolean) => seconds ? (value == null ? "–" : `${value}s`) : String(value ?? 0);

function Table({ title, rows, all, columns }: { title: string; rows: Row[]; all?: Row | null; columns: { key: Key; label: string; seconds?: boolean }[] }) {
  const by = Object.fromEntries(rows.map(r => [r.grp, r]));
  const total = (key: Key) => all ? all[key] : rows.reduce((n, r) => n + (Number(r[key]) || 0), 0);
  return (
    <div className="min-w-0 overflow-x-auto">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <table className="w-full text-sm tabular-nums">
        <thead><tr className="text-left text-[11px] text-muted-foreground"><th className="py-1 pr-2 font-medium">Source</th>{columns.map(s => <th key={s.key} className="px-1 py-1 text-right font-medium">{s.label}</th>)}</tr></thead>
        <tbody>
          {GROUPS.map(([key, label]) => <tr key={key} className="border-t border-border"><td className="py-1 pr-2">{label}</td>{columns.map(s => <td key={s.key} className="px-1 py-1 text-right">{funnelCell(by[key]?.[s.key], s.seconds)}</td>)}</tr>)}
          <tr className="border-t border-border font-semibold"><td className="py-1 pr-2">All</td>{columns.map(s => <td key={s.key} className="px-1 py-1 text-right">{funnelCell(s.seconds && !all ? null : total(s.key), s.seconds)}</td>)}</tr>
        </tbody>
      </table>
    </div>
  );
}

/** /founding funnel by source for today and the last 7 days: visits that reached each step, tests and bots excluded. */
export default function FunnelBySourceCard() {
  const q = useQuery({
    queryKey: ["admin-founding-funnel-by-source"],
    refetchInterval: 300_000,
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
      {q.data && <>
        <div className="mt-4 grid gap-6 lg:grid-cols-2"><Table title="Today" rows={q.data.today} all={q.data.all_today} columns={STAGES} /><Table title="Last 7 days" rows={q.data.week} all={q.data.all_week} columns={STAGES} /></div>
        <h3 className="mt-6 text-sm font-semibold" data-testid="admin-funnel-signals">Services → Size → Price · where visitors hesitate</h3>
        <p className="mt-1 text-sm text-muted-foreground">Time is the typical (median) seconds on the step. The other columns count visits. Recorded from Dec 9, 2026.</p>
        <div className="mt-3 grid gap-6 lg:grid-cols-2"><Table title="Today" rows={q.data.today} all={q.data.all_today} columns={SIGNALS} /><Table title="Last 7 days" rows={q.data.week} all={q.data.all_week} columns={SIGNALS} /></div>
        <h3 className="mt-6 text-sm font-semibold" data-testid="admin-funnel-size-signals">Size step · what visitors did</h3>
        <p className="mt-1 text-sm text-muted-foreground">Each column counts visits. "Left at Size" counts visits that left from the Size step and never reached the price.</p>
        <div className="mt-3 grid gap-6 lg:grid-cols-2"><Table title="Today" rows={q.data.today} all={q.data.all_today} columns={SIZE_SIGNALS} /><Table title="Last 7 days" rows={q.data.week} all={q.data.all_week} columns={SIZE_SIGNALS} /></div>
      </>}
    </section>
  );
}
