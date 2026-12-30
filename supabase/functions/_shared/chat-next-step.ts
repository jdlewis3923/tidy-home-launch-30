// What follows a price in the website chat (owner, Dec 30 2026): book this exact plan, get help enrolling, or
// get the quote by text. Pure: prices only from the quote engine; tested in src/test/chat-next-step.test.ts.
import { BILLED_MONTHLY, CLEANING_MONTHLY, SHINE_MONTHLY, cleaningSizeFromRange, type CanonCadence, type CanonSize, type CleaningSize } from './pricing-canon.ts';
import { quote, SERVED_ZIPS, type Quote, type QuoteFacts } from './quote-engine.ts';
import { bookingLink } from './sales-rules.ts';
import { easternHour, isWindowOpen, nextOpenWindow } from './sms-window.ts';

type Lang = 'en' | 'es';
export const CHAT_SMS_CONSENT_VERSION = '2026-12-30';
/** Exact consent wording shown next to the checkbox (mirrored in src/lib/chatNextStep.ts, parity-tested). */
export const CHAT_SMS_CONSENT: Record<Lang, string> = {
  en: 'Text me my quote and updates from Tidy at this number. Msg & data rates may apply. Reply STOP to opt out.',
  es: 'Envíame mi cotización y novedades de Tidy por texto a este número. Pueden aplicar tarifas de mensajes y datos. Responde STOP para cancelar.',
};
const CADS: CanonCadence[] = ['monthly', 'biweekly', 'weekly'];
const OFTEN: Record<CanonCadence, [string, string]> = { monthly: ['once a month', 'una vez al mes'], biweekly: ['every 2 weeks', 'cada 2 semanas'], weekly: ['every week', 'cada semana'] };
const NAME: Record<string, [string, string]> = { cleaning: ['House cleaning', 'Limpieza de casa'], lawn: ['Lawn care', 'Cuidado de la grama'], car: ['Car care, Shine Wash', 'Cuidado del carro, Lavado Shine'] };
const FROM: Record<string, number> = { cleaning: CLEANING_MONTHLY[1].monthly, lawn: BILLED_MONTHLY.lawn[1].monthly, car: SHINE_MONTHLY[1] };
const SIZE_ES: Record<string, string> = { Small: 'Pequeña', Standard: 'Estándar', Large: 'Grande', 'Size 1': 'Tamaño 1', 'Size 2': 'Tamaño 2', 'Size 3': 'Tamaño 3', 'sedan/coupe': 'sedán/cupé', 'SUV/crossover': 'SUV/crossover', 'truck/3-row SUV/van': 'camioneta/SUV de 3 filas/van' };
const usd = (n: number) => `$${n.toLocaleString('en-US')}`;
const sizeName = (s: string, es: boolean) => (es ? SIZE_ES[s] ?? s : s);

// ---- Out of area ----
export const OUT_OF_AREA_SAID = /doesn['’]?t serve|does not serve|don['’]?t serve|no da servicio|interest list|lista de inter[eé]s|waitlist/i;
/** The service ZIP Tidy does not serve, or null. A short message that is just a ZIP counts even if the facts were not read. */
export function outOfAreaZip(q: Quote | null, f: QuoteFacts | null, last: string): string | null {
  if (q?.in_area === false && f?.zip) return f.zip;
  if (q?.in_area === true || last.length > 60) return null;
  const zip = last.match(/\b3[2-4]\d{3}\b/)?.[0];
  return zip && !(SERVED_ZIPS as readonly string[]).includes(zip) ? zip : null;
}
export function outOfAreaReply(zip: string, es: boolean): string {
  return es
    ? `Gracias por escribirnos. Por ahora Tidy no da servicio${zip ? ` en el ${zip}` : ' en esa zona'}; hoy atendemos 33156, 33183 y 33186. ¿Quieres que te agreguemos a nuestra lista de interés${zip ? ` para el ${zip}` : ''}? Si es así, envíanos tu correo y te avisamos cuando Tidy esté disponible allí.`
    : `Thanks for reaching out. Tidy doesn't serve ${zip || 'that ZIP'} yet; today we serve 33156, 33183 and 33186. Would you like us to add you to our interest list${zip ? ` for ${zip}` : ''}? If so, send your email and we'll let you know when Tidy is available there.`;
}

