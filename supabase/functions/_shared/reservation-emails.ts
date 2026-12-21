// Reservation confirmation + convert-invite copy. Dates come from launch_config (passed in as cfg).
import { RESERVATION_SERVICE_LABEL, CAR_OPENS_LINE, START_PENDING_LINE, startDatePublic, fmtLaunchDate, firstVisitOn, launchScope, startsLine, type LaunchConfig, type ReservableService } from './launch.ts';
import { tidyEmailShell, TIDY_SITE } from './email-brand.ts';
import { nextdoorEmailBlock } from './nextdoor-ask.ts';
import { SHARE_SEND, SHARE_TITLE, referralPath, referralUrl, shareMessage, whatsappShareHref, type ShareLang } from './referral-share.ts';
import { reservationV2Html, escapeEmail, type ReservationEmailPlan, type EmailScopeRow } from './reservation-email-v2.ts';

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const svcLabel = (s: string) => RESERVATION_SERVICE_LABEL[s as ReservableService] ?? s;

/** The earliest first-visit date among these services; null when only car care is reserved and it has no date. */
function firstDate(cfg: LaunchConfig, services: string[]): string | null {
  const ds = (services.length ? services : ['cleaning']).map((s) => cfg[launchScope(s)]?.first_visit_date).filter(Boolean) as string[];
  return ds.sort()[0] ?? null;
}
export function confirmationWeek(cfg: LaunchConfig, services: string[], now = new Date()): string | null {
  const today = now.toISOString().slice(0, 10);
  const ds = (services.length ? services : ['cleaning']).map((s) => cfg[launchScope(s)]?.conversion_date).filter(Boolean) as string[];
  const conversion = ds.sort()[0];
  if (conversion && conversion >= today) return conversion;
  const first = firstDate(cfg, services);
  if (!first) return null;
  const weekBefore = new Date(`${first}T12:00:00Z`);
  weekBefore.setUTCDate(weekBefore.getUTCDate() - 7);
  const date = weekBefore.toISOString().slice(0, 10);
  return date >= today ? date : null;
}
function conversionMonth(cfg: LaunchConfig, services: string[], lang: 'en' | 'es' = 'en'): string {
  const week = startDatePublic(cfg) ? confirmationWeek(cfg, services) : null;
  return week ? fmtLaunchDate(week, lang, 'short') : '';
}
export function nextSteps(cfg: LaunchConfig, services: string[]) {
  const month = conversionMonth(cfg, services);
  return [
    ['Now', 'we hold your spot and your preferred day.'],
    [month ? `Week of ${month}` : firstDate(cfg, services) ? 'Before your first visit' : 'When car care opens', 'Confirm and add your card. Your first month is charged when you confirm, then on the same date each month.'],
    [startsLine(cfg, 'en', services, 'long', true), 'your first visit.'],
  ] as const;
}

export function reservationConfirmEmail(r: { first_name: string; services: string[]; waitlist_services: string[]; preferred_day: string; preferred_time: string }, cfg: LaunchConfig, scopeHtml = '', referralCode?: string | null, nextdoor = false) {
  const reserved = r.services.filter((s) => !r.waitlist_services.includes(s));
  const steps = nextSteps(cfg, r.services).map(([w, t]) => `<tr><td style="padding:10px 0;border-top:1px solid #e9eff7;vertical-align:top;width:150px"><b style="color:#0f172a">${esc(w)}</b></td><td style="padding:10px 0;border-top:1px solid #e9eff7">${esc(t)}</td></tr>`).join('');
  const wl = r.waitlist_services.length
    ? `<p>The founding group for ${esc(r.waitlist_services.map(svcLabel).join(' and '))} is full, so you're first on the waitlist for it.</p>` : '';
  const subject = reserved.length ? `${r.first_name}, you're reserved` : `${r.first_name}, you're on the waitlist`;
  const html = tidyEmailShell({ member: true,
    heading: reserved.length ? "You're reserved." : "You're on the waitlist.",
    eyebrow: 'Founding member · visit reservation',
    previewText: `${startsLine(cfg, 'en', r.services, 'long', true)}.`,
    bodyHtml: `<p>Hi ${esc(r.first_name)},</p>${referralCode ? referralEmailBlock(referralCode, 'en', 'margin:10px 0') : ''}${referralCode && nextdoor ? nextdoorEmailBlock(referralCode, 'en') : ''}${reserved.length ? `<p><b>Reserved:</b> ${esc(reserved.map(svcLabel).join(', '))} · preferred ${esc(r.preferred_day)} ${r.preferred_time === 'morning' ? 'mornings' : 'afternoons'}.</p>` : ''}${wl}<p style="margin:18px 0 4px"><b style="color:#0f172a">Here's what happens next:</b></p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font:14px/1.5 Arial,sans-serif;color:#475569">${steps}</table><p style="margin-top:18px">No card today, nothing to pay now.</p><p>Questions any time: <a href="mailto:hello@jointidy.co">hello@jointidy.co</a> or (786) 829-1141.</p>${scopeHtml}`,
    ctaUrl: TIDY_SITE, ctaLabel: 'Visit Tidy',
  });
  return { subject, html };
}

