/**
 * Member dashboard overview (owner mockups, Jan 2 2027 — desktop + mobile, followed exactly).
 * Every value comes from the member's records via useMemberCenter; prices only from the pricing canon
 * (plan lines, FROM). Pending bookings read as pending, never as confirmed visits.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useServiceAvailability } from '@/hooks/useServiceAvailability';
import { addServiceLink, storeMemberPrefill, type BookedLine } from '@/lib/memberAdd';
import { logAccountEvent, money, type McModel } from '@/components/member-center/mc-data';
import kitchen from '@/assets/member-center/mc-kitchen.webp';
import imgHome from '@/assets/member-center/md-home.webp';
import imgLawn from '@/assets/member-center/md-lawn.webp';
import imgCar from '@/assets/member-center/md-car.webp';
import { Icon, Sparkle } from './MdParts';
import MdCalendar, { VisitSheet, svcLabel, windowLabel, statusLabel } from './MdCalendar';
import { FROM, cadenceLabel, greeting, localISO, planDetail, scheduleFacts, toMdVisit, SERVICES, type MdService, type MdVisit, type RawVisit } from './md-model';

type L = (en: string, es: string) => string;

export function useReveal() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>('.md [data-reveal]'));
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('md-in', e.isIntersecting)), { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    els.forEach((el) => { el.classList.add('md-reveal'); io.observe(el); });
    return () => io.disconnect();
  });
}

export default function MdOverview({ m, es }: { m: McModel; es: boolean }) {
  const t: L = (en, sp) => (es ? sp : en);
  const loc = es ? 'es-US' : 'en-US';
  const now = new Date();
  const today = localISO(now);
  const visits = useMemo(() => (m.data.visits as unknown as RawVisit[]).map(toMdVisit).filter(Boolean) as MdVisit[], [m.data.visits]);
  const facts = useMemo(() => scheduleFacts(visits, today), [visits, today]);
  const [sheet, setSheet] = useState<string | null>(null);
  useReveal();
  const refetch = () => m.data.refetch();
  const first = m.data.firstName || '';
  const services = SERVICES.filter((s) => m.activeServices.has(s));
  const count = services.length;
  const booked = !!m.booking && !m.isPaid;
  const monthly = m.monthlyCents;

  return (
    <div className="md-over">
      <section className="md-hello" data-reveal>
        <div>
          <p className="md-eyebrow">{now.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</p>
          <h1><span className="md-h-desk">{greeting(now, es, first, false)}</span><span className="md-h-mob">{greeting(now, es, first, true)}</span><Sparkle className="md-hello-star" size={32} /></h1>
          <p className="md-hello-sub">{t('Your Tidy account', 'Tu cuenta Tidy')}</p>
        </div>
        {count > 0 && <Link to="/billing" className="md-total">
          <span className="md-total-ic"><Icon.card /></span>
          <span><small>{booked ? t(`${count} ${count === 1 ? 'service' : 'services'} booked · monthly total`, `${count} ${count === 1 ? 'servicio reservado' : 'servicios reservados'} · total mensual`) : t(`${count} ${count === 1 ? 'service' : 'services'} · monthly total`, `${count} ${count === 1 ? 'servicio' : 'servicios'} · total mensual`)}</small><b>{money(monthly)}{t('/mo', '/mes')}</b></span>
          <span className="md-total-go"><Icon.arrowR /></span>
        </Link>}
      </section>

      <div className="md-row">
        <NextCard m={m} facts={facts} es={es} t={t} onManage={(d) => setSheet(d)} />
        <LastCard last={facts.last} es={es} t={t} />
        <MdCalendar visits={visits} es={es} today={today} onChanged={refetch} initialMonth={facts.next?.date && facts.next.date.slice(0, 7) !== today.slice(0, 7) && !facts.last ? facts.next.date : undefined} />
      </div>

      <nav className="md-quick md-card" aria-label={t('Quick actions', 'Acciones rápidas')} data-reveal>
        {[['/dashboard/reports', Icon.camera, 'Visit reports', 'Informes de visitas'], ['/dashboard/home', Icon.home, 'Preferences', 'Preferencias'], ['/dashboard/extras', Icon.gift, 'Premium extras', 'Extras premium'], ['/dashboard/care', Icon.chat, 'Customer Care', 'Atención al Cliente']].map(([to, I, en, sp]) => {
          const Ic = I as () => JSX.Element;
          return <Link key={to as string} to={to as string} className="md-q" onClick={() => to === '/dashboard/care' && logAccountEvent('customer_care_opened', null, { from: 'overview' })}><span className="md-q-ic"><Ic /></span><span className="md-q-l">{es ? sp as string : en as string}</span><span className="md-q-go"><Icon.arrowR /></span></Link>;
        })}
      </nav>

      <section className="md-services" aria-labelledby="md-svc-h">
        <div className="md-svc-head" data-reveal>
          <div><h2 id="md-svc-h">{t('Your services.', 'Tus servicios.')}</h2>
            <p><span className="md-h-desk">{t('Your current plan and the other services you can add.', 'Tu plan actual y los otros servicios que puedes añadir.')}</span><span className="md-h-mob">{t('Manage your plan. Add another service.', 'Administra tu plan. Añade otro servicio.')}</span></p></div>
          <Link to="/dashboard/services" className="md-link">{t('Manage all services', 'Administrar servicios')} <Icon.arrowR /></Link>
        </div>
        <div className="md-svc-grid">{SERVICES.map((s, i) => <ServiceCard key={s} svc={s} m={m} es={es} t={t} i={i} />)}</div>
      </section>

      <BundleBanner m={m} es={es} t={t} />

      {count > 0 && <section className="md-card md-member" data-reveal>
        <div><p className="md-eyebrow">{t('Membership', 'Membresía')}</p><b>{money(monthly)}{t('/mo', '/mes')}</b>
          <p>{booked ? t(`${count} ${count === 1 ? 'service' : 'services'} booked · $0 charged so far`, `${count} ${count === 1 ? 'servicio reservado' : 'servicios reservados'} · $0 cobrado`) : t(`${count} active ${count === 1 ? 'service' : 'services'}`, `${count} ${count === 1 ? 'servicio activo' : 'servicios activos'}`)}</p></div>
        <Link to="/billing" className="md-btn ice">{t('View billing', 'Ver facturación')} <Icon.arrowR /></Link>
      </section>}

      {sheet && <VisitSheet date={sheet} visits={visits.filter((v) => v.date === sheet)} es={es} today={today} onClose={() => setSheet(null)} onChanged={() => { setSheet(null); refetch(); }} />}
    </div>
  );
}

function NextCard({ m, facts, es, t, onManage }: { m: McModel; facts: ReturnType<typeof scheduleFacts>; es: boolean; t: L; onManage: (date: string) => void }) {
  const loc = es ? 'es-US' : 'en-US';
  const next = facts.next;
  if (next) {
    const d = new Date(`${next.date}T12:00:00`);
    const names = facts.sameDay.map((v) => svcLabel(v, es)).filter((x, i, a) => a.indexOf(x) === i).join(' + ');
    const cad = cadenceLabel(m.lineOf(next.service)?.cadence ?? m.cadenceOf(next.service), es);
    const moved = facts.sameDay.some((v) => v.status === 'rescheduled');
    return (
      <section className="md-next" data-reveal aria-label={t('Next service', 'Próximo servicio')}>
        <i className="md-diag dk" aria-hidden="true" /><i className="md-diag bl" aria-hidden="true" />
        <div className="md-next-top"><p className="md-eyebrow sky">{t('Next service', 'Próximo servicio')}</p><span className="md-pill">{moved ? t('Rescheduled', 'Reprogramada') : t('Scheduled', 'Programada')}</span></div>
        <div className="md-next-date"><b>{d.getDate()}</b><span><em>{d.toLocaleDateString(loc, { month: 'short' }).replace('.', '').toUpperCase()}</em><small>{d.toLocaleDateString(loc, { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase())}</small></span></div>
        <hr />
        <h3>{names}</h3>
        <p>{windowLabel(next.window, es)}{cad && next.service !== 'detailing' ? <>{'  ·  '}{cad}</> : null}</p>
        <button type="button" className="md-btn yellow" onClick={() => onManage(next.date)}>{t('Manage visit', 'Administrar visita')} <Icon.arrowR /></button>
      </section>
    );
  }
  // Booked, first visit not yet confirmed: honest pending state.
  if (m.booking) {
    const b = m.booking;
    const day = b.preferred_day && !/no pref/i.test(b.preferred_day) ? (es ? ({ Monday: 'lunes', Tuesday: 'martes', Wednesday: 'miércoles', Thursday: 'jueves', Friday: 'viernes', Saturday: 'sábados' } as Record<string, string>)[b.preferred_day] ?? b.preferred_day : `${b.preferred_day}s`) : t('any day', 'cualquier día');
    const when = b.preferred_time === 'afternoon' ? t('afternoons', 'por la tarde') : t('mornings', 'por la mañana');
    const names = SERVICES.filter((s) => m.activeServices.has(s)).map((s) => svcLabel({ service: s, carWash: false }, es)).join(' + ');
    return (
      <section className="md-next pending" data-reveal aria-label={t('First visit', 'Primera visita')}>
        <i className="md-diag dk" aria-hidden="true" /><i className="md-diag bl" aria-hidden="true" />
        <div className="md-next-top"><p className="md-eyebrow sky">{t('First visit', 'Primera visita')}</p><span className="md-pill">{t('Pending', 'Pendiente')}</span></div>
        <div className="md-next-pend"><b>{t('Booked.', 'Reservado.')}</b><small>{t('Customer Care confirms your day.', 'Atención al Cliente confirma tu día.')}</small></div>
        <hr />
        <h3>{names}</h3>
        <p>{t(`Your preference: ${day}, ${when}`, `Tu preferencia: ${day}, ${when}`)}{'  ·  '}{t('$0 charged', '$0 cobrado')}</p>
        <Link to="/dashboard/care" className="md-btn yellow" onClick={() => logAccountEvent('schedule_change_requested', null, { from: 'pending_card' })}>{t('Request a change', 'Pedir un cambio')} <Icon.arrowR /></Link>
      </section>
    );
  }
  const hasPlan = m.hasPlan;
  return (
    <section className="md-next pending" data-reveal aria-label={t('Next service', 'Próximo servicio')}>
      <i className="md-diag dk" aria-hidden="true" /><i className="md-diag bl" aria-hidden="true" />
      <div className="md-next-top"><p className="md-eyebrow sky">{t('Next service', 'Próximo servicio')}</p>{hasPlan && <span className="md-pill">{m.sub?.status === 'paused' ? t('Paused', 'En pausa') : t('Not scheduled', 'Sin programar')}</span>}</div>
      <div className="md-next-pend"><b>{hasPlan ? t('No visit yet.', 'Sin visita aún.') : t('Start here.', 'Empieza aquí.')}</b><small>{hasPlan ? t('Your next visit shows here as soon as it is on the schedule.', 'Tu próxima visita aparece aquí en cuanto esté programada.') : t('See your price for home, lawn or car care.', 'Mira tu precio de casa, grama o carro.')}</small></div>
      <hr />
      <Link to={hasPlan ? '/dashboard/care' : '/founding?src=dashboard'} className="md-btn yellow">{hasPlan ? t('Contact Customer Care', 'Contactar a Atención al Cliente') : t('See my price', 'Ver mi precio')} <Icon.arrowR /></Link>
    </section>
  );
}

function LastCard({ last, es, t }: { last: MdVisit | null; es: boolean; t: L }) {
  const loc = es ? 'es-US' : 'en-US';
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    if (!last) return; let live = true;
    void supabase.functions.invoke('customer-visit-photos', { body: { visit_id: last.id } }).then(({ data }) => {
      const list = ((data as { photos?: { kind: string; url: string | null }[] } | null)?.photos ?? []).filter((p) => p.url);
      const pick = list.find((p) => p.kind === 'after') ?? list[0];
      if (live) setPhoto(pick?.url ?? null);
    });
    return () => { live = false; };
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!last) return (
    <section className="md-card md-last empty" data-reveal aria-label={t('Last service', 'Último servicio')}>
      <div className="md-last-img"><img src={kitchen} alt="" loading="lazy" /></div>
      <div className="md-last-txt"><p className="md-eyebrow">{t('Last service', 'Último servicio')}</p><h2>{t('None yet.', 'Aún no.')}</h2>
        <p>{t('Photos from your Pro appear here after your first visit.', 'Las fotos de tu Pro aparecen aquí después de tu primera visita.')}</p>
        <Link to="/dashboard/reports" className="md-btn navy">{t('Visit reports', 'Informes de visitas')} <Icon.camera /></Link></div>
    </section>
  );
  const d = new Date(`${last.date}T12:00:00`);
  const fallback = last.service === 'lawn' ? imgLawn : last.service === 'detailing' ? imgCar : kitchen;
  return (
    <section className="md-card md-last" data-reveal aria-label={t('Last service', 'Último servicio')}>
      <div className="md-last-img"><img src={photo ?? fallback} alt={photo ? t('Photo from this visit', 'Foto de esta visita') : ''} loading="lazy" />{photo && <span className="md-chip"><Icon.camera />{t('Photos', 'Fotos')}</span>}</div>
      <div className="md-last-txt">
        <p className="md-eyebrow">{t('Last service', 'Último servicio')}</p>
        <h2><span className="md-h-desk">{d.toLocaleDateString(loc, { month: 'short' }).replace('.', '').toUpperCase()} {String(d.getDate()).padStart(2, '0')}.</span><span className="md-h-mob">{d.toLocaleDateString(loc, { month: 'short', day: 'numeric' }).replace('.', '')}</span></h2>
        <p>{svcLabel(last, es)} · {statusLabel('complete', es)}</p>
        <Link to={`/dashboard/visit/${last.id}`} className="md-btn navy"><span className="md-h-desk">{t('View visit report', 'Ver informe de visita')}</span><span className="md-h-mob">{t('View report', 'Ver informe')}</span> <span className="md-h-desk"><Icon.arrowR /></span><span className="md-h-mob"><Icon.camera /></span></Link>
      </div>
    </section>
  );
}

const CARD: Record<MdService, { cls: string; img: string; eyebrowEn: string; eyebrowEs: string; en: string; es: string; explEn: string; explEs: string }> = {
  cleaning: { cls: 'home', img: imgHome, eyebrowEn: 'House cleaning', eyebrowEs: 'Limpieza del hogar', en: 'HOME.', es: 'CASA.', explEn: 'Explore home cleaning', explEs: 'Explorar limpieza' },
  lawn: { cls: 'lawn', img: imgLawn, eyebrowEn: 'Lawn care', eyebrowEs: 'Cuidado de la grama', en: 'LAWN.', es: 'GRAMA.', explEn: 'Explore lawn care', explEs: 'Explorar grama' },
  detailing: { cls: 'car', img: imgCar, eyebrowEn: 'Mobile car care', eyebrowEs: 'Cuidado del carro a domicilio', en: 'CAR.', es: 'CARRO.', explEn: 'Explore car care', explEs: 'Explorar carro' },
};

function ServiceCard({ svc, m, es, t, i }: { svc: MdService; m: McModel; es: boolean; t: L; i: number }) {
  const c = CARD[svc];
  const on = m.activeServices.has(svc);
  const avail = useServiceAvailability().of(svc === 'detailing' ? 'car' : svc);
  const line = on ? m.lineOf(svc) : null;
  const cents = on ? (line?.monthly_cents ?? m.lineCents(svc)) : FROM[svc].cents;
  const detail = on ? planDetail(svc, line ?? undefined, es) : (es ? FROM[svc].detailEs : FROM[svc].detailEn);
  const addHref = m.isPaid ? `/dashboard/services?add=${svc}` : m.booking && m.zip ? addServiceLink({ zip: m.zip, services: [...m.activeServices], lines: (m.booking.lines ?? []) as BookedLine[], cleaning_selected_size: m.booking.cleaning_selected_size, cleaning_bathrooms: m.booking.cleaning_bathrooms }, svc) : `/founding?src=dashboard${m.zip ? `&zip=${m.zip}` : ''}`;
  const startAdd = () => {
    logAccountEvent('service_add_started', svc, { from: 'dashboard_card', paid: m.isPaid });
    if (!m.isPaid && m.booking) {
      const p = m.data.profile as { first_name?: string; last_name?: string; phone?: string; address_line1?: string; sms_opt_in?: boolean } | null;
      storeMemberPrefill({ name: [p?.first_name, p?.last_name].filter(Boolean).join(' ') || undefined, email: m.data.email, phone: p?.phone || undefined, street: m.booking.street ?? p?.address_line1 ?? undefined, sms: p?.sms_opt_in ?? undefined });
    }
  };
  return (
    <article className={`md-svc ${c.cls} ${on ? 'on' : 'off'}`} data-reveal style={{ ['--i' as string]: i }} onMouseEnter={() => !on && logAccountEvent('service_viewed', svc, { from: 'dashboard_card' })}>
      <div className="md-svc-photo" aria-hidden="true"><i className="md-svc-strip" /><img src={c.img} alt="" loading="lazy" /></div>
      {on ? <span className="md-badge"><Icon.check />{m.isPaid ? t('Your plan', 'Tu plan') : t('Booked', 'Reservado')}</span> : <Sparkle className="md-svc-star" size={24} />}
      <div className="md-svc-body">
        <p className="md-svc-eyebrow">{es ? c.eyebrowEs : c.eyebrowEn}</p>
        <h3>{es ? c.es : c.en}</h3>
        <p className="md-svc-lbl">{on ? t('Current plan', 'Plan actual') : t('From', 'Desde')}</p>
        <p className="md-svc-price">{cents ? <>{money(cents)}<small>{t('/mo', '/mes')}</small></> : <small>{t('Price confirmed with your plan', 'Precio confirmado con tu plan')}</small>}</p>
        <p className="md-svc-detail">{detail}</p>
      </div>
      {on ? <Link to="/dashboard/services" className="md-btn navy">{t('Manage service', 'Administrar servicio')} <Icon.arrowR /></Link>
        : avail.dashboard ? <Link to={addHref} className="md-btn yellow" onClick={startAdd}><Icon.plus />{es ? c.explEs : c.explEn}</Link>
        : <Link to="/dashboard/care" className="md-btn yellow">{t('Ask about availability', 'Preguntar disponibilidad')}</Link>}
    </article>
  );
}

function BundleBanner({ m, es, t }: { m: McModel; es: boolean; t: L }) {
  const earned = m.isPaid && m.freeExtrasPerMonth > 0;
  const bookedBundle = !m.isPaid && m.activeCount >= 2;
  return (
    <Link to="/dashboard/extras" className={`md-bundle ${earned ? 'earned' : ''}`} data-reveal>
      <i className="md-bundle-diag" aria-hidden="true" />
      <span className="md-bundle-gift"><Icon.gift /></span>
      <span className="md-bundle-txt">
        <b>{earned ? t('Your free extra is ready.', 'Tu extra gratis está listo.') : <>{t('2 services.', '2 servicios.')} <br className="md-h-mob" />{t('1 free extra.', '1 extra gratis.')}</>}</b>
        <small><span className="md-h-desk">{earned ? t('Choose this month\u2019s premium extra, included with your plan.', 'Elige el extra premium de este mes, incluido en tu plan.') : bookedBundle ? t('Your free monthly extra starts with your first paid month.', 'Tu extra mensual gratis empieza con tu primer mes pagado.') : t('Add a second eligible service and choose a free premium extra every month.', 'Añade un segundo servicio elegible y elige un extra premium gratis cada mes.')}</span>
          <span className="md-h-mob">{earned ? t('Choose this month\u2019s extra.', 'Elige el extra de este mes.') : bookedBundle ? t('Starts with your first paid month.', 'Empieza con tu primer mes pagado.') : t('Every month, with 2 eligible services.', 'Cada mes, con 2 servicios elegibles.')}</span></small>
      </span>
      <span className="md-bundle-cta"><span className="md-h-desk">{earned ? t('Choose my extra', 'Elegir mi extra') : t('See my perks', 'Ver mis beneficios')}</span><Icon.arrowR /></span>
    </Link>
  );
}
