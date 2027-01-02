// Tidy quote engine (owner rule, Dec 24 2026): every customer-facing price in a text, chat, follow-up,
// recovery or owner-sent quote comes from here, built only on the checkout canon (pricing-canon.ts).
// The AI never calculates a price: it receives this engine's verified quote, or the engine says what is
// missing and the assistant asks for it (or escalates). Pure — tested in src/test/quote-engine.test.ts.
import {
  BILLED_MONTHLY, CLEANING_MONTHLY, DEEP_CLEAN_PRICE, SHINE_MONTHLY, CAR_DETAIL_ONCE_PRICES,
  sizeFromHomeSqFt, sizeFromTurfSqFt, type CanonCadence, type CanonSize, type CleaningSize,
} from './pricing-canon.ts';

export const SERVED_ZIPS = ['33156', '33183', '33186'] as const;
export const FOUNDING_CREDIT = 50;
/** Policy (Dec 23 2026): every 2 weeks = 26 visits a year, weekly = 52, monthly = 12, at the flat monthly price. */
export const VISITS_PER_YEAR: Record<CanonCadence, number> = { monthly: 12, biweekly: 26, weekly: 52 };
const CLEANING_NAMES: Record<CleaningSize, string> = { 1: 'Size 1', 2: 'Size 2', 3: 'Size 3', 4: 'Estate', 5: 'Estate Plus' };
const LAWN_NAMES: Record<CanonSize, string> = { 1: 'Small', 2: 'Standard', 3: 'Large' };
const CAR_NAMES: Record<CanonSize, string> = { 1: 'sedan/coupe', 2: 'SUV/crossover', 3: 'truck/3-row SUV/van' };

export type QuoteFacts = {
  zip?: string | null;
  services?: string[];                 // cleaning | lawn | car
  home_sqft?: number | null; bedrooms?: number | null; bathrooms?: number | null;
  cleaning_cadence?: CanonCadence | null;
  lawn_sqft?: number | null; lawn_size?: CanonSize | null; lawn_cadence?: CanonCadence | null;
  vehicle?: 'sedan' | 'coupe' | 'suv' | 'crossover' | 'truck' | 'suv3row' | 'van' | null;
  founding_eligible?: boolean;         // offer open in that ZIP (caller resolves founding_offer_open; false = never mention it)
  lawn_lot_sqft?: number | null;       // a LOT size is not a lawn size: never priced from it
  appreciation_requested?: boolean;    // customer asked about / said they qualify for senior 55+, veteran or military pricing
  appreciation_live?: boolean;         // app switch appreciation_benefits is on (caller resolves)
  /** service_availability rows (caller resolves); missing = treated as today's default (booking open, quotes on). */
  availability?: Partial<Record<'cleaning' | 'lawn' | 'car', { status: string; booking: string; quotes: boolean; message_en: string; message_es: string }>>;
};

export type Line = {
  service: 'cleaning' | 'lawn' | 'car';
  size: number; size_name: string; size_estimated: boolean; basis: string;
  cadence: CanonCadence | null;        // null = cadence not chosen: all three listed
  options: { cadence: CanonCadence; monthly: number; per_visit_approx: number }[];
  /** Estimated cleaning only: the next size up, when bathrooms or square footage could move it. */
  range_high?: { size: number; size_name: string; options: { cadence: CanonCadence; monthly: number; per_visit_approx: number }[] };
};
/** Owner rule (Dec 24 2026): starting price (advertised) → estimated price (engine range from what we know, labeled) → verified price (size, bathrooms, frequency confirmed). */
export type PriceStatus = 'starting' | 'estimated' | 'verified';
export type Quote = {
  status: PriceStatus;
  ok: boolean;                         // true when at least one line is priced (estimated or verified)
  in_area: boolean | null;
  lines: Line[];
  monthly_total: number | null;        // only when every line has a chosen cadence
  first_month: number | null;          // monthly_total minus the founding credit (never below 0)
  needs: string[];                     // what to ask for before quoting
  escalate: string[];                  // cases the engine must not price (custom quote)
  allowed_amounts: number[];           // every dollar figure a reply about THIS customer may contain
  founding_credit: number;             // 50 only while the founding offer is open for this ZIP, else 0
  /** Tidy Appreciation, only when live AND the customer raised it: 10% of the monthly price, from month 1 or month 2. */
  appreciation: { starts: 'month_1' | 'month_2'; monthly_after: number } | null;
  /** Per requested service that is not fully operational: the owner's availability wording (EN/ES) and what it allows. */
  availability: { service: 'cleaning' | 'lawn' | 'car'; status: string; booking: string; quotes: boolean; message_en: string; message_es: string }[];
  /** False when any requested service is not taking bookings (no booking link may be sent). */
  bookable: boolean;
};