/** Give $50 / Get $50: the member's own link and the forwardable message, placed in the first lines. */
export const referralLink = referralPath;
export const referralLine = (code: string, lang: ShareLang) => `${SHARE_TITLE[lang]}. ${SHARE_SEND[lang]} ${shareMessage(lang, referralPath(code))}`;
/** Email block with the same message, shown first under the heading. */
export function referralEmailBlock(code: string, lang: ShareLang, pStyle: string) {
  const url = referralUrl(code);
  const quoted = esc(shareMessage(lang, '\u0001')).replace('\u0001', `<a href="${url}" style="color:#2563EB">${referralPath(code)}</a>`);
  return `<p class="f" style="${pStyle}"><b>${SHARE_TITLE[lang]}.</b> ${SHARE_SEND[lang]}<br>&ldquo;${quoted}&rdquo;<br><a href="${esc(whatsappShareHref(shareMessage(lang, url)))}" style="color:#2563EB;font-weight:700">${lang === 'es' ? 'Enviar por WhatsApp' : 'Send on WhatsApp'}</a></p>`;
}
export function reservationConfirmSms(first: string, cfg: LaunchConfig, services: string[], lang: 'en' | 'es' = 'en', partner?: string | null, referralCode?: string | null) {
  const withPartner = reservationConfirmSmsPartner(first, cfg, services, lang, partner);
  if (!referralCode) return withPartner;
  const share = referralLine(referralCode, lang);
  const cut = withPartner.match(/(reserved|reservado)\. /);
  if (!cut || cut.index === undefined) return `Tidy: ${share}\n\n${withPartner.replace(/^Tidy: /, '')}`;
  const at = cut.index + cut[0].length;
  return `${withPartner.slice(0, at)}${share}\n\n${withPartner.slice(at)}`;
}
function reservationConfirmSmsPartner(first: string, cfg: LaunchConfig, services: string[], lang: 'en' | 'es', partner?: string | null) {
  const base = reservationConfirmSmsBase(first, cfg, services, lang);
  if (!partner) return base;
  return base.replace(/ (Questions|Preguntas):/, lang === 'es' ? ` Cortesía de ${partner}: $50 de crédito en tu primer mes. $1:` : ` Courtesy of ${partner}: $50 credit on your first month. $1:`);
}
function reservationConfirmSmsBase(first: string, cfg: LaunchConfig, services: string[], lang: 'en' | 'es' = 'en') {
  const month = conversionMonth(cfg, services, lang);
  if (!firstDate(cfg, services)) {
    return lang === 'es'
      ? `Tidy: ${first}, tu lugar está reservado. Nada que pagar ahora. ${CAR_OPENS_LINE.es}. Preguntas: (786) 829-1141`
      : `Tidy: ${first}, you're reserved. Nothing to pay now. ${CAR_OPENS_LINE.en}. Questions: (786) 829-1141`;
  }
  const timing = month
    ? (lang === 'es' ? `la semana del ${month}` : `the week of ${month}`)
    : (lang === 'es' ? 'antes de tu primera visita' : 'before your first visit');
  if (!startDatePublic(cfg) && !(cfg.car?.start_date_public === true && services.some(s => launchScope(s) === 'car'))) {
    return lang === 'es'
      ? `Tidy: ${first}, tu lugar está reservado. Nada que pagar ahora. ${START_PENDING_LINE.es}. Preguntas: (786) 829-1141`
      : `Tidy: ${first}, you're reserved. Nothing to pay now. ${START_PENDING_LINE.en}. Questions: (786) 829-1141`;
  }
  return lang === 'es'
    ? `Tidy: ${first}, tu lugar está reservado. Confirmaremos tu Pro de Tidy, día y horario ${timing}. Nada que pagar ahora. ${startsLine(cfg, 'es', services, 'long', true)}. Preguntas: (786) 829-1141`
    : `Tidy: ${first}, you're reserved. We'll confirm your Tidy Pro, day and time ${timing}. Nothing to pay now. ${startsLine(cfg, 'en', services, 'long', true)}. Questions: (786) 829-1141`;
}

