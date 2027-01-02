// Reservation confirmation + convert-invite copy. Dates come from launch_config (passed in as cfg).
import { renderV3 } from './email-v3-kinds.ts';
import { RESERVATION_SERVICE_LABEL, fmtLaunchDate, firstVisitOn, launchScope, startsLine, type LaunchConfig, type ReservableService } from './launch.ts';
import { TEXT_SIGN } from './customer-text-sign.ts';
import { tidyEmailShell, TIDY_SITE } from './email-brand.ts';
import { nextdoorEmailBlock } from './nextdoor-ask.ts';
import { SHARE_SEND, SHARE_TITLE, referralPath, referralUrl, shareMessage, whatsappShareHref, type ShareLang } from './referral-share.ts';
import { reservationV2Html, escapeEmail, emailServiceName, type ReservationEmailPlan, type EmailScopeRow } from './reservation-email-v2.ts';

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
/** Book now (Dec 21 2026): no date is named; the card is asked for 48 hours before the confirmed first visit. */
export function nextSteps(_cfg: LaunchConfig, _services: string[]) {
  return [
    ['Now', "you're booked. No card, nothing to pay."],
    ['Next', 'Tidy Customer Care texts you to confirm your first visit day.'],
    ['48 hours before', 'confirm your plan and add your card. Nothing is charged until after your first visit, then on the same date each month.'],
  ] as const;
}