const perVisit = (monthly: number, c: CanonCadence) => Math.round((monthly * 12) / VISITS_PER_YEAR[c]);
const CADS: CanonCadence[] = ['monthly', 'biweekly', 'weekly'];

export function quote(f: QuoteFacts): Quote {
  const needs: string[] = []; const escalate: string[] = []; const lines: Line[] = [];
  const zip = (f.zip ?? '').trim();
  const in_area = zip ? (SERVED_ZIPS as readonly string[]).includes(zip) : null;
  if (in_area === null) needs.push('service ZIP');
  const requested = (f.services ?? []).filter((s) => ['cleaning', 'lawn', 'car'].includes(s)) as ('cleaning' | 'lawn' | 'car')[];
  const avail = requested.map((s) => ({ service: s, ...(f.availability?.[s] ?? { status: 'pre_opening', booking: 'open', quotes: true, message_en: '', message_es: '' }) }));
  // A service with quotes switched off is never priced; the assistant gives its availability wording instead.
  const svcs = new Set(requested.filter((s) => avail.find((a) => a.service === s)?.quotes !== false));
  if (!requested.length) needs.push('which services (cleaning, lawn, car care)');

  if (svcs.has('cleaning')) {
    let size: CleaningSize | 'quote' | null = null; let est = false; let basis = '';
    const baths = Number.isFinite(f.bathrooms as number) && (f.bathrooms as number) > 0 ? (f.bathrooms as number) : null;
    if (f.home_sqft && f.home_sqft > 0) {
      size = sizeFromHomeSqFt(f.home_sqft, baths ?? 0); basis = `${f.home_sqft.toLocaleString('en-US')} sq ft${baths ? `, ${baths} bathrooms` : ''}`;
      if (baths === null) needs.push('number of bathrooms (a home with more bathrooms than its size includes moves up one size)');
    } else {
      // Owner rule (Dec 30 2026): bedrooms are only a hint, never a size. A 3-bedroom can be Size 1 or Size 2.
      needs.push('approximate home size in sq ft');
      if (baths === null) needs.push('number of bathrooms');
    }
    if (size === 'quote') { if (f.home_sqft) escalate.push('cleaning over Estate Plus limits: price confirmed at booking'); size = null; }
    if (typeof size === 'number') {
      const c = f.cleaning_cadence ?? null;
      const opts = (sz: CleaningSize) => (c ? [c] : CADS).map((cad) => ({ cadence: cad, monthly: CLEANING_MONTHLY[sz][cad], per_visit_approx: perVisit(CLEANING_MONTHLY[sz][cad], cad) }));
      // Without bathrooms the size can move up one band, so it is an ESTIMATE shown as a range.
      const unsure = baths === null || est;
      if (baths === null) est = true;
      const high = unsure && size < 5 ? ((size + 1) as CleaningSize) : null;
      lines.push({ service: 'cleaning', size, size_name: CLEANING_NAMES[size], size_estimated: est, basis, cadence: c, options: opts(size),
        ...(high ? { range_high: { size: high, size_name: CLEANING_NAMES[high], options: opts(high) } } : {}) });
    }
  }
  if (svcs.has('lawn')) {
    let size: CanonSize | null = f.lawn_size ?? null; let basis = size ? LAWN_NAMES[size] : '';
    if (!size && f.lawn_sqft && f.lawn_sqft > 0) {
      const s = sizeFromTurfSqFt(f.lawn_sqft);
      if (s === 'quote') escalate.push('lawn over 12,000 sq ft of grass: custom quote');
      else { size = s as CanonSize; basis = `${f.lawn_sqft.toLocaleString('en-US')} sq ft of grass`; }
    }
    // A lot size (e.g. "half acre") never sizes a lawn: only the grass area does, confirmed from aerial imagery before any charge.
    if (!size && !escalate.some((e) => e.startsWith('lawn'))) needs.push(f.lawn_lot_sqft
      ? 'lawn size: the grass area only, not the lot (small up to 3,000 sq ft of grass, standard up to 7,000, large up to 12,000; Tidy confirms it from aerial imagery before anything is charged)'
      : 'lawn size (small up to 3,000 sq ft of grass, standard up to 7,000, large up to 12,000)');
    if (size) {
      const c = f.lawn_cadence ?? null;
      lines.push({ service: 'lawn', size, size_name: LAWN_NAMES[size], size_estimated: false, basis, cadence: c,
        options: (c ? [c] : CADS).map((cad) => ({ cadence: cad, monthly: BILLED_MONTHLY.lawn[size as CanonSize][cad], per_visit_approx: perVisit(BILLED_MONTHLY.lawn[size as CanonSize][cad], cad) })) });
    }
  }
  if (svcs.has('car')) {
    const v = f.vehicle ?? null;
    const size: CanonSize | null = v === 'sedan' || v === 'coupe' ? 1 : v === 'suv' || v === 'crossover' ? 2 : v ? 3 : null;
    if (!size) needs.push('vehicle type (sedan/coupe, SUV/crossover, or truck/3-row SUV/van)');
    else lines.push({ service: 'car', size, size_name: CAR_NAMES[size], size_estimated: false, basis: v!, cadence: 'monthly',
      options: [{ cadence: 'monthly', monthly: SHINE_MONTHLY[size], per_visit_approx: Math.round(SHINE_MONTHLY[size] / 2) }] });
  }

  const estimated = lines.some((l) => l.size_estimated);
  const allChosen = lines.length > 0 && lines.every((l) => l.cadence) && !needs.length && !estimated;
  const monthly_total = allChosen ? lines.reduce((s, l) => s + l.options[0].monthly, 0) : null;
  const credit = f.founding_eligible === false ? 0 : FOUNDING_CREDIT;
  const first_month = monthly_total === null ? null : Math.max(0, monthly_total - credit);
  const appreciation = f.appreciation_requested && f.appreciation_live !== false && f.appreciation_live !== undefined && monthly_total !== null
    ? { starts: (credit > 0 ? 'month_2' : 'month_1') as 'month_1' | 'month_2', monthly_after: Math.round(monthly_total * 90) / 100 }
    : null;
  const allowed = new Set<number>([0, 10, ...(credit > 0 ? [FOUNDING_CREDIT] : [])]);
  if (appreciation) allowed.add(Math.floor(appreciation.monthly_after));
  for (const l of lines) for (const o of [...l.options, ...(l.range_high?.options ?? [])]) { allowed.add(o.monthly); allowed.add(o.per_visit_approx); if (credit > 0) allowed.add(Math.max(0, o.monthly - credit)); }
  if (monthly_total !== null) { allowed.add(monthly_total); allowed.add(first_month!); }
  // Fixed, size-independent figures the assistant may cite for anyone.
  for (const l of lines) if (l.service === 'cleaning') allowed.add(DEEP_CLEAN_PRICE[l.size as CleaningSize]);
  if (!lines.some((l) => l.service === 'cleaning')) allowed.add(DEEP_CLEAN_PRICE[1]);  // "deep clean from $149"
  for (const p of Object.values(CAR_DETAIL_ONCE_PRICES)) allowed.add(p);
  // A service the customer hasn't sized yet may be shown as its full menu (to help them pick a size).
  if (svcs.has('lawn') && !lines.some((l) => l.service === 'lawn') && !escalate.some((e) => e.startsWith('lawn'))) for (const s of [1, 2, 3] as CanonSize[]) for (const c of CADS) { allowed.add(BILLED_MONTHLY.lawn[s][c]); allowed.add(perVisit(BILLED_MONTHLY.lawn[s][c], c)); }
  if (svcs.has('car') && !lines.some((l) => l.service === 'car')) for (const s of [1, 2, 3] as CanonSize[]) allowed.add(SHINE_MONTHLY[s]);
  // Bedrooms only: no size menu either (it would read as their price); just the advertised starting price.
  const bedroomsOnly = !f.home_sqft && !!f.bedrooms;
  if (svcs.has('cleaning') && bedroomsOnly) allowed.add(CLEANING_MONTHLY[1].monthly);
  if (svcs.has('cleaning') && !bedroomsOnly && !lines.some((l) => l.service === 'cleaning') && !escalate.some((e) => e.startsWith('cleaning'))) for (const s of [1, 2, 3, 4, 5] as CleaningSize[]) for (const c of CADS) { allowed.add(CLEANING_MONTHLY[s][c]); allowed.add(perVisit(CLEANING_MONTHLY[s][c], c)); }
  if (!requested.length) { allowed.add(45); allowed.add(89); allowed.add(139); }               // "from" prices
  const status: PriceStatus = !lines.length ? 'starting' : estimated || needs.length ? 'estimated' : 'verified';
  return { status, ok: lines.length > 0 && !escalate.length, in_area, lines, monthly_total, first_month, needs, escalate, allowed_amounts: [...allowed].sort((a, b) => a - b), founding_credit: credit, appreciation,
    availability: avail.filter((a) => a.status !== 'operational' || a.booking !== 'open' || a.quotes === false),
    bookable: avail.every((a) => a.booking === 'open') };
}

