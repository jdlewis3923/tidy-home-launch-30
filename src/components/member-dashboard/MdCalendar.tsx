/**
 * Member calendar (owner mockups, Jan 2 2027): real visits only, month navigation + Today, every service at once,
 * completed / upcoming / moved / skipped / canceled states, several services on one day, and an appointment sheet
 * (bottom sheet on phones) with details, the visit report, and move/skip through the existing server policies.
 */
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { addDays, schedError } from '@/lib/scheduling';
import { Icon } from './MdParts';
import { localISO, type MdVisit } from './md-model';
import { logAccountEvent } from '@/components/member-center/mc-data';

type L = (en: string, es: string) => string;
const SVC_EN = { cleaning: 'Home cleaning', lawn: 'Lawn care', detailing: 'Car care' } as const;
const SVC_ES = { cleaning: 'Limpieza del hogar', lawn: 'Cuidado de la grama', detailing: 'Cuidado del carro' } as const;
export const svcLabel = (v: Pick<MdVisit, 'service' | 'carWash'>, es: boolean) => (v.carWash ? (es ? 'Lavado de carro' : 'Car wash') : (es ? SVC_ES : SVC_EN)[v.service]);
export const windowLabel = (w: string | null, es: boolean) => (w && w.trim() ? w.replace(/:00(?=\s?[AP]M)/g, '').replace(/\s+/g, ' ') : es ? 'Horario confirmado antes de tu visita' : 'Window confirmed before your visit');
export const statusLabel = (s: MdVisit['status'], es: boolean) => (es ? { scheduled: 'Programada', complete: 'Completada', skipped: 'Omitida', canceled: 'Cancelada', rescheduled: 'Reprogramada' } : { scheduled: 'Scheduled', complete: 'Completed', skipped: 'Skipped', canceled: 'Canceled', rescheduled: 'Rescheduled' })[s];

export default function MdCalendar({ visits, es, today, onChanged, initialMonth }: { visits: MdVisit[]; es: boolean; today: string; onChanged: () => void; initialMonth?: string }) {
  const t: L = (en, sp) => (es ? sp : en);
  const loc = es ? 'es-US' : 'en-US';
  const start = initialMonth ?? today;
  const [month, setMonth] = useState(() => new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, 1));
  const [dir, setDir] = useState<0 | 1 | -1>(0);
  const [open, setOpen] = useState<string | null>(null);
  const byDay = useMemo(() => { const m = new Map<string, MdVisit[]>(); for (const v of visits) m.set(v.date, [...(m.get(v.date) ?? []), v]); return m; }, [visits]);
  const first = new Date(month); first.setDate(1 - first.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(first); d.setDate(first.getDate() + i); return d; });
  const rows = cells[35].getMonth() !== month.getMonth() ? cells.slice(0, 35) : cells;
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2027, 0, 3 + i).toLocaleDateString(loc, { weekday: 'short' }).replace('.', '').toUpperCase());
  const title = month.toLocaleDateString(loc, { month: 'long', year: 'numeric' }).replace(' de ', ' ').toUpperCase();
  const go = (d: 1 | -1) => { setDir(d); setMonth((m) => new Date(m.getFullYear(), m.getMonth() + d, 1)); };
  const isThisMonth = month.getFullYear() === new Date().getFullYear() && month.getMonth() === new Date().getMonth();
  const inMonth = (iso: string) => Number(iso.slice(0, 4)) === month.getFullYear() && Number(iso.slice(5, 7)) - 1 === month.getMonth();
  const shownStates = new Set(visits.filter((v) => inMonth(v.date)).map((v) => v.status));
  return (
    <section className="md-card md-cal" aria-label={t('Calendar', 'Calendario')}>
      <div className="md-cal-head">
        <h2 aria-live="polite">{title}</h2>
        <div className="md-cal-nav">
          {!isThisMonth && <button type="button" className="md-cal-today" onClick={() => { const d = new Date(); setDir(d > month ? 1 : -1); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>{t('Today', 'Hoy')}</button>}
          <button type="button" onClick={() => go(-1)} aria-label={t('Previous month', 'Mes anterior')}><Icon.arrowL /></button>
          <button type="button" onClick={() => go(1)} aria-label={t('Next month', 'Mes siguiente')}><Icon.arrowR /></button>
        </div>
      </div>
      <div className="md-cal-wd" aria-hidden="true">{weekdays.map((w) => <span key={w}>{w}</span>)}</div>
      <div key={`${month.getFullYear()}-${month.getMonth()}`} className={`md-cal-grid ${dir === 1 ? 'in-next' : dir === -1 ? 'in-prev' : ''}`} role="grid">
        {rows.map((d) => {
          const iso = localISO(d); const ev = byDay.get(iso) ?? []; const out = d.getMonth() !== month.getMonth();
          const on = ev.filter((v) => v.status === 'scheduled' || v.status === 'rescheduled');
          const done = ev.filter((v) => v.status === 'complete');
          const state = out && !ev.length ? 'out' : iso === today ? 'today' : on.length ? 'up' : done.length ? 'done' : ev.some((v) => v.status === 'skipped') ? 'skip' : ev.some((v) => v.status === 'canceled') ? 'cancel' : '';
          const label = `${d.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' })}${ev.length ? ' · ' + ev.map((v) => `${svcLabel(v, es)} ${statusLabel(v.status, es)}`).join(', ') : ''}`;
          const content = <>
            <b>{d.getDate()}</b>
            {state === 'done' && <span className="md-cal-check"><Icon.check /></span>}
            {(on.length > 0 || (state === 'today' && ev.length > 0)) && <span className="md-cal-dots">{(on.length ? on : ev).slice(0, 3).map((v) => <i key={v.id} className={v.status === 'rescheduled' ? 'moved' : ''} />)}</span>}
          </>;
          return ev.length
            ? <button key={iso} type="button" className={`md-day ${state} ${out ? 'outm' : ''}`} onClick={() => setOpen(iso)} aria-label={label} aria-haspopup="dialog">{content}</button>
            : <span key={iso} className={`md-day ${state}`} aria-label={label}>{content}</span>;
        })}
      </div>
      <div className="md-cal-legend">
        <span><i className="done" />{t('Completed', 'Completada')}</span>
        <span><i className="up" />{t('Upcoming', 'Próxima')}</span>
        <span><i className="today" />{t('Today', 'Hoy')}</span>
        {shownStates.has('rescheduled') && <span><i className="moved" />{t('Rescheduled', 'Reprogramada')}</span>}
        {shownStates.has('skipped') && <span><i className="skip" />{t('Skipped', 'Omitida')}</span>}
        {shownStates.has('canceled') && <span><i className="cancel" />{t('Canceled', 'Cancelada')}</span>}
      </div>
      {open && <VisitSheet date={open} visits={byDay.get(open) ?? []} es={es} today={today} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); onChanged(); }} />}
    </section>
  );
}

