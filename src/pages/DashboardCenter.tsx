import "@/styles/member-utilities.css";
/**
 * Customer Center interior pages (approved Dec 22 2026 kit): calendar, extras catalog, visit
 * reports, home preferences, Customer Care and the mobile Account hub. All values come from the
 * member's account; actions route to the existing dialogs/flows (no new billing or booking paths).
 */
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Plus, StickyNote, KeyRound, Car, PawPrint, User, Languages, Phone, MessageSquare, Mail, ShieldCheck, FileText, CreditCard, Gift, Bell, LogOut, CalendarDays, Settings } from 'lucide-react';
import MemberCenterShell, { type McView } from '@/components/member-center/MemberCenterShell';
import { useMemberCenter, useMc, svcName, money, type McModel } from '@/components/member-center/mc-data';
import { McCalendar, McNextCard, statusName } from '@/components/member-center/McSchedule';
import { McPageHero, McBundle, McExtraSheet, McServiceTiles } from '@/components/member-center/McBlocks';
import { extrasFor, type McExtra } from '@/components/member-center/mc-extras';
import AddToNextVisitPanel from '@/components/dashboard/AddToNextVisitPanel';
import FreeAddonPicker from '@/components/dashboard/FreeAddonPicker';
import type { AddonService } from '@/lib/addon-catalog';
import HomeProfile from '@/components/dashboard/HomeProfile';
import { arrivalWindowLabel } from '@/lib/arrival-windows';
import { openTidyChat } from '@/lib/chatLauncher';
import { supabase } from '@/integrations/supabase/client';

const PAGES: Record<string, { view: McView; en: string; es: string }> = {
  '/dashboard/calendar': { view: 'calendar', en: 'Calendar', es: 'Calendario' },
  '/dashboard/extras': { view: 'extras', en: 'Extras & upgrades', es: 'Extras y mejoras' },
  '/dashboard/reports': { view: 'reports', en: 'Visit reports', es: 'Informes de visitas' },
  '/dashboard/home': { view: 'home', en: 'Home preferences', es: 'Mi hogar' },
  '/dashboard/care': { view: 'care', en: 'Customer Care', es: 'Atención al cliente' },
  '/dashboard/account': { view: 'account', en: 'Account', es: 'Cuenta' },
};

export default function DashboardCenter() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const m = useMemberCenter();
  const page = PAGES[pathname.replace(/\/$/, '')] ?? PAGES['/dashboard/calendar'];
  useEffect(() => { if (!m.data.loading && !m.data.isAuthed) navigate('/login', { replace: true }); }, [m.data.loading, m.data.isAuthed, navigate]);
  if (!m.data.isAuthed) return <div className="mc"><div className="mc-main"><div className="mc-skel" /><div className="mc-skel" /></div></div>;
  return (
    <MemberCenterShell view={page.view} crumbEn={page.en} crumbEs={page.es} initials={m.data.initials} founding={m.founding} footer={page.view === 'extras' ? 'full' : 'short'}>
      {page.view === 'calendar' && <CalendarPage m={m} />}
      {page.view === 'extras' && <ExtrasPage m={m} />}
      {page.view === 'reports' && <ReportsPage m={m} />}
      {page.view === 'home' && <HomePage m={m} />}
      {page.view === 'care' && <CarePage />}
      {page.view === 'account' && <AccountPage m={m} />}
    </MemberCenterShell>
  );
}