// ---- Booking links ----
/** The monthly price /founding will show for a link: same rules as the page (bathrooms move cleaning up one size). Null = not a priced link. */
export function linkMonthly(url: string): number | null {
  const p = new URL(url).searchParams;
  const cad = Object.fromEntries((p.get('cad') ?? '').split(',').filter(Boolean).map((x) => x.split(':'))) as Record<string, CanonCadence>;
  let total = 0;
  for (const s of (p.get('svc') ?? '').split(',').filter(Boolean)) {
    if (s === 'c') {
      const size = cleaningSizeFromRange(Number(p.get('cs')) as CleaningSize, Number(p.get('cb') ?? 0));
      if (size === 'quote' || !cad.c) return null;
      total += CLEANING_MONTHLY[size][cad.c];
    } else if (s === 'l') {
      const size = Number(p.get('ls')) as CanonSize;
      if (!size || !cad.l) return null;
      total += BILLED_MONTHLY.lawn[size][cad.l];
    } else if (s === 'd') {
      const size = Number(p.get('ds')) as CanonSize;
      if (!size) return null;
      total += SHINE_MONTHLY[size];
    }
  }
  return total || null;
}

export type BookOption = { label: string; url: string; monthly: number | null };
/**
 * Links for exactly the quoted plan: one when the frequency is known, one per frequency when it is not.
 * A link is offered with a price only when /founding would show that same price. Size not confirmed = the
 * page with ZIP and services filled in, and no price.
 */
export function bookOptions(q: Quote, f: QuoteFacts, es: boolean, src = 'web_chat'): BookOption[] {
  if (q.in_area !== true || !f.zip) return [];
  if (q.status === 'verified' && !q.escalate.length) {
    const open = q.lines.some((l) => !l.cadence);
    const out: BookOption[] = [];
    for (const c of open ? CADS : [null]) {
      const full = quote({ ...f, cleaning_cadence: f.cleaning_cadence ?? c, lawn_cadence: f.lawn_cadence ?? c });
      const of = (s: string) => full.lines.find((l) => l.service === s);
      const url = bookingLink(f.zip, {
        services: full.lines.map((l) => l.service), cleaning_size: of('cleaning')?.size, bathrooms: f.bathrooms, cleaning_cadence: of('cleaning')?.cadence,
        lawn_size: of('lawn')?.size, lawn_cadence: of('lawn')?.cadence, car_size: of('car')?.size,
      }, src);
      if (!url || full.monthly_total === null || linkMonthly(url) !== full.monthly_total) continue;
      const often = c ? (es ? OFTEN[c][1] : OFTEN[c][0]) : '';
      out.push({ url, monthly: full.monthly_total, label: `${often ? `${often[0].toUpperCase()}${often.slice(1)} · ` : ''}${usd(full.monthly_total)}${es ? ' al mes' : '/month'}` });
    }
    if (out.length) return out;
  }
  const url = bookingLink(f.zip, { services: f.services ?? [] }, src) ?? `https://jointidy.co/founding?zip=${f.zip}&src=${src}`;
  return [{ url, monthly: null, label: es ? 'Elegir mi tamaño y ver mi precio' : 'Choose my size and see my price' }];
}

/** Each quoted line in words, prices straight from the engine. */
export function planLines(q: Quote, f: QuoteFacts, es: boolean): string[] {
  const i = es ? 1 : 0, mo = es ? ' al mes' : '/month';
  const out = q.lines.map((l) => {
    const price = (o: { cadence: CanonCadence; monthly: number }, k: number) => {
      const hi = l.range_high?.options[k];
      return `${usd(o.monthly)}${hi ? `-${usd(hi.monthly)}` : ''}${mo}`;
    };
    const opts = l.service === 'car'
      ? `${price(l.options[0], 0)}, ${es ? '2 lavados al mes' : '2 washes a month'}`
      : l.options.map((o, k) => `${price(o, k)} ${es ? '' : 'for service '}${OFTEN[o.cadence][i]}${o.cadence !== 'monthly' && !l.range_high ? ` (${es ? 'aprox.' : 'about'} ${usd(o.per_visit_approx)} ${es ? 'por visita' : 'per visit'})` : ''}`.replace(/ {2}/g, ' ')).join('; ');
    return `${NAME[l.service][i]}, ${l.range_high ? `${sizeName(l.size_name, es)} ${es ? 'o' : 'or'} ${sizeName(l.range_high.size_name, es)}${es ? ' (estimado)' : ' (estimate)'}` : sizeName(l.size_name, es)}: ${opts}`;
  });
  for (const s of f.services ?? []) if (!q.lines.some((l) => l.service === s)) out.push(`${NAME[s][i]}: ${es ? 'desde' : 'from'} ${usd(FROM[s])}${mo}`);
  return out;
}