/** Dollar figures in a reply that the engine did not produce for this customer. */
export function unverifiedAmounts(reply: string, q: Pick<Quote, 'allowed_amounts'>): number[] {
  const found = [...reply.matchAll(/\$\s?(\d{1,3}(?:,\d{3})*|\d+)(?:\.\d{2})?/g)].map((m) => Number(m[1].replace(/,/g, '')));
  return [...new Set(found.filter((n) => !q.allowed_amounts.includes(n)))];
}

/** Plain-English block handed to the assistant: it may quote only these numbers. */
export function quoteBrief(q: Quote): string {
  if (!q.lines.length && !q.needs.length && !q.escalate.length && !q.availability.length) return 'PRICING ENGINE: no plan details yet.';
  const parts: string[] = ['PRICING ENGINE (verified; quote ONLY these numbers, never calculate your own):'];
  if (q.in_area === false) parts.push('- ZIP is outside 33156/33183/33186: do not quote; follow OUT OF AREA.');
  parts.push(`- PRICE STATUS: ${q.status.toUpperCase()}${q.status === 'estimated' ? ' — call it an estimate, give the range, and ask only for what is missing; the price is confirmed before booking' : q.status === 'starting' ? ' — give "from" prices only and ask for their details' : ' — this is their price'}.`);
  const cad = (c: string) => (c === 'monthly' ? 'once a month' : c === 'biweekly' ? 'every 2 weeks' : 'weekly');
  for (const l of q.lines) {
    const opts = l.options.map((o, i) => {
      const hi = l.range_high?.options[i];
      return hi
        ? `${cad(o.cadence)} $${o.monthly}–$${hi.monthly}/month (about $${o.per_visit_approx}–$${hi.per_visit_approx} per visit)`
        : `${cad(o.cadence)} $${o.monthly}/month (membership price, billed monthly; about $${o.per_visit_approx} per ${l.service === 'car' ? 'wash' : 'visit'} averaged over the year${q.founding_credit > 0 ? `; first month $${Math.max(0, o.monthly - q.founding_credit)} with the $50 founding credit` : ''})`;
    }).join('; ');
    parts.push(`- ${l.service}: ${l.range_high ? `${l.size_name} or ${l.range_high.size_name}` : l.size_name} from ${l.basis}${l.size_estimated ? ' (ESTIMATE)' : ''}: ${opts}.`);
  }
  if (q.monthly_total !== null) parts.push(q.founding_credit > 0 ? `- Plan total: $${q.monthly_total}/month; first month $${q.first_month}.` : `- Plan total: $${q.monthly_total}/month.`);
  if (q.founding_credit === 0) parts.push('- The founding credit is NOT available for this customer: never mention $50 off, founding rates or a first-month discount.');
  if (q.appreciation) parts.push(`- Tidy Appreciation (they asked): $${q.appreciation.monthly_after.toFixed(2)}/month ${q.appreciation.starts === 'month_2' ? 'from month two (first month uses the founding credit, no 10%)' : 'from month one'}.`);
  for (const a of q.availability) {
    parts.push(`- AVAILABILITY ${a.service}: ${a.status.replace('_', '-')}, booking ${a.booking}${a.quotes ? '' : ', no quotes'}. Say it in these words${a.message_en ? `: "${a.message_en}" (ES: "${a.message_es}")` : ''}; never imply the service is running today, a start date, or visits already happening.${a.booking !== 'open' ? ' Send NO booking link: offer to add them to the priority list.' : ''}`);
  }
  parts.push('- Monthly price = the membership charge. Per-visit figures are only "about", averaged over the year. Quote ONLY the service(s) the customer asked about; never pitch another service before they book.');
  if (q.needs.length) parts.push(`- Missing (ask for these, one message, before giving a final price): ${q.needs.join('; ')}.`);
  if (q.escalate.length) parts.push(`- Do not price: ${q.escalate.join('; ')} (escalate).`);
  return parts.join('\n');
}

