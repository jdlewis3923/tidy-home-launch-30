import "@/styles/area-utilities.css";
import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useHasRoleState } from '@/hooks/useHasRole';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { DEFAULT_TRIGGER_CONFIG, type TriggerConfig, type TriggerColor } from '@/lib/hiringTriggers';

type DayRow = { weekday: number; day: string; capacity: number; load: number; saturation_pct: number | null };
type Svc = { service: string; label: string; pro_count: number; undeclared_pros: string[]; capacity: number; paid_members: number; open_reservations: number; waitlist: number; reservations_last_7: number; load: number; saturation_pct: number | null; forecast_load: number; forecast_pct: number | null; color: TriggerColor; next_action: string; by_day: DayRow[] };
type Drop = { id: string; dropped_on: string; zip: string; doors: number; days_since: number; scans: number; scans_top_card: number; scans_bottom_bar: number; reservations: number; scans_per_1000: number | null; reservations_per_1000: number | null };
type Zip = { zip: string; drops: number; doors: number; scans: number; reservations: number; scans_per_1000: number | null; reservations_per_1000: number | null };
type Report = { generated_at: string; config: TriggerConfig; services: Svc[]; drops: Drop[]; by_zip: Zip[]; neighbor_notes?: { scans: number; reservations: number; scans_30d: number; reservations_30d: number } };

const COLOR: Record<TriggerColor, string> = { green: 'bg-emerald-600', yellow: 'bg-yellow-400 text-black', orange: 'bg-orange-500', red: 'bg-red-600' };
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
const num = (n: number | null) => (n === null ? '—' : String(n));

async function load(): Promise<Report> {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const { data, error } = await supabase.functions.invoke('hiring-triggers', { body: { action: 'report' }, signal: ctrl.signal } as never);
    if (error) throw error; if (data?.error) throw new Error(data.error); return data as Report;
  } finally { clearTimeout(t); }
}

