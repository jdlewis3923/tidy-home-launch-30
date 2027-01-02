import '../_shared/http.ts';
// Tidy — public, read-only quote endpoint (owner rule, Jan 1 2027): the ONE place every channel (LSA, Meta,
// SMS, email, Customer Care, scheduled agents) gets a customer's price and booking link. Nobody types a price.
// Facts in (ZIP, service, size, frequency) -> the checkout canon's quote, live offer state from the database
// (founding credit only while founding_offer_open(zip); Tidy Appreciation only while its switch is on and the
// customer raised it), paste-ready EN/ES price lines and a /founding link that opens their exact plan.
// Writes nothing and returns no customer data.
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { quote, quoteBrief, askForNeeds, type QuoteFacts, type Quote } from '../_shared/quote-engine.ts';
import { liveOffers } from '../_shared/quote-facts.ts';
import { bookingLink } from '../_shared/sales-rules.ts';
import { loadAvailability, availabilityLines } from '../_shared/service-availability.ts';

const CADS = ['monthly', 'biweekly', 'weekly'] as const;
const VEHICLES = ['sedan', 'coupe', 'suv', 'crossover', 'truck', 'suv3row', 'van'] as const;
const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
const cad = (v: unknown) => (CADS as readonly string[]).includes(String(v)) ? String(v) as QuoteFacts['cleaning_cadence'] : null;
const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

const SVC: Record<string, [string, string]> = { cleaning: ['House cleaning', 'Limpieza del hogar'], lawn: ['Lawn care', 'Cuidado de la grama'], car: ['Car care, Shine Wash', 'Cuidado del carro, Lavado Shine'] };
const CAD_WORDS: Record<string, [string, string]> = { monthly: ['once a month', 'una vez al mes'], biweekly: ['every 2 weeks (26 visits a year)', 'cada 2 semanas (26 visitas al año)'], weekly: ['weekly (52 visits a year)', 'semanal (52 visitas al año)'] };
const SIZE_ES: Record<string, string> = { 'Size 1': 'Tamaño 1', 'Size 2': 'Tamaño 2', 'Size 3': 'Tamaño 3', Estate: 'Estate', 'Estate Plus': 'Estate Plus', Small: 'Pequeña', Standard: 'Estándar', Large: 'Grande', 'sedan/coupe': 'sedán/coupé', 'SUV/crossover': 'SUV/crossover', 'truck/3-row SUV/van': 'camioneta/SUV de 3 filas/van' };