const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function CalendarPage({ m }: { m: McModel }) {
  const { es, t } = useMc();
  const [sel, setSel] = useState(() => m.data.nextVisit?.visit_date?.slice(0, 10) ?? localToday());
  const upcoming = m.data.upcoming;
  const past = [...m.data.visits].filter((v) => v.status === 'complete').reverse();
  const loc = es ? 'es-US' : 'en-US';
  return <>
    <McPageHero eyebrowEn="Your Tidy team" eyebrowEs="Tu equipo Tidy" titleEn="Your calendar." titleEs="Tu calendario." subEn="See upcoming visits and manage your schedule." subEs="Consulta tus próximas visitas y administra tu horario." />
    <div className="mc-schedule" style={{ marginTop: 12 }}>
      <McCalendar visits={m.data.visits} selected={sel} onSelect={setSel} />
      <McNextCard m={m} onView={() => m.data.nextVisit && (window.location.href = `/dashboard/visit/${m.data.nextVisit.id}`)} onChange={() => (window.location.href = '/dashboard?open=reschedule')} />
    </div>
    <div className="mc-title"><h2>{t('Upcoming visits.', 'Próximas visitas.')}</h2><Link className="textbtn" to="/dashboard/services">{t('All services ↗', 'Todos los servicios ↗')}</Link></div>
    <section className="mc-page" style={{ marginTop: 0 }}>
      {upcoming.length ? <div className="mc-rows">{upcoming.map((v) => <Link key={v.id} className="mc-row" to={`/dashboard/visit/${v.id}`}><span className="ic"><CalendarDays /></span><span><strong>{(v.visit_kind === 'quarterly_deep_clean' ? (es ? 'Limpieza profunda de cortesía' : 'Complimentary deep clean') : svcName(v.visit_kind === 'car_wash' ? 'car_wash' : v.service, es))}</strong><small>{new Date(v.visit_date.slice(0, 10) + 'T12:00:00').toLocaleDateString(loc, { weekday: 'long', month: 'short', day: 'numeric' })} · {arrivalWindowLabel(v.time_window)} · {statusName(v.status, es)}</small></span><span className="go">{t('View visit ↗', 'Ver visita ↗')}</span></Link>)}</div>
        : <div className="mc-empty" style={{ marginTop: 0 }}><h2>{t('Your first visit day is on its way.', 'El día de tu primera visita está en camino.')}</h2><p>{t('We schedule first visits in the order members book. Tidy Customer Care will text you your confirmed day.', 'Programamos las primeras visitas en el orden en que los miembros reservan. Atención al cliente te escribirá para confirmar tu día.')}</p></div>}
    </section>
    <div className="mc-grid2">
      <section className="mc-panel"><p className="eyebrow">{t('Reschedule', 'Cambiar fecha')}</p><h3>{t('Need to make a change?', '¿Necesitas hacer un cambio?')}</h3><p>{t('Request a different visit date or update your preferences. Your current appointment stays in place until Customer Care confirms.', 'Solicita otra fecha o actualiza tus preferencias. Tu cita actual se mantiene hasta que atención al cliente confirme.')}</p><Link className="btn dark" to={m.data.nextVisit ? '/dashboard?open=reschedule' : '/dashboard/care'}>{t('Request a change', 'Solicitar cambio')} <ArrowUpRight /></Link></section>
      <section className="mc-panel"><p className="eyebrow">{t('History', 'Historial')}</p><h3>{t('Your previous visits.', 'Tus visitas anteriores.')}</h3><p>{past.length ? t(`${past.length} completed with photo reports.`, `${past.length} completadas con reporte de fotos.`) : t('Your visit history and photo reports will appear here once a visit has been completed.', 'Tu historial y reportes con fotos aparecerán aquí cuando se complete una visita.')}</p><Link className="btn dark" to="/dashboard/reports">{t('View visit reports', 'Ver informes de visitas')} <ArrowUpRight /></Link></section>
    </div>
  </>;
}

