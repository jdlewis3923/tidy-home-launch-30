import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clock3, User, ArrowUpRight } from 'lucide-react';
import type { DashboardData } from '@/lib/dashboard-data';
import { arrivalWindowLabel } from '@/lib/arrival-windows';
import { useMc, svcName, svcKey, cadenceName, type McModel } from './mc-data';

type Visit = DashboardData['visits'][number];
const localISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
type Filter = 'all' | 'home' | 'lawn' | 'car';

export function McCalendar({ visits, selected, onSelect }: { visits: Visit[]; selected: string; onSelect: (iso: string) => void }) {
  const { es, t } = useMc();
  const today = localISO(new Date());
  const [month, setMonth] = useState(() => { const d = new Date(selected + 'T12:00:00'); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [filter, setFilter] = useState<Filter>('all');
  useEffect(() => { const d = new Date(selected + 'T12:00:00'); setMonth((m) => (m.getMonth() === d.getMonth() && m.getFullYear() === d.getFullYear() ? m : new Date(d.getFullYear(), d.getMonth(), 1))); }, [selected]);
  const shown = useMemo(() => visits.filter((v) => v.status !== 'canceled' && (filter === 'all' || svcKey(v.visit_kind === 'car_wash' ? 'car_wash' : v.service) === filter)), [visits, filter]);
  const byDay = useMemo(() => { const m = new Map<string, Visit[]>(); for (const v of shown) { const k = String(v.visit_date).slice(0, 10); m.set(k, [...(m.get(k) ?? []), v]); } return m; }, [shown]);
  const loc = es ? 'es-US' : 'en-US';
  const start = new Date(month); start.setDate(1 - start.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const trimmed = days[35].getMonth() !== month.getMonth() ? days.slice(0, 35) : days;
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2026, 10, 1 + i).toLocaleDateString(loc, { weekday: 'short' }));
  const inMonth = shown.filter((v) => { const d = new Date(String(v.visit_date).slice(0, 10) + 'T12:00:00'); return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear(); }).length;
  const go = (delta: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  const pills: [Filter, string, string, string][] = [['all', 'All services', 'Todos', ''], ['home', 'Home', 'Casa', ''], ['lawn', 'Lawn', 'Grama', 'lawn'], ['car', 'Car', 'Carro', 'car']];
  return (
    <section className="mc-cal" aria-label={t('Calendar', 'Calendario')}>
      <div className="mc-calhead">
        <h3>{(() => { const l = month.toLocaleDateString(loc, { month: 'long', year: 'numeric' }); return l.charAt(0).toUpperCase() + l.slice(1); })()}</h3>
        <div className="mc-monthnav">
          <button onClick={() => go(-1)} aria-label={t('Previous month', 'Mes anterior')}><ChevronLeft /></button>
          <button className="today" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); onSelect(today); }}>{t('Today', 'Hoy')}</button>
          <button onClick={() => go(1)} aria-label={t('Next month', 'Mes siguiente')}><ChevronRight /></button>
        </div>
      </div>
      <div className="mc-filters" role="group" aria-label={t('Filter by service', 'Filtrar por servicio')}>
        {pills.map(([k, en, esL, dot]) => <button key={k} className={`pill ${filter === k ? 'active' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{k !== 'all' && <i className={`dot ${dot}`} />}{es ? esL : en}</button>)}
      </div>
      <div className="mc-daygrid">
        {weekdays.map((w) => <div key={w} className="wd">{w}</div>)}
        {trimmed.map((d) => {
          const iso = localISO(d); const ev = byDay.get(iso) ?? [];
          const cls = ['day', d.getMonth() !== month.getMonth() ? 'outside' : '', iso === today ? 'today' : '', ev.length ? 'has' : '', iso === selected ? 'chosen' : ''].join(' ');
          return <button key={iso} className={cls} onClick={() => onSelect(iso)} aria-pressed={iso === selected} aria-label={`${d.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' })}${ev.length ? `, ${ev.length} ${t(ev.length > 1 ? 'visits' : 'visit', ev.length > 1 ? 'visitas' : 'visita')}` : ''}`}>
            {d.getDate()}{ev.length > 0 && <span className="ev">{ev.slice(0, 3).map((v, i) => <i key={i} className={svcKey(v.visit_kind === 'car_wash' ? 'car_wash' : v.service)} />)}</span>}
          </button>;
        })}
      </div>
      <div className="mc-calfoot"><p className="mc-key"><i className="dot" />{t('Scheduled visit', 'Visita programada')}</p><p>{inMonth} {t(inMonth === 1 ? 'visit this month' : 'visits this month', inMonth === 1 ? 'visita este mes' : 'visitas este mes')}</p></div>
      <DayVisits visits={byDay.get(selected) ?? []} selected={selected} />
    </section>
  );
}