/** Appointment details for one day: every visit on it, the report when complete, move/skip when the policy allows. */
export function VisitSheet({ date, visits, es, today, onClose, onChanged }: { date: string; visits: MdVisit[]; es: boolean; today: string; onClose: () => void; onChanged: () => void }) {
  const t: L = (en, sp) => (es ? sp : en);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key); ref.current?.focus();
    const body = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = body; };
  }, [onClose]);
  const d = new Date(`${date}T12:00:00`);
  return createPortal(
    <div className="md-sheet-root" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md-sheet" role="dialog" aria-modal="true" aria-label={d.toLocaleDateString(es ? 'es-US' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })} tabIndex={-1} ref={ref}>
        <div className="md-sheet-grab" aria-hidden="true" />
        <div className="md-sheet-head">
          <div><p className="md-eyebrow">{d.toLocaleDateString(es ? 'es-US' : 'en-US', { weekday: 'long' })}</p><h2>{d.toLocaleDateString(es ? 'es-US' : 'en-US', { month: 'long', day: 'numeric' })}</h2></div>
          <button type="button" className="md-sheet-x" onClick={onClose} aria-label={t('Close', 'Cerrar')}><Icon.x /></button>
        </div>
        {visits.map((v) => <VisitRow key={v.id} v={v} es={es} today={today} onChanged={onChanged} />)}
      </div>
    </div>,
    document.body,
  );
}