/**
 * The convert invite. `blackouts` are no-visit dates (Thanksgiving): a member whose day
 * falls on one is told their real first visit, a week later, on the same weekday.
 * `carWaiting`: the car part waits for its own date and joins the same bill later; `'full'` = car care is at capacity (priority list).
 */
export function convertEmail(r: ReservationEmailPlan & { assigned_day: string; assigned_window: string; assigned_pro_first_name: string; services?: string[] }, link: string, cfg: LaunchConfig, blackouts: string[] = [], carWaiting: boolean | 'full' = false, scopeRows: EmailScopeRow[] = []) {
  const es = r.lang === 'es';
  const services = (r.services ?? r.lines?.map(l => l.service) ?? []).filter(s => !carWaiting || launchScope(s) !== 'car');
  const startIso = firstDate(cfg, services);
  const actual = startIso ? firstVisitOn(startIso, r.assigned_day, blackouts) : null;
  const start = fmtLaunchDate(actual ?? startIso, es ? 'es' : 'en');
  const heading = startDatePublic(cfg) && start ? (es ? `Tu servicio Tidy empieza ${start}` : `Your Tidy service starts ${start}`) : (es ? 'Confirma tu servicio Tidy' : 'Confirm your Tidy service');
  const car = carWaiting === 'full' ? (es ? ' El cuidado del carro está completo por ahora. Estás en la lista prioritaria y lo añadiremos a la misma factura cuando se abra un cupo.' : " Car care is full right now. You are on the priority list, and we'll add it to this same bill when a spot opens.") : carWaiting ? (es ? ` El cuidado del auto empieza después: ${CAR_OPENS_LINE.es}. Lo añadiremos a la misma factura cuando empiece.` : ` Car care starts later: ${CAR_OPENS_LINE.en}. We'll add it to this same bill when it starts.`) : '';
  // Checkout currently collects the first invoice when the member confirms payment.
  const payment = es ? 'Confirma y añade tu tarjeta. Tu primer mes se cobra al confirmar, y luego en la misma fecha cada mes.' : 'Confirm and add your card. Your first month is charged when you confirm, then on the same date each month.';
  const line = `${r.first_name} — ${heading}. ${r.assigned_day}, ${r.assigned_window}, ${r.assigned_pro_first_name}. ${payment}${car}`;
  const dayEs: Record<string,string> = {Monday:'lunes',Tuesday:'martes',Wednesday:'miércoles',Thursday:'jueves',Friday:'viernes',Saturday:'sábado'};
  const windowEs = r.assigned_window.replace(/morning/gi,'por la mañana').replace(/afternoon/gi,'por la tarde');
  const visit = `<tr><td class="pad" style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#EEF3FA" style="background:#EEF3FA;border-radius:14px"><tr><td bgcolor="#E2EBF7" style="background:#E2EBF7;border-radius:14px 14px 0 0;padding:14px 20px;font:800 13px Montserrat,Arial,sans-serif;letter-spacing:2.5px;color:#0B1F3A">${es?'TU VISITA':'YOUR VISIT'}</td></tr><tr><td style="padding:18px 20px;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#334155"><b>${escapeEmail(es?(dayEs[r.assigned_day]??r.assigned_day):r.assigned_day)}</b> · ${escapeEmail(es?windowEs:r.assigned_window)}<br>${es?'Tu profesional':'Your Pro'}: <b>${escapeEmail(r.assigned_pro_first_name)}</b></td></tr></table></td></tr>`;
  const html = reservationV2Html({...r, lines:r.lines?.filter(l=>services.includes(l.service))}, {preview:heading, starts:startsLine(cfg,es?'es':'en',services,'long',true), heading, eyebrow:es?'CONFIRMA TU VISITA':'CONFIRM YOUR VISIT', convert:true, visit, scopeRows, ctaUrl:link, ctaLabel:es?'Confirmar y añadir tarjeta':'Confirm & add card', paragraphs:`<p class="f" style="margin:10px 0 0;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937">${escapeEmail(payment+car)}</p>`});
  return {subject:es?`${r.first_name}, confirma tu día y horario Tidy`:`${r.first_name}, confirm your Tidy day and time`,html,sms:`Tidy: ${line} ${link}`,first_visit:actual};
}