export default function AdminHiringTriggers() {
  const { hasRole, isLoading } = useHasRoleState('admin');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['hiring-triggers'], queryFn: load, enabled: hasRole, retry: false });
  const [cfg, setCfg] = useState<TriggerConfig | null>(null);
  const [drop, setDrop] = useState({ dropped_on: new Date().toISOString().slice(0, 10), zip: '33156', quantity: '' });
  const saveCfg = useMutation({
    mutationFn: async (v: TriggerConfig) => { const { error } = await supabase.from('app_settings').upsert({ key: 'hiring_trigger_config', value: v as never }, { onConflict: 'key' }); if (error) throw error; },
    onSuccess: () => { toast.success('Saved'); setCfg(null); qc.invalidateQueries({ queryKey: ['hiring-triggers'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const addDrop = useMutation({
    mutationFn: async () => { const n = Number(drop.quantity); if (!/^\d{5}$/.test(drop.zip) || !n || n < 1) throw new Error('Enter a 5-digit ZIP and doors delivered'); const { error } = await supabase.from('hanger_drop').insert({ dropped_on: drop.dropped_on, zip: drop.zip, quantity: n }); if (error) throw error; },
    onSuccess: () => { toast.success('Drop logged'); setDrop((d) => ({ ...d, quantity: '' })); qc.invalidateQueries({ queryKey: ['hiring-triggers'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (isLoading) return <main className="admin-page p-6">Loading…</main>;
  if (!hasRole) return <Navigate to="/login" replace />;
  const r = q.data; const c = cfg ?? r?.config ?? DEFAULT_TRIGGER_CONFIG;
  const field = (k: keyof TriggerConfig, label: string) => (
    <label className="flex flex-col gap-1 text-sm">{label}<Input type="number" min={1} value={c[k]} onChange={(e) => setCfg({ ...c, [k]: Number(e.target.value) })} /></label>
  );
  return (
    <main className="admin-page mx-auto max-w-5xl px-4 py-6 text-foreground">
      <Helmet><title>Hiring triggers · Tidy admin</title></Helmet>
      <Link to="/admin/command" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />Command</Link>
      <div className="mb-2 flex items-center justify-between gap-2"><h1 className="text-2xl font-semibold">Hiring triggers</h1><Button variant="outline" size="sm" onClick={() => q.refetch()}><RefreshCw className="mr-1 h-4 w-4" />Refresh</Button></div>
      <p className="mb-6 text-sm text-muted-foreground">Hiring takes about 26 days, so colours use a 26-day forecast. Yellow ≥ 60% · Orange ≥ 85% · Red when any day is full today.</p>
      {q.isLoading && <p>Loading…</p>}
      {q.isError && <p className="rounded border border-destructive p-3 text-destructive">Couldn't load: {(q.error as Error).message}</p>}
      {r && <>
        <section className="mb-8 overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-muted-foreground"><tr>{['Service', 'Pros', 'Capacity', 'Load', 'Saturation', '26-day forecast', 'Trigger', 'Next action'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead>
            <tbody>{r.services.map((s) => (
              <tr key={s.service} className="border-t border-border align-top">
                <td className="p-3 font-medium capitalize">{s.label}</td>
                <td className="p-3">{s.pro_count}{s.undeclared_pros.length > 0 && <div className="text-xs text-orange-600">No days declared: {s.undeclared_pros.join(', ')}</div>}</td>
                <td className="p-3">{num(s.capacity)}</td>
                <td className="p-3">{num(s.load)}<div className="text-xs text-muted-foreground">{s.paid_members} paid · {s.open_reservations} reserved · {s.waitlist} waitlist</div></td>
                <td className="p-3">{pct(s.saturation_pct)}</td>
                <td className="p-3">{pct(s.forecast_pct)}<div className="text-xs text-muted-foreground">{s.reservations_last_7} reservations last 7 days</div></td>
                <td className="p-3"><span data-testid={`trigger-${s.service}`} className={`rounded px-2 py-1 text-xs font-semibold uppercase text-white ${COLOR[s.color]}`}>{s.color}</span></td>
                <td className="p-3">{s.next_action}</td>
              </tr>))}</tbody>
          </table>
        </section>
        <section className="mb-8"><h2 className="mb-3 text-lg font-semibold">By day of week</h2>
          <div className="grid gap-4 md:grid-cols-3">{r.services.map((s) => (
            <div key={s.service} className="rounded-lg border border-border bg-card p-3"><h3 className="mb-2 font-medium capitalize">{s.label}</h3>
              <table className="w-full text-sm"><tbody>{s.by_day.map((d) => <tr key={d.weekday} className={(d.saturation_pct ?? 0) >= 100 && d.load > 0 ? 'text-red-600 font-semibold' : ''}><td>{d.day}</td><td className="text-right">{num(d.load)} / {num(d.capacity)}</td><td className="w-16 text-right">{d.capacity > 0 ? pct(d.saturation_pct) : d.load > 0 ? 'no Pro' : '—'}</td></tr>)}</tbody></table>
            </div>))}</div>
        </section>
        <section className="mb-8 rounded-lg border border-border bg-card p-4"><h2 className="mb-3 text-lg font-semibold">Hanger response</h2>
          <form className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); addDrop.mutate(); }}>
            <label className="flex flex-col gap-1 text-sm">Date<Input type="date" value={drop.dropped_on} onChange={(e) => setDrop({ ...drop, dropped_on: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-sm">ZIP<Input inputMode="numeric" maxLength={5} value={drop.zip} onChange={(e) => setDrop({ ...drop, zip: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-sm">Doors delivered<Input type="number" min={1} value={drop.quantity} onChange={(e) => setDrop({ ...drop, quantity: e.target.value })} /></label>
            <Button type="submit" className="self-end" disabled={addDrop.isPending}>Log drop</Button>
          </form>
          {r.drops.length === 0 ? <p className="text-sm text-muted-foreground">No drops logged yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-muted-foreground"><tr>{['Date', 'ZIP', 'Doors', 'Scans (top card / bottom bar)', 'Scans per 1,000', 'Reservations', 'Res. per 1,000'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>{r.drops.map((d) => <tr key={d.id} className="border-t border-border"><td className="p-2">{d.dropped_on}</td><td className="p-2">{d.zip}</td><td className="p-2">{d.doors}</td><td className="p-2">{d.scans} ({d.scans_top_card} / {d.scans_bottom_bar})</td><td className="p-2">{num(d.scans_per_1000)}</td><td className="p-2">{d.reservations}</td><td className="p-2">{num(d.reservations_per_1000)}</td></tr>)}</tbody>
          </table>
          <h3 className="mb-2 mt-4 font-medium">Per ZIP</h3>
          <table className="w-full text-sm"><tbody>{r.by_zip.map((z) => <tr key={z.zip} className="border-t border-border"><td className="p-2">{z.zip}</td><td className="p-2">{z.drops} drops · {z.doors} doors</td><td className="p-2">{num(z.scans_per_1000)} scans / 1,000</td><td className="p-2">{num(z.reservations_per_1000)} reservations / 1,000</td></tr>)}</tbody></table></div>}
          <p className="mt-2 text-xs text-muted-foreground">Counts the 21 days after each drop. Top card = hanger-foot, bottom bar = hanger-front.</p>
        </section>
        <section className="mb-8 rounded-lg border border-border bg-card p-4"><h2 className="mb-1 text-lg font-semibold">Neighbor notes</h2>
          <p className="mb-2 text-xs text-muted-foreground">Pro sticky notes on the 5 nearest homes (src=neighbor). Separate from hangers.</p>
          <p className="text-sm">{r.neighbor_notes?.scans ?? 0} scans · {r.neighbor_notes?.reservations ?? 0} reservations <span className="text-muted-foreground">(last 30 days: {r.neighbor_notes?.scans_30d ?? 0} / {r.neighbor_notes?.reservations_30d ?? 0})</span></p>
        </section>
        <section className="rounded-lg border border-border bg-card p-4"><h2 className="mb-3 text-lg font-semibold">Capacity settings</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{field('cleaning_homes_per_pro', 'Cleaning homes per Pro')}{field('cleaning_windows_per_day', 'Cleaning windows per day')}{field('lawn_visits_per_day', 'Lawn visits per day')}{field('car_visits_per_day', 'Car visits per day')}</div>
          <Button className="mt-3" disabled={!cfg || saveCfg.isPending} onClick={() => cfg && saveCfg.mutate(cfg)}>Save settings</Button>
        </section>
      </>}
    </main>
  );
}
