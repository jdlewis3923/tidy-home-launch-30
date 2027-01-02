import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarClock, Pause, Plus, XCircle } from 'lucide-react';
import MemberCenterShell, { type McView } from './MemberCenterShell';
import { useMemberCenter, useMc, money, cadenceName, svcName, logAccountEvent, type McModel } from './mc-data';
import { supabase } from '@/integrations/supabase/client';
import { addServiceLink, storeMemberPrefill, type BookedLine } from '@/lib/memberAdd';
import { McPageHero, McServiceTiles, McBundle } from './McBlocks';
import { extrasFor } from './mc-extras';

/** Existing paid-member tools (billing portal, add-ons, plan changes) inside the Customer Center frame. */
export function McPaidWrap({ view, titleEn, titleEs, subtitle, children }: { view: McView; titleEn: string; titleEs: string; subtitle?: ReactNode; children: ReactNode }) {
  const m = useMemberCenter();
  const { t } = useMc();
  return (
    <MemberCenterShell view={view} crumbEn={titleEn} crumbEs={titleEs} initials={m.data.initials} founding={m.founding}>
      <McPageHero eyebrowEn="Your membership" eyebrowEs="Tu membresía" titleEn={titleEn} titleEs={titleEs} />
      {subtitle && <p className="mc-note" style={{ fontSize: 12 }}>{subtitle}</p>}
      <div className="mc-page checkout-premium">{children}</div>
      {view === 'services' && <><div className="mc-title"><h2>{t('Your services.', 'Tus servicios.')}</h2></div><McServiceTiles m={m} /><McBundle m={m} /></>}
    </MemberCenterShell>
  );
}

/** Billing before a paid plan exists (founding/reserved members): honest $0-until-first-visit state. */
export function McBillingPending() {
  const m = useMemberCenter();
  const { es, t } = useMc();
  const lines = m.founding?.lines ?? [];
  return (
    <MemberCenterShell view="billing" crumbEn="Billing" crumbEs="Facturación" initials={m.data.initials} founding={m.founding}>
      <McPageHero eyebrowEn="Your membership" eyebrowEs="Tu membresía" titleEn="Your billing." titleEs="Tu facturación." subEn="One membership. One clear monthly bill." subEs="Una membresía. Una factura mensual clara." />
      <div className="mc-grid2">
        <section className="mc-navyblock" style={{ marginTop: 0 }}>
          <p className="eyebrow">{t('Current membership', 'Membresía actual')}</p>
          {m.monthlyCents > 0 ? <h2 style={{ fontSize: 54, marginTop: 8 }}>{money(m.monthlyCents)}<span style={{ fontSize: 16 }}>{t('/mo', '/mes')}</span></h2> : <h2 style={{ marginTop: 8 }}>{t('No plan yet.', 'Aún no hay plan.')}</h2>}
          <p>{lines.map((l) => [svcName(l.service ?? '', es), l.size ? `${t('Size', 'Tamaño')} ${l.size}` : '', cadenceName(l.cadence ?? null, es)].filter(Boolean).join(' · ')).join(' + ')}</p>
          <p style={{ marginTop: 14, color: '#ffca0a', fontWeight: 700 }}>{t('$0 charged so far · Pay after your first visit', '$0 cobrado hasta ahora · Pagas después de tu primera visita')}</p>
        </section>
        <section className="mc-panel"><p className="eyebrow">{t('Payment details', 'Datos de pago')}</p><h3>{t('Payment method.', 'Método de pago.')}</h3>
          <p>{t("No card on file yet. You'll be asked to confirm a card 48 hours before your first visit, and nothing is charged until after it.", 'Aún no hay tarjeta registrada. Te pediremos confirmar una tarjeta 48 horas antes de tu primera visita, y no se cobra nada hasta después.')}</p></section>
      </div>
      {lines.length > 0 && <section className="mc-page"><h2>{t('Plan breakdown.', 'Detalle del plan.')}</h2>
        {lines.map((l, i) => <div key={i} className="mc-line"><span>{svcName(l.service ?? '', es)}{l.size ? ` · ${t('Size', 'Tamaño')} ${l.size}` : ''} · {cadenceName(l.cadence ?? null, es)}</span><b>{money(l.monthly_cents ?? 0)}</b></div>)}
        <div className="mc-line" style={{ borderBottom: 0 }}><b>{t('Membership total', 'Total de la membresía')}</b><b>{money(m.monthlyCents)}{t('/mo', '/mes')}</b></div></section>}
      <div className="mc-grid2">
        <section className="mc-panel"><p className="eyebrow">{t('Payments', 'Pagos')}</p><h3>{t('Receipts & payment history.', 'Recibos e historial de pagos.')}</h3><p>{t('No receipts yet. Your first receipt appears here after your first payment is processed.', 'Aún no hay recibos. Tu primer recibo aparecerá aquí después de procesar tu primer pago.')}</p></section>
        <section className="mc-panel"><p className="eyebrow">{t('Membership', 'Membresía')}</p><h3>{t('Membership options.', 'Opciones de membresía.')}</h3><p>{t('Change, pause or cancel under the applicable policy. Customer Care reviews your effective date and billing before confirming.', 'Cambia, pausa o cancela según la política aplicable. Atención al cliente revisa la fecha y la facturación antes de confirmar.')}</p><Link className="btn dark" to="/dashboard/care">{t('Manage membership', 'Administrar membresía')} <ArrowUpRight /></Link></section>
      </div>
    </MemberCenterShell>
  );
}