/** Every reservation send is written to the email history. */
// deno-lint-ignore no-explicit-any
export async function logEmail(admin: any, template: string, to: string, subject: string, res: { sent: boolean; reason?: string; messageId?: string | null }, by: string) {
  await admin.from('email_send_log').insert({
    channel: 'email', template_name: template, recipient: to, status: res.sent ? 'sent' : 'failed',
    error_message: res.sent ? null : (res.reason ?? 'unknown'), brevo_message_id: res.messageId ?? null,
    triggered_by: by, payload: { subject },
  });
}

// Founding and standard reservation confirmations share Justin's exact approved design.
export function foundingConfirmEmail(r: ReservationEmailPlan, cfg: LaunchConfig, scopeRows: EmailScopeRow[] = [], partner?: { name: string; creditCents: number } | null, referralCode?: string | null, nextdoor = false, carFull = false) {
 const es = r.lang === 'es';
 const line = startsLine(cfg, es ? 'es' : 'en', (r.lines ?? []).map(l=>l.service), 'long', true);
 const pStyle = 'margin:10px 0 0;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937';
 const refer = referralCode ? referralEmailBlock(referralCode, es ? 'es' : 'en', pStyle) : '';
 const base = `<p class="f" style="${pStyle}">${es?'Sin cargo hoy.':'No charge today.'} ${esc(line)}${line ? '.' : ''}</p>`;
 const partnerP = partner ? `<p class="f" style="${pStyle}"><b>${esc(es?`Cortesía de ${partner.name}: $${partner.creditCents/100} de crédito en tu primer mes.`:`Courtesy of ${partner.name}: $${partner.creditCents/100} member credit on your first month.`)}</b></p>` : '';
 // Nextdoor share card: only while the owner's switch is live.
 const nd = referralCode && nextdoor ? nextdoorEmailBlock(referralCode, es ? 'es' : 'en') : '';
 // Car care at capacity: the car part is on the priority list (set by the reservations capacity trigger).
 const fullP = carFull ? `<p class="f" style="${pStyle}">${es ? 'El cuidado del carro está completo por ahora. Estás en la lista prioritaria y te contactaremos cuando se abra un cupo.' : "Car care is full right now. You are on the priority list for it, and we'll contact you when a spot opens."}</p>` : '';
 const paragraphs = partner || refer || carFull ? refer + base + partnerP + fullP + nd : undefined;
 return { subject: es ? `${r.first_name}, tu lugar está reservado` : `${r.first_name}, you're reserved`,
 html: reservationV2Html(r, {preview:line, starts:line, heading:es?'Tu lugar está reservado.':"You're reserved.", paragraphs, eyebrow:r.founding?(es?'RESERVA FUNDADORA':'FOUNDING RESERVATION'):(es?'RESERVA':'RESERVATION'), scopeRows}) };
}
