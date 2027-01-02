import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Plus, StickyNote, KeyRound, MessageSquare, Sparkles } from 'lucide-react';
import imgHome from '@/assets/member-center/mc-home.webp';
import imgLawn from '@/assets/member-center/mc-lawn.webp';
import imgCar from '@/assets/member-center/mc-car.webp';
import imgKitchen from '@/assets/member-center/mc-kitchen.webp';
import heroImg from '@/assets/member-center/mc-hero.webp';
import logo from '@/assets/tidy-official-logo-132.webp';
import type { AddonService } from '@/lib/addon-catalog';
import { useMc, svcName, cadenceName, money, priceFlowLink, STARTING_PRICE, logAccountEvent, type McModel, type McService } from './mc-data';
import { addServiceLink, storeMemberPrefill, type BookedLine } from '@/lib/memberAdd';
import { extrasFor, FEATURED, type McExtra } from './mc-extras';

export function McHero({ m }: { m: McModel }) {
  const { t } = useMc();
  const f = m.founding;
  return (
    <section className="mc-hero">
      <div className="mc-hero-copy">
        <p className="eyebrow">{t('Your Tidy Center', 'Tu centro Tidy')}{m.hood ? ` · ${m.hood}` : ''}</p>
        <h1>{t('You have', 'Ya tienes')} <b>Tidy.</b></h1>
        <p>{t(`Welcome home, ${m.data.firstName}. Your home, handled.`, `Bienvenido a casa, ${m.data.firstName}. Tu hogar, en buenas manos.`)}</p>
      </div>
      <div className="mc-hero-img" style={{ backgroundImage: `url(${heroImg})` }}>
        <span className="mc-star" aria-hidden="true">✦</span>
        {f && <div className="mc-founder"><div><p className="eyebrow">{t('Founding Home', 'Hogar fundador')}</p><p className="number">Nº {String(f.number).padStart(3, '0')}</p></div><img src={logo} alt="" width={39} height={39} /></div>}
      </div>
    </section>
  );
}

export function McPageHero({ eyebrowEn, eyebrowEs, titleEn, titleEs, subEn, subEs }: { eyebrowEn: string; eyebrowEs: string; titleEn: string; titleEs: string; subEn?: string; subEs?: string }) {
  const { t } = useMc();
  return (
    <section className="mc-hero plain">
      <div className="mc-hero-copy"><span className="mc-star" aria-hidden="true">✦</span><p className="eyebrow">{t(eyebrowEn, eyebrowEs)}</p><h1>{t(titleEn, titleEs)}</h1>{subEn && <p>{t(subEn, subEs ?? subEn)}</p>}</div>
    </section>
  );
}

const TILES: { svc: McService; cls: string; en: string; es: string; img: string; eyebrowEn: string; eyebrowEs: string }[] = [
  { svc: 'cleaning', cls: 'home', en: 'HOME.', es: 'CASA.', img: imgHome, eyebrowEn: 'Home cleaning', eyebrowEs: 'Limpieza del hogar' },
  { svc: 'lawn', cls: 'lawn', en: 'LAWN.', es: 'GRAMA.', img: imgLawn, eyebrowEn: 'Lawn care', eyebrowEs: 'Cuidado de la grama' },
  { svc: 'detailing', cls: 'car', en: 'CAR.', es: 'CARRO.', img: imgCar, eyebrowEn: 'Car care', eyebrowEs: 'Cuidado del carro' },
];

const BENEFIT: Record<McService, [string, string]> = {
  cleaning: ['Your regular Tidy Pro on a set day and window, with a photo report after every visit.', 'Tu Tidy Pro habitual en un día y horario fijos, con informe de fotos después de cada visita.'],
  lawn: ['Mow, edge, trim and blow on a set schedule. You don\'t need to be home.', 'Corte, bordes, recorte y soplado en un horario fijo. No necesitas estar en casa.'],
  detailing: ['Two maintenance washes a month at your home, inside and out.', 'Dos lavados de mantenimiento al mes en tu casa, por dentro y por fuera.'],
};