/** My services before a paid plan exists. */
export function McServicesPending() {
  const m = useMemberCenter();
  const { t } = useMc();
  return (
    <MemberCenterShell view="services" crumbEn="My services" crumbEs="Mis servicios" initials={m.data.initials} founding={m.founding}>
      <McPageHero eyebrowEn="Your membership" eyebrowEs="Tu membresía" titleEn="Your services." titleEs="Tus servicios." subEn="One membership. Your home, lawn and car." subEs="Una membresía. Tu casa, tu grama y tu carro." />
      <div style={{ marginTop: 12 }}><McServiceTiles m={m} /></div>
      <McBundle m={m} />
      <ManagePlan m={m} />
      <section className="mc-callout"><p className="eyebrow">{t('More ways to Tidy', 'Más formas de Tidy')}</p><h2>{t(`${extrasFor(m.cleaningSize).length} extras and upgrades.`, `${extrasFor(m.cleaningSize).length} extras y mejoras.`)}</h2><p>{t('Add extras to a confirmed visit. Your final price is confirmed before anything is added.', 'Añade extras a una visita confirmada. Tu precio final se confirma antes de añadir algo.')}</p><Link className="btn dark" to="/dashboard/extras">{t('Explore extras', 'Explorar extras')} <ArrowUpRight /></Link></section>
    </MemberCenterShell>
  );
}