/** When a price can't be verified yet: ask for exactly what the engine needs (no price, no estimate). */
export function askForNeeds(needs: string[], lang: 'en' | 'es' = 'en'): string | null {
  if (!needs.length) return null;
  const es: Record<string, string> = {
    'service ZIP': 'el código postal de tu casa',
    'which services (cleaning, lawn, car care)': 'qué servicio te interesa (limpieza, grama o lavado de auto)',
  };
  const items = needs.map((n) => (lang === 'es'
    ? es[n] ?? (/not the lot/.test(n) ? 'el área de grama solamente, no el tamaño del terreno (pequeña hasta 3,000 pies², estándar hasta 7,000, grande hasta 12,000; Tidy la confirma con imágenes aéreas antes de cobrar nada)' : /bathroom/.test(n) ? 'cuántos baños tiene' : /home size|square footage|sq ft/.test(n) ? 'el tamaño aproximado en pies cuadrados (un estimado está bien)' : /lawn/.test(n) ? 'el tamaño de tu grama (pequeña hasta 3,000 pies², estándar hasta 7,000, grande hasta 12,000)' : /vehicle/.test(n) ? 'el tipo de vehículo (sedán, SUV o camioneta)' : n)
    : /bathroom/.test(n) ? 'how many bathrooms your home has' : n === 'service ZIP' ? 'your ZIP code' : /home size|square footage/.test(n) ? 'the approximate size of your home in sq ft' : /^which services/.test(n) ? 'which service you are interested in (cleaning, lawn or car care)' : /not the lot/.test(n) ? 'the size of the grass area only, not the lot (small up to 3,000 sq ft of grass, standard up to 7,000, large up to 12,000; Tidy confirms it from aerial imagery before anything is charged)' : /^lawn size/.test(n) ? 'your lawn size (small up to 3,000 sq ft of grass, standard up to 7,000, large up to 12,000)' : /^vehicle/.test(n) ? 'your vehicle type (sedan/coupe, SUV/crossover, or truck/3-row SUV/van)' : n));
  const list = items.length > 1 ? `${items.slice(0, -1).join(', ')} ${lang === 'es' ? 'y' : 'and'} ${items[items.length - 1]}` : items[0];
  return lang === 'es'
    ? `¡Con gusto te damos tu precio exacto! Solo necesitamos ${list}. Un estimado está perfecto; confirmamos todo contigo antes de cobrar nada.`
    : `Happy to get you your exact price! We just need ${list}. An estimate is perfectly fine; we confirm everything with you before anything is charged.`;
}