export function reservationConfirmEmail(r: { first_name: string; services: string[]; waitlist_services: string[]; preferred_day: string; preferred_time: string }, cfg: LaunchConfig, scopeHtml = '', referralCode?: string | null, nextdoor = false) {
  const reserved = r.services.filter((s) => !r.waitlist_services.includes(s));
  const steps = nextSteps(cfg, r.services).map(([w, t]) => `<tr><td style="padding:10px 0;border-top:1px solid #e9eff7;vertical-align:top;width:150px"><b style="color:#0f172a">${esc(w)}</b></td><td style="padding:10px 0;border-top:1px solid #e9eff7">${esc(t)}</td></tr>`).join('');
  const wl = r.waitlist_services.length
    ? `<p>The founding group for ${esc(r.waitlist_services.map(svcLabel).join(' and '))} is full, so you're first on the waitlist for it.</p>` : '';
  const subject = reserved.length ? "You're booked with Tidy." : `${r.first_name}, you're on the waitlist`;
  const html = tidyEmailShell({ member: true,
    heading: reserved.length ? "You're booked." : "You're on the waitlist.",
    eyebrow: 'Founding member · booking',
    previewText: `${startsLine(cfg, 'en', r.services, 'long', true)}.`,
    bodyHtml: `<p>Hi ${esc(r.first_name)},</p>${referralCode ? referralEmailBlock(referralCode, 'en', 'margin:10px 0') : ''}${referralCode && nextdoor ? nextdoorEmailBlock(referralCode, 'en') : ''}${reserved.length ? `<p><b>Booked:</b> ${esc(reserved.map(svcLabel).join(', '))} · preferred ${esc(r.preferred_day)} ${r.preferred_time === 'morning' ? 'mornings' : 'afternoons'}.</p>` : ''}${wl}<p style="margin:18px 0 4px"><b style="color:#0f172a">Here's what happens next:</b></p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font:14px/1.5 Arial,sans-serif;color:#475569">${steps}</table><p style="margin-top:18px">No card today, nothing to pay now.</p><p>Questions any time: <a href="mailto:hello@jointidy.co">hello@jointidy.co</a> or (786) 829-1141.</p>${scopeHtml}`,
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
/** Approved confirmation text (owner, Dec 21 2026). The signature is part of the approved wording, so the sender does not add another. */
export function reservationConfirmSms(first: string, cfg: LaunchConfig, services: string[], lang: 'en' | 'es' = 'en', partner?: string | null, referralCode?: string | null) {
  const withPartner = reservationConfirmSmsPartner(first, cfg, services, lang, partner);
  return referralCode ? `${withPartner}\n\n${referralLine(referralCode, lang)}` : withPartner;
}
function reservationConfirmSmsPartner(first: string, cfg: LaunchConfig, services: string[], lang: 'en' | 'es', partner?: string | null) {
  const base = reservationConfirmSmsBase(first, cfg, services, lang);
  if (!partner) return base;
  return base.replace(/ (Questions|Preguntas):/, lang === 'es' ? ` Cortesía de ${partner}: $50 de crédito en tu primer mes. $1:` : ` Courtesy of ${partner}: $50 credit on your first month. $1:`);
}
function reservationConfirmSmsBase(first: string, _cfg: LaunchConfig, _services: string[], lang: 'en' | 'es' = 'en') {
  return lang === 'es'
    ? `¡Hola ${first}! Tu Tidy ya está contratado. Programamos las primeras visitas en el orden en que los miembros contratan, y Tidy Customer Care te escribirá para confirmar tu día antes de cobrar nada. $0 hoy, sin tarjeta. Preguntas: (786) 829-1141. ${TEXT_SIGN.es}`
    : `Hi ${first}! You're booked with Tidy. We schedule first visits in the order members book, and Tidy Customer Care will text you to confirm your day before anything is charged. $0 today, no card. Questions: (786) 829-1141. ${TEXT_SIGN.en}`;
}

const DAY_ES: Record<string, string> = { Monday: 'lunes', Tuesday: 'martes', Wednesday: 'miércoles', Thursday: 'jueves', Friday: 'viernes', Saturday: 'sábado' };
const windowEs = (w: string) => w.replace(/mornings?/gi, 'por la mañana').replace(/afternoons?/gi, 'por la tarde');
/** "Monday, January 18" for the member's own confirmed date (never the public start line); else the weekday. */
export function visitDayLabel(r: { first_visit_on?: string | null; assigned_day: string }, es: boolean): string {
  if (r.first_visit_on) return fmtLaunchDate(r.first_visit_on, es ? 'es' : 'en');
  return es ? (DAY_ES[r.assigned_day] ?? r.assigned_day) : r.assigned_day;
}
/** Approved 48-hour checkout text (owner, Dec 21 2026). */
export function convertSms(r: { first_name: string; lang?: string | null; first_visit_on?: string | null; assigned_day: string; assigned_window: string }, link: string, extra = ''): string {
  const es = r.lang === 'es';
  return es
    ? `¡Hola ${r.first_name}! Tu visita de Tidy es el ${visitDayLabel(r, true)}, ${windowEs(r.assigned_window)}. Confirma aquí: ${link}. No se cobra nada hasta después de tu visita, y si tu primera visita no te encanta, es gratis.${extra} ${TEXT_SIGN.es}`
    : `Hi ${r.first_name}! Your Tidy visit is ${visitDayLabel(r, false)}, ${r.assigned_window}. Confirm here: ${link}. Nothing is charged until after your visit, and if you don't love your first visit, it's free.${extra} ${TEXT_SIGN.en}`;
}
/** The one reminder, 24 hours before an unconfirmed first visit. */
export function convertReminder(r: { first_name: string; lang?: string | null; first_visit_on?: string | null; assigned_day: string; assigned_window: string }, link: string) {
  const es = r.lang === 'es';
  const day = visitDayLabel(r, es), win = es ? windowEs(r.assigned_window) : r.assigned_window;
  const text = es
    ? `Tu visita de Tidy es el ${day}, ${win}. Confirma tu plan para que tu Pro de Tidy pueda llegar. No se cobra nada hasta después de tu visita.`
    : `Your Tidy visit is ${day}, ${win}. Confirm your plan so your Tidy Pro can come. Nothing is charged until after your visit.`;
  return {
    subject: es ? `${r.first_name}, confirma tu visita de Tidy` : `${r.first_name}, confirm your Tidy visit`,
    text, cta: link, ctaLabel: es ? 'Confirmar y añadir tarjeta' : 'Confirm & add card',
    sms: es ? `¡Hola ${r.first_name}! ${text} Confirma aquí: ${link}. ${TEXT_SIGN.es}` : `Hi ${r.first_name}! ${text} Confirm here: ${link}. ${TEXT_SIGN.en}`,
  };
}

/**
 * The convert invite. `blackouts` are no-visit dates (Thanksgiving): a member whose day
 * falls on one is told their real first visit, a week later, on the same weekday.
 * `carWaiting`: the car part waits for its own date and joins the same bill later; `'full'` = car care is at capacity (priority list).
 */
export function convertEmail(r: ReservationEmailPlan & { assigned_day: string; assigned_window: string; assigned_pro_first_name: string; first_visit_on?: string | null; services?: string[] }, link: string, cfg: LaunchConfig, blackouts: string[] = [], carWaiting: boolean | 'full' = false, scopeRows: EmailScopeRow[] = []) {
  const es = r.lang === 'es';
  const services = (r.services ?? r.lines?.map(l => l.service) ?? []).filter(s => !carWaiting || launchScope(s) !== 'car');
  const startIso = firstDate(cfg, services);
  // The admin-confirmed date wins; older invites fall back to the member's weekday on or after the internal earliest day.
  const actual = r.first_visit_on ?? (startIso ? firstVisitOn(startIso, r.assigned_day, blackouts) : null);
  const day = visitDayLabel(r, es);
  const heading = es ? `Tu visita de Tidy es el ${day}` : `Your Tidy visit is ${day}`;
  const car = carWaiting === 'full' ? (es ? ' El cuidado del carro está completo por ahora. Estás en la lista prioritaria y lo añadiremos a la misma factura cuando se abra un cupo.' : " Car care is full right now. You are on the priority list, and we'll add it to this same bill when a spot opens.") : carWaiting ? (es ? ' El cuidado del carro empieza después. Lo añadiremos a la misma factura cuando empiece.' : " Car care starts later. We'll add it to this same bill when it starts.") : '';
  // Card saved at confirm; the first month is charged only after the first visit is completed.
  const payment = es ? 'Confirma y añade tu tarjeta. No se cobra nada hasta después de tu visita, y si tu primera visita no te encanta, es gratis.' : "Confirm and add your card. Nothing is charged until after your visit, and if you don't love your first visit, it's free.";
  const visit = `<tr><td class="pad" style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#EEF3FA" style="background:#EEF3FA;border-radius:14px"><tr><td bgcolor="#E2EBF7" style="background:#E2EBF7;border-radius:14px 14px 0 0;padding:14px 20px;font:800 13px Montserrat,Arial,sans-serif;letter-spacing:2.5px;color:#0B1F3A">${es?'TU VISITA':'YOUR VISIT'}</td></tr><tr><td style="padding:18px 20px;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#334155"><b>${escapeEmail(day)}</b> · ${escapeEmail(es?windowEs(r.assigned_window):r.assigned_window)}<br>${es?'Tu Pro de Tidy':'Your Tidy Pro'}: <b>${escapeEmail(r.assigned_pro_first_name)}</b></td></tr></table></td></tr>`;
  void visit; void scopeRows; void payment;
  // Owner V3 mockup 03 (Dec 22 2026): date card, arrival window, secure payment, Confirm and add card.
  const on = actual ? actual.match(/(\d{4})-(\d{2})-(\d{2})/) : null;
  const mon = on ? (es ? ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'] : ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'])[Number(on[2]) - 1] : undefined;
  const svc = (r.lines?.filter(l=>services.includes(l.service)) ?? []).map(l => emailServiceName(l.service, es)).join(' + ') || undefined;
  const html = renderV3('03', es ? 'es' : 'en', { first: r.first_name, mon, day: on ? String(Number(on[3])) : undefined, window: es ? windowEs(r.assigned_window) : r.assigned_window, service: svc, url: link, note: car.trim() || undefined, subject: es?`${r.first_name}, confirma tu visita de Tidy`:`${r.first_name}, confirm your Tidy visit` }).html;
  return {subject:es?`${r.first_name}, confirma tu visita de Tidy`:`${r.first_name}, confirm your Tidy visit`,html,sms:convertSms(r, link, car),first_visit:actual};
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
export function foundingConfirmEmail(r: ReservationEmailPlan & { account_url?: string | null }, cfg: LaunchConfig, scopeRows: EmailScopeRow[] = [], partner?: { name: string; creditCents: number } | null, referralCode?: string | null, nextdoor = false, carFull = false) {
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
 void paragraphs; void scopeRows;
 // Owner V3 mockup 01 (Dec 22 2026). Partner credit and a full car line stay as one plain note.
 const note = [partner ? (es?`Cortesía de ${partner.name}: $${partner.creditCents/100} de crédito en tu primer mes.`:`Courtesy of ${partner.name}: $${partner.creditCents/100} member credit on your first month.`) : '', carFull ? (es ? 'El cuidado del carro está completo por ahora. Estás en la lista prioritaria y te contactaremos cuando se abra un cupo.' : "Car care is full right now. You are on the priority list for it, and we'll contact you when a spot opens.") : ''].filter(Boolean).join(' ');
 const plan = (r.lines ?? []).map(l => ({ cleaning: es?'Casa':'Home', lawn: es?'grama':'lawn' } as Record<string,string>)[l.service] ?? (es?'carro':'car')).join(' + ');
 const subject = es ? 'Tu Tidy ya está contratado.' : "You're booked with Tidy.";
 return { subject,
 html: renderV3('01', es ? 'es' : 'en', { first: r.first_name, plan: plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : undefined, price: !r.custom_quote && typeof r.monthly_cents === 'number' ? `$${Math.round(r.monthly_cents/100)}` : undefined, url: r.account_url ?? 'https://jointidy.co/dashboard', activate_url: r.account_url ?? undefined, note: note || undefined, subject, preview: line || subject }).html };
}