function ManagePlan({ m }: { m: McModel }) {
  const { t, es } = useMc();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'' | 'canceled' | 'error'>('');
  const b = m.booking;
  // Booked, not yet paid: the member changes size or frequency through the same price flow (canon prices), details prefilled.
  const editHref = b && m.zip ? addServiceLink({ zip: m.zip, services: [...m.activeServices], lines: (b.lines ?? []) as BookedLine[], cleaning_selected_size: b.cleaning_selected_size, cleaning_bathrooms: b.cleaning_bathrooms }, null) : '/dashboard/care';
  const prefill = () => {
    logAccountEvent('frequency_change_started', null, { from: 'manage_plan', booked: true });
    const p = m.data.profile as { first_name?: string; last_name?: string; phone?: string; address_line1?: string; sms_opt_in?: boolean } | null;
    storeMemberPrefill({ name: [p?.first_name, p?.last_name].filter(Boolean).join(' ') || undefined, email: m.data.email, phone: p?.phone, street: b?.street ?? p?.address_line1, sms: p?.sms_opt_in });
  };
  const cancel = async () => {
    setBusy(true);
    const { data } = await supabase.rpc('cancel_my_reservation' as never, { _reason: 'self_serve_dashboard' } as never);
    setBusy(false); setConfirming(false);
    setDone((data as { ok?: boolean } | null)?.ok ? 'canceled' : 'error');
    if ((data as { ok?: boolean } | null)?.ok) window.setTimeout(() => window.location.assign('/dashboard'), 1500);
  };
  if (b) return (
    <section className="mc-page" data-testid="manage-booking">
      <h2>{t('Manage your booking.', 'Administra tu reserva.')}</h2>
      <div className="mc-grid2" style={{ marginTop: 6 }}>
        <Link className="mc-row" to={editHref} onClick={prefill} data-testid="manage-change-booking"><span className="ic"><CalendarClock /></span><span><strong>{t('Change size or frequency', 'Cambiar tamaño o frecuencia')}</strong><small>{m.cadence ? cadenceName(m.cadence, es) : t('See your new price before you save', 'Mira tu nuevo precio antes de guardar')}</small></span><span className="go">↗</span></Link>
        <Link className="mc-row" to="/dashboard/care" onClick={() => logAccountEvent('schedule_change_requested', null, { from: 'manage_booking' })}><span className="ic"><Pause /></span><span><strong>{t('Request a different day', 'Pedir otro día')}</strong><small>{t('Customer Care confirms your first visit day', 'Atención al cliente confirma el día de tu primera visita')}</small></span><span className="go">↗</span></Link>
        <Link className="mc-row" to="/dashboard/extras"><span className="ic"><Plus /></span><span><strong>{t('Add-ons & upgrades', 'Extras y mejoras')}</strong><small>{t('Added once your first visit is confirmed', 'Se añaden cuando se confirma tu primera visita')}</small></span><span className="go">↗</span></Link>
        <button type="button" className="mc-row" onClick={() => setConfirming(true)} data-testid="manage-cancel-booking"><span className="ic"><XCircle /></span><span><strong>{t('Cancel my booking', 'Cancelar mi reserva')}</strong><small>{t('Nothing has been charged', 'No se ha cobrado nada')}</small></span><span className="go">↗</span></button>
      </div>
      {confirming && <div className="mc-panel" role="alertdialog" aria-label={t('Cancel booking', 'Cancelar reserva')} style={{ marginTop: 10 }}>
        <h3>{t('Cancel your booking?', '¿Cancelar tu reserva?')}</h3>
        <p>{t(`Your ${money(m.monthlyCents)}/mo booking ends today. Nothing has been charged and nothing will be. You can book again anytime at current prices.`, `Tu reserva de ${money(m.monthlyCents)}/mes termina hoy. No se ha cobrado nada y no se cobrará. Puedes reservar de nuevo cuando quieras con los precios vigentes.`)}</p>
        <div className="mc-next-actions"><button type="button" className="btn" disabled={busy} onClick={cancel} data-testid="manage-cancel-confirm">{busy ? t('Canceling…', 'Cancelando…') : t('Yes, cancel my booking', 'Sí, cancelar mi reserva')}</button><button type="button" className="btn ghost" onClick={() => setConfirming(false)}>{t('Keep my booking', 'Mantener mi reserva')}</button></div>
      </div>}
      {done === 'canceled' && <p className="mc-note" role="status">{t('Your booking is canceled.', 'Tu reserva está cancelada.')}</p>}
      {done === 'error' && <p className="mc-note" role="alert">{t('We could not cancel it here. Message Tidy Customer Care and we will do it for you.', 'No pudimos cancelarla aquí. Escribe a Atención al Cliente de Tidy y lo hacemos por ti.')}</p>}
      <p className="mc-note">{t('Changes take effect only after you confirm the updated plan and price.', 'Los cambios aplican solo después de que confirmes el plan y el precio actualizados.')}</p>
    </section>
  );
  return (
    <section className="mc-page">
      <h2>{t('Manage your plan.', 'Administra tu plan.')}</h2>
      <div className="mc-grid2" style={{ marginTop: 6 }}>
        <Link className="mc-row" to="/dashboard/care" onClick={() => logAccountEvent('frequency_change_started', null, { from: 'manage_plan' })}><span className="ic"><CalendarClock /></span><span><strong>{t('Change frequency', 'Cambiar frecuencia')}</strong><small>{m.cadence ? `${cadenceName(m.cadence, es)}` : t('Monthly, every two weeks or weekly', 'Mensual, cada dos semanas o semanal')}</small></span><span className="go">↗</span></Link>
        <Link className="mc-row" to="/dashboard/extras"><span className="ic"><Plus /></span><span><strong>{t('Add-ons & upgrades', 'Extras y mejoras')}</strong><small>{t('Personalize your next visit', 'Personaliza tu próxima visita')}</small></span><span className="go">↗</span></Link>
        <Link className="mc-row" to="/billing"><span className="ic"><Pause /></span><span><strong>{t('Pause your membership', 'Pausar tu membresía')}</strong><small>{t('Review the effect on upcoming visits', 'Revisa el efecto en tus próximas visitas')}</small></span><span className="go">↗</span></Link>
        <Link className="mc-row" to="/billing"><span className="ic"><XCircle /></span><span><strong>{t('Cancel membership', 'Cancelar membresía')}</strong><small>{t('No contract. Review the effective date.', 'Sin contrato. Revisa la fecha efectiva.')}</small></span><span className="go">↗</span></Link>
      </div>
      <p className="mc-note">{t('Changes take effect only after you confirm the updated plan and price.', 'Los cambios aplican solo después de que confirmes el plan y el precio actualizados.')}</p>
    </section>
  );
}