function ExtrasPage({ m }: { m: McModel }) {
  const { es, t } = useMc();
  const [extra, setExtra] = useState<McExtra | null>(null);
  const all = extrasFor(m.cleaningSize);
  const groups: [string, string, string][] = [['cleaning', 'Home extras', 'Extras de casa'], ['lawn', 'Lawn extras', 'Extras de grama'], ['detailing', 'Car extras', 'Extras de carro']];
  return <>
    <McPageHero eyebrowEn="Tidy members · more options" eyebrowEs="Miembros Tidy · más opciones" titleEn="Extras & upgrades." titleEs="Extras y mejoras." subEn={`Explore all ${all.length} published options. Your eligibility and final price are confirmed before anything is added.`} subEs={`Explora las ${all.length} opciones publicadas. Tu elegibilidad y precio final se confirman antes de añadir algo.`} />
    <McBundle m={m} />
    <div className="mc-cat">{groups.map(([svc, en, esL]) => (
      <section key={svc} className="mc-catg"><h2>{es ? esL : en}</h2>
        {all.filter((x) => x.service === svc).map((x) => <button key={x.key} className="mc-catrow" onClick={() => setExtra(x)}><span><strong>{es ? x.es : x.en}</strong>{(es ? x.detailEs : x.detailEn) && <small>{es ? x.detailEs : x.detailEn}</small>}</span><span className="price">{x.from ? t('From ', 'Desde ') : ''}${x.price}</span><span className="plus" aria-hidden="true"><Plus /></span></button>)}
        {svc === 'detailing' && <p className="mc-catnote">{t('Car extras are subject to service availability and member eligibility.', 'Los extras de carro dependen de la disponibilidad y la elegibilidad del miembro.')}</p>}
      </section>))}
    </div>
    <p className="mc-note">{t('Published starting prices. Sized extras are priced for your home; your final price is confirmed before adding.', 'Precios iniciales publicados. Los extras por tamaño se calculan para tu hogar; el precio final se confirma antes de añadir.')}</p>
    {m.data.subscription && m.data.subscription.services.length > 0 && <section className="mc-legacy" id="add-to-visit">
      <FreeAddonPicker />
      <AddToNextVisitPanel userId={m.data.subscription.user_id} services={(m.data.subscription.services as AddonService[]) ?? []} nextVisit={m.data.nextVisit as any} nextNextVisit={(m.data.upcoming[1] ?? null) as any} />
    </section>}
    <McExtraSheet m={m} extra={extra} onClose={() => setExtra(null)} />
  </>;
}

