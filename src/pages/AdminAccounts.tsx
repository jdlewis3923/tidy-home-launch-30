/** /admin/accounts — booking → account → expansion funnel (owner brief Jan 1 2027). Real customers only (admin_account_metrics). */
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useHasRoleState } from '@/hooks/useHasRole';

type M = Record<string, number | null>;
const ROWS: [string, string, (v: number | null) => string][] = [
  ['bookings', 'Successful bookings', (v) => String(v ?? 0)],
  ['invitations_sent', 'Account invitations delivered', (v) => String(v ?? 0)],
  ['invitations_failed', 'Invitations that failed to send', (v) => String(v ?? 0)],
  ['accounts_activated', 'Accounts activated', (v) => String(v ?? 0)],
  ['first_dashboard_logins', 'First dashboard logins', (v) => String(v ?? 0)],
  ['additional_service_viewed', 'Members who viewed another service', (v) => String(v ?? 0)],
  ['additional_service_added', 'Members who added a service', (v) => String(v ?? 0)],
  ['expansion_conversion_rate', 'Service expansion conversion', (v) => (v == null ? '—' : `${v}%`)],
  ['households', 'Households (open bookings + active plans)', (v) => String(v ?? 0)],
  ['multi_service_households', 'Households with 2+ services', (v) => String(v ?? 0)],
  ['revenue_per_household_cents', 'Revenue per household (monthly)', (v) => `$${((v ?? 0) / 100).toFixed(0)}`],
  ['service_changes', 'Service changes', (v) => String(v ?? 0)],
  ['cancellations', 'Cancellations', (v) => String(v ?? 0)],
];

export default function AdminAccounts() {
  const { hasRole, isLoading } = useHasRoleState('admin');
  const [days, setDays] = useState(90);
  const [m, setM] = useState<M | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!hasRole) return;
    void supabase.rpc('admin_account_metrics' as never, { _days: days } as never).then(({ data, error: e }) => { setM((data as M) ?? null); setError(e?.message ?? ''); });
  }, [hasRole, days]);
  if (isLoading) return <main className="admin-page p-8">Loading…</main>;
  if (!hasRole) return <Navigate to="/login" replace />;
  return <main className="admin-page p-6">
    <h1 className="text-3xl font-semibold">Accounts &amp; expansion</h1>
    <p className="mt-2 text-muted-foreground">Booking → account → dashboard → added service. Test bookings and internal devices are excluded.</p>
    <div className="mt-4 flex gap-2">{[30, 90, 365].map((d) => <button key={d} type="button" onClick={() => setDays(d)} className={`rounded-md border px-3 py-1 text-sm ${d === days ? 'bg-primary text-primary-foreground' : 'bg-card'}`}>{d} days</button>)}</div>
    {error && <p role="alert" className="mt-4 text-destructive">Could not load: {error}</p>}
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {ROWS.map(([k, label, fmt]) => <article key={k} className="rounded-lg border border-border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{m ? fmt(m[k] ?? null) : '…'}</p></article>)}
    </div>
  </main>;
}