function DayVisits({ visits, selected }: { visits: Visit[]; selected: string }) {
  const { es, t } = useMc();
  const label = new Date(selected + 'T12:00:00').toLocaleDateString(es ? 'es-US' : 'en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  if (!visits.length) return <p className="mc-note" aria-live="polite">{label}: {t('nothing scheduled.', 'nada programado.')}</p>;
  return <div className="mc-dayvisits" aria-live="polite">{visits.map((v) => (
    <Link key={v.id} to={`/dashboard/visit/${v.id}`} className="mc-dayvisit">
      <i className={`dot ${svcKey(v.service) === 'home' ? '' : svcKey(v.service)}`} />
      <span><strong>{svcName(v.visit_kind === 'car_wash' ? 'car_wash' : v.service, es)}</strong><small>{label} · {arrivalWindowLabel(v.time_window)} · {statusName(v.status, es)}</small></span>
      <ArrowUpRight />
    </Link>))}</div>;
}

export const statusName = (s: string, es: boolean) => (es ? { scheduled: 'Confirmada', complete: 'Completada', skipped: 'Omitida', canceled: 'Cancelada' } : { scheduled: 'Confirmed', complete: 'Completed', skipped: 'Skipped', canceled: 'Canceled' } as Record<string, string>)[s] ?? s;

/** Next visit (confirmed) or the honest pending state before Tidy Customer Care confirms the first day. */
export function McNextCard({ m, onView, onChange }: { m: McModel; onView: () => void; onChange: () => void }) {
  const { es, t } = useMc();
  const v = m.data.nextVisit;
  if (!v) {
    const hasPro = false;
    const steps: [string, string, 'done' | 'active' | ''][] = [
      [t('Booked. Your rate is locked.', 'Reservado. Tu tarifa está asegurada.'), '', 'done'],
      [t('Your Tidy Pro is being assigned', 'Estamos asignando a tu Pro de Tidy'), '', hasPro ? 'done' : 'active'],
      [t('Customer Care texts your confirmed day', 'Atención al cliente te confirma el día por texto'), '', ''],
      [t('First visit + photo report', 'Primera visita + reporte con fotos'), '', ''],
    ];
    return (
      <section className="mc-next" aria-label={t('Your first visit', 'Tu primera visita')}>
        <div className="mc-next-head"><p className="eyebrow">{t('Your first visit', 'Tu primera visita')}</p><span className="mc-status wait"><i className="dot" />{t('Scheduling', 'Programando')}</span></div>
        <div className="mc-pending">
          <h3>{t("We're on it.", 'Ya estamos en eso.')}</h3>
          <p>{t('We schedule first visits in the order members book. Tidy Customer Care will text you your confirmed day.', 'Programamos las primeras visitas en el orden en que los miembros reservan. Atención al cliente te escribirá para confirmar tu día.')}</p>
          <div className="mc-progress" aria-hidden="true">{steps.map((s, i) => <i key={i} className={s[2]} />)}</div>
          <ol className="mc-steps">{steps.map((s, i) => <li key={i} className={s[2]}><b>{s[2] === 'done' ? '✓' : i + 1}</b>{s[0]}</li>)}</ol>
        </div>
        {m.booking && <div className="mc-next-rows" data-testid="mc-booking-rows">
          {m.booking.first_visit_on && <div className="mc-next-row"><Clock3 />{t('First visit', 'Primera visita')} · {new Date(`${m.booking.first_visit_on}T12:00:00`).toLocaleDateString(es ? 'es-US' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })}{m.booking.assigned_window ? ` · ${m.booking.assigned_window}` : ''}</div>}
          {!m.booking.first_visit_on && <div className="mc-next-row"><Clock3 />{t('Your preference', 'Tu preferencia')} · {m.booking.preferred_day && !/no pref/i.test(m.booking.preferred_day) ? (es ? ({ Monday: 'lunes', Tuesday: 'martes', Wednesday: 'miércoles', Thursday: 'jueves', Friday: 'viernes', Saturday: 'sábado' } as Record<string, string>)[m.booking.preferred_day] ?? m.booking.preferred_day : m.booking.preferred_day) : t('Any day', 'Cualquier día')}{m.booking.preferred_time ? ` · ${m.booking.preferred_time === 'afternoon' ? t('afternoons', 'tardes') : t('mornings', 'mañanas')}` : ''}</div>}
          <div className="mc-next-row"><User />{t('$0 charged. Nothing is charged until after your first visit.', '$0 cobrado. No se cobra nada hasta después de tu primera visita.')}</div>
        </div>}
        <div className="mc-next-actions"><Link className="btn" to="/dashboard/home">{t('Add home notes', 'Añadir notas del hogar')} <ArrowUpRight /></Link><Link className="btn ghost" to="/dashboard/care">{t('Customer Care', 'Atención al cliente')} <ArrowUpRight /></Link></div>
      </section>
    );
  }
  const d = new Date(String(v.visit_date).slice(0, 10) + 'T12:00:00');
  const loc = es ? 'es-US' : 'en-US';
  return (
    <section className="mc-next" aria-label={t('Next visit', 'Próxima visita')}>
      <div className="mc-next-head"><p className="eyebrow">{t('Next visit', 'Próxima visita')}</p><span className="mc-status"><i className="dot" />{statusName(v.status, es)}</span></div>
      <div className="mc-next-body">
        <div className="mc-datebox"><div className="date">{String(d.getDate()).padStart(2, '0')}</div><div className="mo">{d.toLocaleDateString(loc, { month: 'short' }).replace('.', '')}</div></div>
        <div><h3>{svcName(v.visit_kind === 'car_wash' ? 'car_wash' : v.service, es)}</h3><p>{d.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' })}<br />{arrivalWindowLabel(v.time_window)}</p></div>
      </div>
      <div className="mc-next-rows">
        {m.cadence && <div className="mc-next-row"><Clock3 />{t('Service frequency', 'Frecuencia')} · {cadenceName(m.cadence, es)}</div>}
        <div className="mc-next-row"><User />{v.crew_name ? `${t('Your Pro', 'Tu Pro')} · ${v.crew_name}` : t('Pro details before arrival', 'Datos del Pro antes de la llegada')}</div>
      </div>
      <div className="mc-next-actions"><button className="btn" onClick={onView}>{t('View visit', 'Ver visita')} <ArrowUpRight /></button><button className="btn ghost" onClick={onChange}>{t('Request a change', 'Solicitar cambio')} <ArrowUpRight /></button></div>
    </section>
  );
}