function ReportsPage({ m }: { m: McModel }) {
  const { es, t } = useMc();
  const done = [...m.completed].reverse();
  const loc = es ? 'es-US' : 'en-US';
  return <>
    <McPageHero eyebrowEn="Your Tidy team" eyebrowEs="Tu equipo Tidy" titleEn="Visit reports." titleEs="Informes de visitas." subEn="Your home, photo-verified after every visit." subEs="Tu hogar, verificado con fotos después de cada visita." />
    {done.length === 0 ? <section className="mc-callout"><p className="eyebrow">{t('First visit', 'Primera visita')}</p><h2>{t('Your first visit is ahead.', 'Tu primera visita está por llegar.')}</h2><p>{t("Your completed visit reports will appear here, with before-and-after photos, a service checklist and any notes from your Pro.", 'Tus informes aparecerán aquí, con fotos de antes y después, la lista del servicio y las notas de tu Pro.')}</p><Link className="btn dark" to="/dashboard/calendar">{t('View your calendar', 'Ver tu calendario')} <ArrowUpRight /></Link></section>
      : <section className="mc-page"><h2>{t('Completed visits.', 'Visitas completadas.')}</h2><div className="mc-rows">{done.map((v) => <Link key={v.id} className="mc-row" to={`/dashboard/visit/${v.id}`}><span className="ic"><FileText /></span><span><strong>{(v.visit_kind === 'quarterly_deep_clean' ? (es ? 'Limpieza profunda de cortesía' : 'Complimentary deep clean') : svcName(v.visit_kind === 'car_wash' ? 'car_wash' : v.service, es))}</strong><small>{new Date(v.visit_date.slice(0, 10) + 'T12:00:00').toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' })}{v.crew_name ? ` · ${v.crew_name}` : ''}</small></span><span className="go">{t('View report ↗', 'Ver informe ↗')}</span></Link>)}</div></section>}
    <section className="mc-page"><p className="eyebrow">{t('48-hour service guarantee', 'Garantía de servicio de 48 horas')}</p><h2 style={{ marginTop: 6 }}>{t('We stand behind every visit.', 'Respaldamos cada visita.')}</h2><p style={{ fontSize: 13, color: '#4c6b82', marginTop: 6 }}>{t("If a visit isn't right, tell Tidy within 48 hours and we'll send your Pro back to fix it at no charge.", 'Si una visita no quedó bien, avísale a Tidy dentro de 48 horas y enviaremos a tu Pro a corregirlo sin costo.')}</p><Link className="btn dark" style={{ marginTop: 12 }} to="/service-guarantee">{t('View service guarantee', 'Ver la garantía de servicio')} <ArrowUpRight /></Link></section>
  </>;
}

function HomePage({ m }: { m: McModel }) {
  const { es, t } = useMc();
  const p = m.data.profile;
  const services = [...(m.sub?.services ?? []), ...(m.sub?.car_wash_key ? ['car_wash'] : [])];
  return <>
    <McPageHero eyebrowEn={m.founding ? `Founding Home Nº ${String(m.founding.number).padStart(3, '0')}` : 'Your home'} eyebrowEs={m.founding ? `Hogar fundador Nº ${String(m.founding.number).padStart(3, '0')}` : 'Tu hogar'} titleEn="Your home." titleEs="Tu hogar." subEn="Make every visit feel like your own team knows you." subEs="Haz que cada visita se sienta como si tu propio equipo te conociera." />
    <div className="mc-grid2">
      <section className="mc-page" style={{ marginTop: 0 }}><p className="eyebrow">{t('For your Tidy Pro', 'Para tu Pro de Tidy')}</p><h2 style={{ marginTop: 4 }}>{t('Home preferences.', 'Preferencias del hogar.')}</h2>
        <div className="mc-rows">
          <Link className="mc-row" to="/dashboard?open=note"><span className="ic"><StickyNote /></span><span><strong>{t('Notes for your Pro', 'Notas para tu Pro')}</strong><small>{p?.special_instructions ? t('Saved', 'Guardadas') : t('No notes added', 'Sin notas')}</small></span><span className="go">{t('Edit ↗', 'Editar ↗')}</span></Link>
          <Link className="mc-row" to="/dashboard?open=access"><span className="ic"><Car /></span><span><strong>{t('Parking instructions', 'Instrucciones de estacionamiento')}</strong><small>{p?.parking_notes || t('Not added', 'Sin añadir')}</small></span><span className="go">{t('Edit ↗', 'Editar ↗')}</span></Link>
          <Link className="mc-row" to="/dashboard?open=access"><span className="ic"><PawPrint /></span><span><strong>{t('Pets at home', 'Mascotas en casa')}</strong><small>{p?.pets || t('Not added', 'Sin añadir')}</small></span><span className="go">{t('Edit ↗', 'Editar ↗')}</span></Link>
        </div></section>
      <section className="mc-page" style={{ marginTop: 0 }}><p className="eyebrow">{t('Private to your team', 'Privado para tu equipo')}</p><h2 style={{ marginTop: 4 }}>{t('Secure home access.', 'Acceso seguro al hogar.')}</h2>
        <div className="mc-rows">
          <Link className="mc-row" to="/dashboard?open=access"><span className="ic"><KeyRound /></span><span><strong>{t('Entry instructions', 'Instrucciones de entrada')}</strong><small>{t('Gate codes are encrypted and shared only with your assigned Pro.', 'Los códigos se guardan cifrados y solo los ve tu Pro asignado.')}</small></span><span className="go">{t('Edit ↗', 'Editar ↗')}</span></Link>
        </div></section>
      <section className="mc-page" style={{ marginTop: 0 }}><p className="eyebrow">{t('Your membership', 'Tu membresía')}</p><h2 style={{ marginTop: 4 }}>{t('Account details.', 'Datos de la cuenta.')}</h2>
        <div className="mc-rows">
          <Link className="mc-row" to="/account"><span className="ic"><User /></span><span><strong>{t('Contact information', 'Información de contacto')}</strong><small>{[p?.first_name, p?.last_name].filter(Boolean).join(' ') || t('Name, phone and email', 'Nombre, teléfono y correo')}</small></span><span className="go">{t('Edit ↗', 'Editar ↗')}</span></Link>
          <Link className="mc-row" to="/account"><span className="ic"><Languages /></span><span><strong>{t('Preferred language', 'Idioma preferido')}</strong><small>{es ? 'Español' : 'English'}</small></span><span className="go">{t('Change ↗', 'Cambiar ↗')}</span></Link>
        </div></section>
      {m.founding ? <section className="mc-navyblock" style={{ marginTop: 0 }}><p className="eyebrow">{t('Founding membership', 'Membresía fundadora')}</p><h2 style={{ marginTop: 4 }}>{t(`Founding Home Nº ${String(m.founding.number).padStart(3, '0')}.`, `Hogar fundador Nº ${String(m.founding.number).padStart(3, '0')}.`)}</h2><p>{t('Your founding rate is locked under current membership terms.', 'Tu tarifa fundadora está asegurada según los términos vigentes.')}</p><Link className="btn" style={{ marginTop: 12 }} to="/dashboard/services">{t('Manage membership', 'Administrar membresía')} <ArrowUpRight /></Link></section> : <span />}
    </div>
    {services.length > 0 && <section className="mc-page"><HomeProfile services={services} beforeFirstVisit={!m.data.lastCompleted} /></section>}
  </>;
}

function CarePage() {
  const { t } = useMc();
  return <>
    <section className="mc-navyblock" style={{ marginTop: 0 }}><p className="eyebrow">{t('Tidy Customer Care', 'Atención al cliente Tidy')}</p><h2 style={{ fontSize: 'clamp(30px,4vw,44px)', marginTop: 6 }}>{t("We're here to help.", 'Estamos aquí para ayudarte.')}</h2><p>{t('Your questions, your home, your team.', 'Tus preguntas, tu hogar, tu equipo.')}</p></section>
    <div className="mc-grid2">
      <section className="mc-panel"><p className="eyebrow">{t('Customer Care', 'Atención al cliente')}</p><h3>{t('Call or text Tidy.', 'Llama o escribe a Tidy.')}</h3><p>(786) 829-1141<br />{t('Mon–Sat · 8 AM–6 PM', 'Lun–Sáb · 8 AM–6 PM')}</p><a className="btn dark" href="tel:+17868291141"><Phone />{t('Call Customer Care', 'Llamar a atención al cliente')}</a></section>
      <section className="mc-panel"><p className="eyebrow">{t('Contact', 'Contacto')}</p><h3>{t('Send us a message.', 'Envíanos un mensaje.')}</h3><p>{t('Questions about a visit, billing or your plan? Message Tidy Customer Care here, or email hello@jointidy.co.', '¿Preguntas sobre una visita, la facturación o tu plan? Escribe aquí a atención al cliente o envía un correo a hello@jointidy.co.')}</p><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}><button className="btn dark" onClick={() => openTidyChat({ kind: 'help', step: 'dashboard' })}><MessageSquare />{t('Message Customer Care', 'Escribir a atención al cliente')}</button><a className="btn white" style={{ border: '1px solid #dbe8ef' }} href="mailto:hello@jointidy.co"><Mail />Email</a></div></section>
    </div>
    <section className="mc-callout"><p className="eyebrow">{t('48-hour service guarantee', 'Garantía de servicio de 48 horas')}</p><h2>{t("Not right? We'll make it right.", '¿No quedó bien? Lo arreglamos.')}</h2><p>{t("Tell Tidy Customer Care within 48 hours and we'll send your Pro back to fix the issue at no charge.", 'Avísale a atención al cliente dentro de 48 horas y enviaremos a tu Pro a corregirlo sin costo.')}</p><Link className="btn dark" to="/service-guarantee"><ShieldCheck />{t('View guarantee', 'Ver garantía')}</Link></section>
    <section className="mc-page"><h2>{t('Help & policies.', 'Ayuda y políticas.')}</h2><div className="mc-rows">
      <Link className="mc-row" to="/terms"><span className="ic"><CalendarDays /></span><span><strong>{t('Visit changes', 'Cambios de visita')}</strong><small>{t('Cancellation & rescheduling', 'Cancelación y cambios de fecha')}</small></span><span className="go">{t('View policy ↗', 'Ver política ↗')}</span></Link>
      <Link className="mc-row" to="/terms"><span className="ic"><FileText /></span><span><strong>{t('Membership terms', 'Términos de la membresía')}</strong><small>{t('Terms of Service', 'Términos de servicio')}</small></span><span className="go">{t('Read terms ↗', 'Leer términos ↗')}</span></Link>
      <Link className="mc-row" to="/help"><span className="ic"><MessageSquare /></span><span><strong>{t('Help center', 'Centro de ayuda')}</strong><small>{t('Common questions', 'Preguntas frecuentes')}</small></span><span className="go">↗</span></Link>
    </div></section>
  </>;
}

function AccountPage({ m }: { m: McModel }) {
  const { es, t, setLanguage } = useMc();
  const signOut = async () => { await supabase.auth.signOut(); window.location.href = '/'; };
  const rows: [string, typeof Gift, string, string, string, string][] = [
    ['/billing', CreditCard, 'Billing', 'Facturación', m.monthlyCents ? `${money(m.monthlyCents)}/mo` : 'Plan & payments', m.monthlyCents ? `${money(m.monthlyCents)}/mes` : 'Plan y pagos'],
    ['/dashboard/reports', FileText, 'Visit reports', 'Informes de visitas', 'Photos after every visit', 'Fotos después de cada visita'],
    ['/dashboard/extras', Gift, 'Extras & upgrades', 'Extras y mejoras', 'All published extras', 'Todos los extras publicados'],
    ['/dashboard/home', Settings, 'Home preferences', 'Mi hogar', 'Notes, parking, pets, access', 'Notas, estacionamiento, mascotas, acceso'],
    ['/dashboard/care', MessageSquare, 'Customer Care', 'Atención al cliente', '(786) 829-1141', '(786) 829-1141'],
    ['/refer', Gift, 'Referral program', 'Programa de referidos', '$50 for them, $50 + $10/mo for you', '$50 para ellos, $50 + $10/mes para ti'],
    ['/dashboard/notifications', Bell, 'Notifications', 'Notificaciones', 'Messages from Tidy', 'Mensajes de Tidy'],
    ['/account', User, 'Profile', 'Perfil', 'Name, phone and email', 'Nombre, teléfono y correo'],
  ];
  return <>
    <McPageHero eyebrowEn={m.founding ? `Founding Home Nº ${String(m.founding.number).padStart(3, '0')}` : 'Your account'} eyebrowEs={m.founding ? `Hogar fundador Nº ${String(m.founding.number).padStart(3, '0')}` : 'Tu cuenta'} titleEn={`Hi, ${m.data.firstName}.`} titleEs={`Hola, ${m.data.firstName}.`} subEn="Your membership, home and Customer Care." subEs="Tu membresía, tu hogar y atención al cliente." />
    <section className="mc-page"><div className="mc-rows" style={{ marginTop: 0 }}>
      {rows.map(([to, Icon, en, esL, sEn, sEs]) => <Link key={to} className="mc-row" to={to}><span className="ic"><Icon /></span><span><strong>{es ? esL : en}</strong><small>{es ? sEs : sEn}</small></span><span className="go">↗</span></Link>)}
      <button className="mc-row" onClick={() => setLanguage(es ? 'en' : 'es')}><span className="ic"><Languages /></span><span><strong>{t('Language', 'Idioma')}</strong><small>{es ? 'Español · Switch to English' : 'English · Cambiar a español'}</small></span></button>
      <button className="mc-row" onClick={signOut}><span className="ic"><LogOut /></span><span><strong>{t('Sign out', 'Cerrar sesión')}</strong></span></button>
    </div></section>
    <div className="mc-title"><h2>{t('Your services.', 'Tus servicios.')}</h2></div>
    <McServiceTiles m={m} />
  </>;
}
