/**
 * Prefilled /founding links (quote links, recovery links).
 * ?zip=33186&svc=c,l&cad=c:monthly,l:biweekly&cs=1&cb=2&ls=1 lands on the price step with everything set.
 */
import { CLEANING_SIZES, type CanonCadence, type CanonSize, type CleaningSize } from './pricing-canon';

export type LinkService = 'cleaning' | 'lawn' | 'detailing';
export type FoundingLink = {
  zip: string; services: LinkService[];
  cadence: Partial<Record<'cleaning' | 'lawn', CanonCadence>>;
  /** 'quote' = over 7,000 sq ft home / over 12,000 sq ft of grass: lands on the custom-quote path (walkthrough or lawn measurement). */
  cleaningRange?: CleaningSize | 'quote'; baths?: string; lawn?: CanonSize | 'quote'; car?: CanonSize;
  street?: string;
  /** Bundle gift add-on keys (owner rule Jan 1 2027: links preserve the add-ons chosen in the conversation). The page keeps only eligible keys. */
  gifts?: string[];
};

const CODE: Record<string, LinkService> = { c: 'cleaning', l: 'lawn', d: 'detailing', cleaning: 'cleaning', lawn: 'lawn', detailing: 'detailing' };
const SHORT: Record<LinkService, string> = { cleaning: 'c', lawn: 'l', detailing: 'd' };
const CADENCES = ['monthly', 'biweekly', 'weekly'];
const BATHS = ['1', '2', '2.5', '3', '3.5', '4', '5', '5.5', '6', '6.5', '7'];
const size3 = (raw: string | null): CanonSize | undefined => (raw && /^[123]$/.test(raw) ? Number(raw) as CanonSize : undefined);

export function parseFoundingLink(params: URLSearchParams, zips: readonly string[]): FoundingLink | null {
  const zip = params.get('zip') ?? '';
  if (!zips.includes(zip)) return null;
  const services = Array.from(new Set((params.get('svc') ?? '').split(',').map(x => CODE[x.trim()]).filter(Boolean)));
  const cadence: FoundingLink['cadence'] = {};
  for (const pair of (params.get('cad') ?? '').split(',')) {
    const [k, v] = pair.split(':');
    const svc = CODE[k?.trim()];
    if ((svc === 'cleaning' || svc === 'lawn') && CADENCES.includes(v)) cadence[svc] = v as CanonCadence;
  }
  const cs = Number(params.get('cs'));
  const cb = params.get('cb') ?? '';
  const street = (params.get('addr') ?? '').trim().slice(0, 120);
  const gifts = (params.get('gifts') ?? '').split(',').map((g) => g.trim()).filter((g) => /^[a-z0-9_]{2,40}$/.test(g)).slice(0, 2);
  return {
    zip, services, cadence,
    cleaningRange: params.get('cs') === 'quote' ? 'quote' : (CLEANING_SIZES as number[]).includes(cs) ? cs as CleaningSize : undefined,
    baths: BATHS.includes(cb) ? cb : undefined,
    lawn: params.get('ls') === 'quote' ? 'quote' : size3(params.get('ls')), car: size3(params.get('ds')),
    street: street || undefined,
    gifts: gifts.length ? gifts : undefined,
  };
}

/** True when every selected service carries its size, so the visitor can land on the price. */
export function linkIsPriced(link: FoundingLink): boolean {
  return link.services.length > 0 && link.services.every(svc => svc === 'cleaning' ? !!link.cleaningRange : svc === 'lawn' ? !!link.lawn : !!link.car);
}

export function buildFoundingLink(origin: string, link: FoundingLink, src?: string): string {
  const p = new URLSearchParams();
  p.set('zip', link.zip);
  p.set('svc', link.services.map(s => SHORT[s]).join(','));
  const cad = (['cleaning', 'lawn'] as const).filter(s => link.services.includes(s) && link.cadence[s]).map(s => `${SHORT[s]}:${link.cadence[s]}`);
  if (cad.length) p.set('cad', cad.join(','));
  if (link.services.includes('cleaning') && link.cleaningRange) { p.set('cs', String(link.cleaningRange)); if (link.baths) p.set('cb', link.baths); }
  if (link.services.includes('lawn') && link.lawn) p.set('ls', String(link.lawn));
  if (link.services.includes('detailing') && link.car) p.set('ds', String(link.car));
  if (link.street) p.set('addr', link.street);
  if (link.gifts?.length) p.set('gifts', link.gifts.join(','));
  if (src) p.set('src', src);
  return `${origin}/founding?${p.toString().replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
}