function lines(q: Quote, es: boolean): string[] {
  const i = es ? 1 : 0; const out: string[] = [];
  for (const l of q.lines) {
    const size = es ? SIZE_ES[l.size_name] ?? l.size_name : l.size_name;
    for (const [k, o] of l.options.entries()) {
      const hi = l.range_high?.options[k];
      const unit = l.service === 'car' ? (es ? 'lavado' : 'wash') : (es ? 'visita' : 'visit');
      const freq = l.service === 'car' ? (es ? '2 lavados al mes' : '2 washes a month') : CAD_WORDS[o.cadence][i];
      const price = hi ? `${money(o.monthly)}–${money(hi.monthly)}${es ? '/mes' : '/month'}` : `${money(o.monthly)}${es ? '/mes' : '/month'}`;
      const per = hi ? `${money(o.per_visit_approx)}–${money(hi.per_visit_approx)}` : money(o.per_visit_approx);
      const est = l.size_estimated || hi ? (es ? ' (estimado; se confirma antes de contratar)' : ' (estimate; confirmed before booking)') : '';
      out.push(`${SVC[l.service][i]}, ${hi ? `${size} ${es ? 'o' : 'or'} ${es ? SIZE_ES[l.range_high!.size_name] ?? l.range_high!.size_name : l.range_high!.size_name}` : size}, ${freq}: ${price} ${es ? 'de membresía' : 'membership'} (${es ? 'aprox.' : 'about'} ${per} ${es ? 'por' : 'per'} ${unit}${o.cadence === 'monthly' && l.service !== 'car' ? '' : es ? ', promedio del año' : ', averaged over the year'})${est}`);
    }
  }
  if (q.monthly_total !== null && q.lines.length > 1) out.push(`${es ? 'Total mensual' : 'Monthly total'}: ${money(q.monthly_total)}${es ? '/mes' : '/month'}`);
  if (q.monthly_total !== null && q.founding_credit > 0) out.push(es ? `Primer mes: ${money(q.first_month!)} con el crédito de $50 de Founding Home.` : `First month: ${money(q.first_month!)} with the $50 Founding Home credit.`);
  if (q.appreciation) out.push(es
    ? `Con Tidy Appreciation (10%): ${money(q.appreciation.monthly_after)}/mes ${q.appreciation.starts === 'month_2' ? 'desde el segundo mes' : 'desde el primer mes'}.`
    : `With Tidy Appreciation (10%): ${money(q.appreciation.monthly_after)}/month ${q.appreciation.starts === 'month_2' ? 'from month two' : 'from month one'}.`);
  return out;
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'POST facts as JSON' }, 405);
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!b || typeof b !== 'object') return jsonResponse({ ok: false, error: 'invalid json' }, 400);
  const lang = b.lang === 'es' ? 'es' : 'en';
  const src = typeof b.src === 'string' && /^[a-z0-9-]{1,40}$/.test(b.src) ? b.src : 'quote';
  const zip = typeof b.zip === 'string' && /^\d{5}$/.test(b.zip) ? b.zip : null;
  const services = Array.isArray(b.services) ? [...new Set((b.services as unknown[]).map(String).map((s) => s === 'detailing' ? 'car' : s).filter((s) => ['cleaning', 'lawn', 'car'].includes(s)))] : [];
  const lawnSize = [1, 2, 3].includes(Number(b.lawn_size)) ? Number(b.lawn_size) as 1 | 2 | 3 : null;
  const vehicle = (VEHICLES as readonly string[]).includes(String(b.vehicle)) ? String(b.vehicle) as QuoteFacts['vehicle'] : null;
  const [live, avail] = await Promise.all([liveOffers(zip), loadAvailability()]);
  const facts: QuoteFacts = {
    zip, services, home_sqft: num(b.home_sqft), bedrooms: num(b.bedrooms), bathrooms: num(b.bathrooms),
    cleaning_cadence: cad(b.cleaning_cadence), lawn_sqft: num(b.lawn_sqft), lawn_size: lawnSize, lawn_cadence: cad(b.lawn_cadence),
    lawn_lot_sqft: num(b.lawn_lot_sqft), vehicle,
    founding_eligible: live.founding, appreciation_requested: b.appreciation_requested === true, appreciation_live: live.appreciation,
    availability: avail,
  };
  const q = quote(facts);
  // A link only when every requested service is priced and nothing needs a custom quote.
  const priced = q.in_area === true && q.bookable && !q.escalate.length && services.length > 0 && services.every((s) => q.lines.some((l) => l.service === s));
  const line = (s: string) => q.lines.find((l) => l.service === s);
  let link = priced ? bookingLink(zip, {
    services, cleaning_size: line('cleaning')?.size ?? null, bathrooms: facts.bathrooms ?? null, cleaning_cadence: line('cleaning')?.cadence ?? null,
    lawn_size: line('lawn')?.size ?? null, lawn_cadence: line('lawn')?.cadence ?? null, car_size: line('car')?.size ?? null,
  }, src) : null;
  const gifts = Array.isArray(b.gifts) ? (b.gifts as unknown[]).map(String) : [];
  if (link && gifts.length && services.length > 1) link = link.replace('&src=', `&gifts=${encodeURIComponent(gifts.slice(0, 2).join(',')).replace(/%2C/g, ',')}&src=`);
  // Custom-quote intake (owner rule Jan 1 2027): an oversized home or lawn gets the site's own custom-quote path
  // (walkthrough for cleaning, measurement for lawn): $0 today, recorded as a booking with custom_quote, owner alerted.
  const cleaningQuote = q.escalate.some((e) => e.startsWith('cleaning')), lawnQuote = q.escalate.some((e) => e.startsWith('lawn'));
  const customQuoteLink = q.in_area === true && q.bookable && (cleaningQuote || lawnQuote) ? bookingLink(zip, {
    services, cleaning_quote: cleaningQuote, cleaning_size: line('cleaning')?.size ?? null, bathrooms: facts.bathrooms ?? null, cleaning_cadence: line('cleaning')?.cadence ?? null,
    lawn_quote: lawnQuote, lawn_size: line('lawn')?.size ?? null, lawn_cadence: line('lawn')?.cadence ?? null, car_size: line('car')?.size ?? null,
  }, src) + (lang === 'es' ? '&lang=es' : '') : null;
  if (link && q.appreciation) link += '&appr=1';
  if (link && lang === 'es') link += '&lang=es';
  return jsonResponse({
    ok: true,
    status: q.status, in_area: q.in_area,
    founding_credit_active: q.in_area !== false && q.founding_credit > 0, appreciation_active: live.appreciation,
    // Outside the served ZIPs nothing is quoted (owner rule: never promise what Tidy doesn't serve).
    price_lines: q.in_area === false ? [] : lines(q, lang === 'es'),
    out_of_area_lines: q.in_area === false ? (lang === 'es'
      ? ['Por ahora Tidy atiende Pinecrest (33156), Kendall (33183) y Kendall West (33186).', 'Podemos avisarte cuando lleguemos a tu zona.']
      : ['Tidy currently serves Pinecrest (33156), Kendall (33183) and Kendall West (33186).', 'We can let you know when we reach your area.']) : [],
    availability_lines: availabilityLines(avail, services, lang),
    bookable: q.bookable,
    ask_for: askForNeeds(q.needs, lang),
    custom_quote: q.escalate,
    custom_quote_link: customQuoteLink,
    custom_quote_lines: customQuoteLink ? (lang === 'es'
      ? [cleaningQuote ? 'Para casas de más de 7,000 pies² programamos una visita breve para confirmar tu precio.' : 'Para más de 12,000 pies² de grama medimos tu terreno para confirmar tu precio.', 'Reserva sin costo hoy; no se cobra nada hasta que confirmes el precio.']
      : [cleaningQuote ? 'Homes over 7,000 sq ft get a quick walkthrough to confirm the price.' : 'Lawns over 12,000 sq ft of grass are measured to confirm the price.', 'Book with $0 today; nothing is charged until you confirm the price.']) : [],
    booking_link: link,
    allowed_amounts: q.allowed_amounts,
    brief: quoteBrief(q),
    quote: q,
  });
});