export function McServiceTiles({ m }: { m: McModel }) {
  const { es, t } = useMc();
  const [open, setOpen] = useState<McService | null>(null);
  // A booked member adds a service through the same price flow, keeping what they already booked; their details ride along.
  const addHref = (svc: McService) => m.isPaid ? `/dashboard/services?add=${svc}` : m.booking && m.zip ? addServiceLink({ zip: m.zip, services: [...m.activeServices], lines: (m.booking.lines ?? []) as BookedLine[], cleaning_selected_size: m.booking.cleaning_selected_size, cleaning_bathrooms: m.booking.cleaning_bathrooms }, svc) : priceFlowLink(svc, m.zip, m.isPaid);
  const startAdd = (svc: McService) => {
    logAccountEvent('service_add_started', svc, { from: 'dashboard_tile', paid: m.isPaid });
    if (!m.isPaid && m.booking) {
      const p = m.data.profile as { first_name?: string; last_name?: string; phone?: string; address_line1?: string; sms_opt_in?: boolean } | null;
      storeMemberPrefill({ name: [p?.first_name, p?.last_name].filter(Boolean).join(' ') || undefined, email: m.data.email || undefined, phone: p?.phone || undefined, street: m.booking.street ?? p?.address_line1 ?? undefined, sms: p?.sms_opt_in ?? undefined });
    }
  };
  return (
    <div className="mc-services" data-testid="mc-services">
      {TILES.map((tile) => {
        const on = m.activeServices.has(tile.svc);
        const lineCents = on ? m.lineCents(tile.svc) : null;
        const cad = m.cadenceOf(tile.svc);
        const sub = tile.svc === 'cleaning' && on && m.cleaningSize ? `${t('Size', 'Tamaño')} ${m.cleaningSize}${cad ? ` · ${cadenceName(cad, es)}` : ''}` : on ? (tile.svc === 'detailing' ? t('2 washes a month', '2 lavados al mes') : cadenceName(cad, es)) : t(BENEFIT[tile.svc][0], BENEFIT[tile.svc][1]);
        return (
          <article key={tile.svc} className={`mc-svc ${tile.cls}`} data-testid={`mc-svc-${tile.svc}`} data-active={on ? 'yes' : 'no'}>
            <div className="mc-svc-top"><span>{t(tile.eyebrowEn, tile.eyebrowEs)}</span><span className="pill">{on ? (m.isPaid ? t('On your plan', 'En tu plan') : t('Booked', 'Reservado')) : t('Available', 'Disponible')}</span></div>
            <div className="mc-svc-mid"><div><h3>{es ? tile.es : tile.en}</h3><p>{sub}</p>
              {!on && m.hasPlan && <button type="button" className="textbtn" aria-expanded={open === tile.svc} onClick={() => { const next = open === tile.svc ? null : tile.svc; setOpen(next); if (next) logAccountEvent('service_viewed', tile.svc, { from: 'dashboard_tile' }); }}>{open === tile.svc ? t('Less', 'Menos') : t('Why add it', 'Por qué añadirlo')}</button>}
              {!on && open === tile.svc && <p className="mc-svc-why">{m.activeCount >= 1 ? t('Bundle it with your plan and pick 1 free premium extra every month. One account, one schedule, one bill.', 'Combínalo con tu plan y elige 1 extra premium gratis cada mes. Una cuenta, un horario, un pago.') : t('One account, one schedule, one bill.', 'Una cuenta, un horario, un pago.')}</p>}
            </div><img src={tile.img} alt="" loading="lazy" /></div>
            <div className="mc-svc-bot">
              {on && lineCents ? <span className="amount">{money(lineCents)}<small>{t('/mo', '/mes')}</small></span>
                : on ? <span className="amount" style={{ fontSize: 15 }}>{m.isPaid ? t('Active', 'Activo') : t('Booked', 'Reservado')}</span>
                : <span className="amount"><span className="from">{t('From', 'Desde')}</span>${STARTING_PRICE[tile.svc]}<small>{t('/mo', '/mes')}</small></span>}
              {on ? <Link className="btn dark" to="/dashboard/services">{m.isPaid ? t('Manage plan', 'Administrar plan') : t('View booking', 'Ver reserva')} <ArrowUpRight /></Link>
                : <Link className="btn dark" to={addHref(tile.svc)} onClick={() => startAdd(tile.svc)} data-testid={`mc-add-${tile.svc}`}>{m.hasPlan ? t(`Add ${tile.eyebrowEn.toLowerCase()}`, `Añadir ${tile.eyebrowEs.toLowerCase()}`) : t('See my price', 'Ver mi precio')} <ArrowUpRight /></Link>}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function McBundle({ m }: { m: McModel }) {
  const { t } = useMc();
  const n = Math.min(m.activeCount, 2);
  return (
    <section className="mc-bundle">
      <div><p className="eyebrow">{t('Your membership benefit', 'Tu beneficio de membresía')}</p><h3>{t('Bundle 2 services.', 'Combina 2 servicios.')} <b>{t('1 free extra every month.', '1 extra gratis al mes.')}</b></h3><p>{t('Pick one premium add-on when you bundle eligible services.', 'Elige un extra premium cuando combines servicios elegibles.')}</p></div>
      <div className="mc-bundle-status"><div className="mc-progress" aria-hidden="true"><i className={n >= 1 ? 'done' : ''} /><i className={n >= 2 ? 'done' : ''} /></div><p>{m.activeCount >= 2 ? t('Bundle benefit unlocked', 'Beneficio desbloqueado') : t(`${m.activeCount} of 2 services active`, `${m.activeCount} de 2 servicios activos`)}</p></div>
      <Link className="btn" to="/bundle">{t('Explore bundle', 'Explorar paquete')} <ArrowUpRight /></Link>
    </section>
  );
}

export function McLower({ m, onNote, onAccess }: { m: McModel; onNote: () => void; onAccess: () => void }) {
  const { t } = useMc();
  const last = m.completed[m.completed.length - 1];
  return (
    <div className="mc-lower">
      <section className="mc-panel"><p className="eyebrow">{t('Membership', 'Membresía')}</p><h3>{t('Your billing.', 'Tu facturación.')}</h3>
        {m.monthlyCents > 0 && <p className="amount">{money(m.monthlyCents)}<small>{t('/mo', '/mes')}</small></p>}
        <p>{m.chargedCents > 0 ? t(`${money(m.chargedCents)} paid so far.`, `${money(m.chargedCents)} pagado hasta ahora.`) : t('$0 charged so far. Nothing is charged until after your first visit.', '$0 cobrado hasta ahora. No se cobra nada hasta después de tu primera visita.')}</p>
        <Link className="btn dark" to="/billing">{t('View billing', 'Ver facturación')} <ArrowUpRight /></Link></section>
      <section className="mc-panel"><p className="eyebrow">{t('After each visit', 'Después de cada visita')}</p><h3>{t('Visit reports.', 'Informes de visitas.')}</h3>
        <p>{t("Photos and your Pro's report after every completed visit.", 'Fotos e informe de tu Pro después de cada visita completada.')}</p>
        <p className="strong">{last ? t(`${m.completed.length} completed ${m.completed.length === 1 ? 'visit' : 'visits'}.`, `${m.completed.length} ${m.completed.length === 1 ? 'visita completada' : 'visitas completadas'}.`) : t('No completed visits yet.', 'Aún no hay visitas completadas.')}</p>
        <Link className="btn dark" to="/dashboard/reports">{t('View reports', 'Ver informes')} <ArrowUpRight /></Link></section>
      <section className="mc-panel tools"><h3>{t('Quick actions.', 'Acciones rápidas.')}</h3>
        <button className="mc-tool" onClick={onNote}><StickyNote />{t('Add a note for your Pro', 'Añadir nota para tu Pro')}<span className="go">↗</span></button>
        <button className="mc-tool" onClick={onAccess}><KeyRound />{t('Home access & preferences', 'Acceso y preferencias')}<span className="go">↗</span></button>
        <Link className="mc-tool" to="/dashboard/care"><MessageSquare />{t('Contact Customer Care', 'Contactar a atención al cliente')}<span className="go">↗</span></Link></section>
    </div>
  );
}

export function useExtraSheet() {
  const [open, setOpen] = useState<McExtra | null>(null);
  return { open, setOpen };
}

export function McFeaturedExtras({ m, onPick }: { m: McModel; onPick: (x: McExtra) => void }) {
  const { es, t } = useMc();
  const first = (['cleaning', 'lawn', 'detailing'] as AddonService[]).find((s) => m.activeServices.has(s)) ?? 'cleaning';
  const [tab, setTab] = useState<AddonService>(first);
  const all = extrasFor(m.cleaningSize);
  const cards = FEATURED[tab].map((k) => all.find((x) => x.key === k)!).filter(Boolean);
  const tabs: [AddonService, string, string][] = [['cleaning', 'Home extras', 'Extras de casa'], ['lawn', 'Lawn extras', 'Extras de grama'], ['detailing', 'Car extras', 'Extras de carro']];
  return (
    <section className="mc-extras">
      <div className="mc-title"><h2>{t('A little more Tidy.', 'Un poco más de Tidy.')}</h2><Link className="textbtn" to="/dashboard/extras">{t(`All ${all.length} extras ↗`, `Los ${all.length} extras ↗`)}</Link></div>
      <div className="mc-extra-tabs" role="tablist">{tabs.map(([k, en, esL]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{es ? esL : en}</button>)}</div>
      <div className="mc-extra-grid">
        {cards.map((x, i) => (
          <article key={x.key} className={`mc-xcard ${i === 0 && x.key === 'deep_clean' ? 'photo' : ''}`} style={i === 0 && x.key === 'deep_clean' ? ({ ['--photo' as string]: `url(${imgKitchen})` }) : undefined}>
            <div><p className="eyebrow">{tabs.find((tb) => tb[0] === tab)![es ? 2 : 1]}</p><h3>{es ? x.es : x.en}</h3>{(es ? x.detailEs : x.detailEn) && <p>{es ? x.detailEs : x.detailEn}</p>}</div>
            <div className="xprice"><div className="amount">{x.from && <span className="pre">{t('From', 'Desde')}</span>}${x.price}</div><button className="btn dark" onClick={() => onPick(x)}>{t('Details', 'Detalles')} <ArrowUpRight /></button></div>
          </article>
        ))}
      </div>
      <p className="mc-note">{t('Published starting prices; availability, plan eligibility and your final price are confirmed before adding.', 'Precios iniciales publicados; la disponibilidad, la elegibilidad del plan y tu precio final se confirman antes de añadir.')}</p>
      <section className="mc-upgrade"><div><p className="eyebrow">{t('Upgrade your plan', 'Mejora tu plan')}</p><h3>{t('More clean. Less chores.', 'Más limpieza. Menos tareas.')}</h3><p>{t('Explore weekly or every-two-weeks cleaning and prepay-yearly options for your plan.', 'Explora limpieza semanal o cada dos semanas y opciones de pago anual para tu plan.')}</p></div><Link className="btn dark" to={m.isPaid ? '/dashboard/services' : '/house-cleaning'}>{t('See options', 'Ver opciones')} <ArrowUpRight /></Link></section>
    </section>
  );
}

export function McExtraSheet({ m, extra, onClose }: { m: McModel; extra: McExtra | null; onClose: () => void }) {
  const { es, t } = useMc();
  if (!extra) return null;
  const svc = extra.service as McService;
  const eligible = m.activeServices.has(svc);
  const canAdd = eligible && m.isPaid && !!m.data.nextVisit;
  return (
    <div className="mc mc-sheetroot"><div className="mc-sheetwrap" role="dialog" aria-modal="true" aria-labelledby="mc-x-title" onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="mc-sheet">
        <div className="mc-sheethead"><h2 id="mc-x-title">{es ? extra.es : extra.en}</h2><button className="close" onClick={onClose} aria-label={t('Close', 'Cerrar')} autoFocus>✕</button></div>
        <p className="eyebrow" style={{ marginTop: 10 }}>{svcName(extra.service, es)}</p>
        <p><b style={{ fontFamily: 'Montserrat', fontSize: 28 }}>{extra.from ? t('From ', 'Desde ') : ''}${extra.price}</b>{(es ? extra.detailEs : extra.detailEn) ? ` · ${es ? extra.detailEs : extra.detailEn}` : ''}</p>
        <p>{canAdd ? t('Add it to your next visit. You review the final price for your home before anything is charged.', 'Añádelo a tu próxima visita. Revisas el precio final para tu hogar antes de que se cobre algo.')
          : eligible ? t('Extras are added to a confirmed visit. Once your first visit day is confirmed, you can add this here. Nothing is charged until you approve the final price.', 'Los extras se añaden a una visita confirmada. Cuando se confirme el día de tu primera visita, podrás añadirlo aquí. No se cobra nada hasta que apruebes el precio final.')
          : t(`This extra needs ${svcName(extra.service, false).toLowerCase()} on your plan. See your price first; nothing changes until you approve it.`, `Este extra requiere ${svcName(extra.service, true).toLowerCase()} en tu plan. Primero mira tu precio; nada cambia hasta que lo apruebes.`)}</p>
        {extra.giftEligible && <p>{t('Eligible as your free monthly extra when you bundle 2 services.', 'Elegible como tu extra gratis del mes cuando combinas 2 servicios.')}</p>}
        <div className="actions">
          {canAdd ? <Link className="btn" to="/dashboard#add-to-visit" onClick={onClose}><Plus />{t('Add to next visit', 'Añadir a la próxima visita')}</Link>
            : eligible ? <Link className="btn" to="/dashboard/care" onClick={onClose}>{t('Ask Customer Care', 'Preguntar a atención al cliente')}</Link>
            : <Link className="btn" to={priceFlowLink(svc, m.zip, m.isPaid)} onClick={onClose}><Sparkles />{t('See my price', 'Ver mi precio')}</Link>}
          <button className="btn white" style={{ border: '1px solid #dbe8ef' }} onClick={onClose}>{t('Not now', 'Ahora no')}</button>
        </div>
      </div>
    </div></div>
  );
}

export function McReferral() {
  const { t } = useMc();
  return (
    <section className="mc-referral">
      <div><p className="eyebrow">{t('Referral program', 'Programa de referidos')}</p><h3>{t('Do your neighbors have Tidy?', '¿Tus vecinos tienen Tidy?')}</h3><p>{t("Your neighbor gets $50 off their first month. You earn $50 after their first paid month, plus $10/mo they stay (up to 12 months).", 'Tu vecino recibe $50 de descuento en su primer mes. Tú recibes $50 después de su primer mes pagado, más $10 al mes mientras se quede (hasta 12 meses).')}</p></div>
      <div className="right"><div className="amount">$50<small>{t('+$10/mo', '+$10/mes')}</small></div><Link className="btn dark" to="/refer">{t('Share my link', 'Compartir mi enlace')} <ArrowUpRight /></Link></div>
    </section>
  );
}
