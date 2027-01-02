// Automated promotion guard (owner rule, Jan 1 2027): an automated post that sells a service (price, offer,
// booking call to action, guarantee or "your team takes care of it" promise) waits until that service's
// `promotions` switch in service_availability is on. Educational, brand and pre-opening content still goes out.
// Pure — tested in src/test/promo-guard.test.ts.
import { availKey, type AvailabilityMap, type AvailService } from './service-availability.ts';

const SERVICE_WORDS: Record<AvailService, RegExp> = {
  cleaning: /\b(clean(?:ing|er|s)?|house\s*keeping|limpieza|limpiar)\b/i,
  lawn: /\b(lawn|yard|mow(?:ing)?|grass|grama|jard[ií]n|c[eé]sped)\b/i,
  car: /\b(car(?:\s*care|\s*wash)?|auto|vehicle|detail(?:ing)?|carro|lavado)\b/i,
};

/** Selling language: a price, an offer, a booking ask, or a promise that the service is being delivered now. */
const SALES = [
  /\$\s?\d/, /\/\s?(mo|mes|month)\b/i, /\bfrom \$|desde \$/i,
  /\bfounding\b|\bfundador(?:es|a)?\b/i, /\b\d+\s*(?:%|percent)\s*off\b|\bdescuento\b|\bcredit\b|\bcr[eé]dito\b/i,
  /\bbook(?:ing)?\b|\breserv/i, /\bcontrat(?:a|ar)\b|\binscr[ií]bete\b/i, /\bsign\s*up\b|\bsee your price\b|\bve tu precio\b/i,
  /\$0 today|\$0 hoy|\bno card\b|\bsin tarjeta\b/i, /\bfirst (?:visit|month)\b|\bprimer(?:a)? (?:visita|mes)\b/i,
  /\blove your first visit\b|\bcome back within 48\b|\bregresamos en 48\b|\b48[- ]hour\b|\b48 horas\b/i,
  /\bdo you have tidy\b|\bya tienes tidy\b|\bhome'?s own team\b|\bequipo propio de tu hogar\b/i,
  /\bmembership covers\b|\bone membership\b|\buna membres[ií]a\b/i,
];

export function servicesMentioned(text: string): AvailService[] {
  return (Object.keys(SERVICE_WORDS) as AvailService[]).filter((s) => SERVICE_WORDS[s].test(text));
}

export function isSalesOriented(text: string): boolean {
  const words = text.replace(/\b(?:https?:\/\/)?(?:www\.)?jointidy\.co\/\S*/gi, ' ');   // a link alone is not a sales pitch
  return SALES.some((r) => r.test(words));
}

/** Customer-facing automated channels the guard applies to. LinkedIn is the corporate/recruiting feed (brand content). */
export const PROMO_GUARDED_CHANNELS = ['google_business', 'facebook', 'instagram', 'meta_combined'];

/** Null = may publish. A string = why it is held. A sales post naming no service sells Tidy as a whole:
 *  it waits until at least one service may be promoted. */
export function promoHoldReason(text: string, map: AvailabilityMap, taggedServices: string[] = []): string | null {
  if (!isSalesOriented(text)) return null;
  const named = [...new Set([...taggedServices.map(availKey).filter(Boolean) as AvailService[], ...servicesMentioned(text)])];
  if (!named.length) return (Object.values(map).some((a) => a.promotions)) ? null : 'promotions paused for every service (service_availability)';
  const paused = named.filter((s) => !map[s].promotions);
  return paused.length ? `promotions paused for ${paused.join(', ')} (service_availability)` : null;
}