function VisitRow({ v, es, today, onChanged }: { v: MdVisit; es: boolean; today: string; onChanged: () => void }) {
  const t: L = (en, sp) => (es ? sp : en);
  const [mode, setMode] = useState<'' | 'move' | 'skip'>('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const upcoming = (v.status === 'scheduled' || v.status === 'rescheduled') && v.date >= today;
  const readErr = async (error: unknown, data: unknown) => {
    const ctx = (error as { context?: Response } | null)?.context;
    let body: Record<string, unknown> | null = (data as Record<string, unknown>) ?? null;
    if (ctx) { try { body = await ctx.json(); } catch { /* keep */ } }
    return String(body?.message ?? body?.error ?? (error as { message?: string })?.message ?? '');
  };
  const move = async () => {
    if (!date || busy) return; setBusy(true); setMsg(null);
    logAccountEvent('schedule_change_requested', v.service, { kind: 'move' });
    const { data, error } = await supabase.functions.invoke('customer-move-visit', { body: { visit_id: v.id, date } });
    setBusy(false);
    if (error || (data as { error?: string } | null)?.error) { setMsg({ ok: false, text: schedError(await readErr(error, data)) }); return; }
    setMsg({ ok: true, text: t('Visit moved. Your calendar is updated.', 'Visita movida. Tu calendario está actualizado.') });
    window.setTimeout(onChanged, 900);
  };
  const skip = async () => {
    if (busy) return; setBusy(true); setMsg(null);
    logAccountEvent('schedule_change_requested', v.service, { kind: 'skip' });
    const { data, error } = await supabase.functions.invoke('customer-skip-visit', { body: { visit_id: v.id } });
    setBusy(false);
    if (error || (data as { ok?: boolean } | null)?.ok === false) { const m = await readErr(error, data); setMsg({ ok: false, text: m || t('We could not skip this visit. Message Customer Care.', 'No pudimos omitir esta visita. Escribe a Atención al Cliente.') }); return; }
    setMsg({ ok: true, text: t('Visit skipped. Any credit shows on your next bill.', 'Visita omitida. Cualquier crédito aparece en tu próxima factura.') });
    window.setTimeout(onChanged, 900);
  };
  return (
    <article className={`md-visit s-${v.status}`}>
      <div className="md-visit-top"><span className={`md-svc-dot ${v.service}`} aria-hidden="true" /><h3>{svcLabel(v, es)}</h3><span className={`md-status s-${v.status}`}>{statusLabel(v.status, es)}</span></div>
      <dl>
        <div><dt>{t('Arrival window', 'Horario de llegada')}</dt><dd>{windowLabel(v.window, es)}</dd></div>
        <div><dt>{t('Your Pro', 'Tu Pro')}</dt><dd>{v.pro ?? t('Shared before your visit', 'Lo compartimos antes de tu visita')}</dd></div>
        {v.status === 'rescheduled' && v.movedFrom && <div><dt>{t('Moved from', 'Movida desde')}</dt><dd>{new Date(`${v.movedFrom}T12:00:00`).toLocaleDateString(es ? 'es-US' : 'en-US', { month: 'short', day: 'numeric' })}</dd></div>}
      </dl>
      {v.status === 'complete' && <Link className="md-btn navy" to={`/dashboard/visit/${v.id}`}>{t('View visit report', 'Ver informe de visita')} <Icon.camera /></Link>}
      {upcoming && !mode && <div className="md-visit-actions">
        <button type="button" className="md-btn yellow" onClick={() => setMode('move')}>{t('Reschedule', 'Reprogramar')}</button>
        <button type="button" className="md-btn ghost" onClick={() => setMode('skip')}>{t('Skip this visit', 'Omitir esta visita')}</button>
      </div>}
      {mode === 'move' && <div className="md-visit-form">
        <label htmlFor={`mv-${v.id}`}>{t('New date (within 7 days, 48 hours\u2019 notice)', 'Nueva fecha (dentro de 7 días, con 48 horas de aviso)')}</label>
        <input id={`mv-${v.id}`} type="date" min={addDays(v.date, -7) < addDays(today, 2) ? addDays(today, 2) : addDays(v.date, -7)} max={addDays(v.date, 7)} value={date} onChange={(e) => setDate(e.target.value)} />
        <p className="md-fine">{t('Days your Pro works are accepted. Billing does not change.', 'Se aceptan los días que trabaja tu Pro. Tu facturación no cambia.')}</p>
        <div className="md-visit-actions"><button type="button" className="md-btn yellow" disabled={!date || busy} onClick={move}>{busy ? t('Moving…', 'Moviendo…') : t('Confirm new date', 'Confirmar nueva fecha')}</button><button type="button" className="md-btn ghost" onClick={() => { setMode(''); setMsg(null); }}>{t('Back', 'Volver')}</button></div>
      </div>}
      {mode === 'skip' && <div className="md-visit-form">
        <p>{t('Skipping needs 48 hours\u2019 notice. A skipped visit is credited on your next bill (up to 2 per service each year).', 'Omitir requiere 48 horas de aviso. La visita omitida se acredita en tu próxima factura (hasta 2 por servicio al año).')}</p>
        <div className="md-visit-actions"><button type="button" className="md-btn yellow" disabled={busy} onClick={skip}>{busy ? t('Skipping…', 'Omitiendo…') : t('Yes, skip it', 'Sí, omitirla')}</button><button type="button" className="md-btn ghost" onClick={() => { setMode(''); setMsg(null); }}>{t('Keep it', 'Mantenerla')}</button></div>
      </div>}
      {msg && <p className={`md-msg ${msg.ok ? 'ok' : 'err'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
    </article>
  );
}