/** The text a visitor asked for: their quote, the link, how paying works, STOP. */
export function quoteText(q: Quote, f: QuoteFacts, es: boolean, foundingOpen: boolean, src = 'web_chat'): string {
  const options = bookOptions(q, f, es, src);
  // Several frequencies: one link with the size filled in; they pick the frequency on the page.
  const url = options.length > 1 ? options[0].url.replace(/&cad=[^&]*/, '') : options[0]?.url;
  const first = foundingOpen && q.monthly_total !== null ? Math.max(0, q.monthly_total - 50) : null;
  return [
    es ? `Tu cotización de Tidy para el ${f.zip}:` : `Your Tidy quote for ${f.zip}:`,
    ...planLines(q, f, es),
    ...(q.lines.length > 1 && q.monthly_total !== null ? [`Total: ${usd(q.monthly_total)}${es ? ' al mes' : '/month'}`] : []),
    ...(first !== null ? [es ? `Tu primer mes: ${usd(first)} con el crédito de $50.` : `Your first month: ${usd(first)} with the $50 credit.`] : []),
    es ? '$0 hoy. No se cobra nada hasta después de tu primera visita.' : '$0 today. Nothing is charged until after your first visit.',
    ...(url ? [`${es ? 'Verla y contratar' : 'See it and book'}: ${url}`] : []),
    es ? '¿Preguntas? Responde a este texto.' : 'Questions? Just reply to this text.',
    '— Tidy Customer Care',
    es ? 'Responde STOP para cancelar.' : 'Reply STOP to opt out.',
  ].join('\n');
}

/** Web-chat quote texts keep both rules: Tidy's texting window (Mon-Sat, closes 6 PM) and never before 9 AM ET. */
export function quoteReleaseAt(now = new Date()): Date {
  const at = isWindowOpen(now) ? now : nextOpenWindow(now);
  return easternHour(at) < 9 ? new Date(Math.floor(at.getTime() / 3600000) * 3600000 + 3600000) : at;
}

// ---- The reply itself ----
const CLOSE: Record<Lang, string> = {
  en: 'What works for you? Book your plan, have Customer Care help you enroll, or get this quote by text.',
  es: '¿Cómo quieres seguir? Contrata tu plan, pide que Customer Care te ayude a empezar o recibe esta cotización por texto.',
};
/** One next step at the end of a priced chat reply, in place of the text-message close ("Reply YES..."). */
export function withNextStep(reply: string, es: boolean): string {
  const core = reply
    .replace(/(?:Would you like (?:Tidy|us) to (?:start|set up)[^?]*\?\s*)?Reply (?:YES|CONFIRM)\b[^.!]*[.!](?:\s*Nothing is charged today\.)?/gi, '')
    .replace(/(?:¿(?:Quieres|Te gustaría) que (?:Tidy|activemos|empecemos)[^?]*\?\s*)?Responde (?:S[IÍ]|CONFIRMO)(?![a-záéíóú])[^.!]*[.!](?:\s*Hoy no se cobra nada\.)?/gi, '')
    .replace(/(?:Would you like (?:Tidy|us) to (?:start|set up)|¿(?:Quieres|Te gustaría) que Tidy empiece)[^?]*\?/gi, '')
    .replace(/\s*[—–-]\s*Tidy Customer Care\s*$/, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return `${core}\n\n${CLOSE[es ? 'es' : 'en']}\n— Tidy Customer Care`;
}
export const showsPrice = (reply: string) => /\$\s?[1-9]/.test(reply);
