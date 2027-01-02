// Meta Pixel event door. Events raised before the pixel script is ready wait
// in a queue and are flushed, in order, once `metaReady()` runs after init.
// An event with an id fires once per browser session and carries that id so
// the server-side copy (track-conversion) is deduplicated by Meta.

import { isInternalDevice } from './internalDevice';

type FbqArgs = unknown[];

const pending: FbqArgs[] = [];
const sentIds = new Set<string>();
let ready = false;

const fbq = (): ((...a: unknown[]) => void) | undefined =>
  typeof window !== 'undefined' && typeof window.fbq === 'function' ? window.fbq : undefined;

/** True the first time a key is seen in this browser session. */
function once(key: string): boolean {
  if (sentIds.has(key)) return false;
  sentIds.add(key);
  try {
    const k = `tidy_meta_evt:${key}`;
    if (sessionStorage.getItem(k)) return false;
    sessionStorage.setItem(k, '1');
  } catch { /* storage unavailable: the in-memory set still dedupes */ }
  return true;
}

function send(args: FbqArgs): void {
  if (isInternalDevice()) return; // owner devices never reach Meta
  const f = ready ? fbq() : undefined;
  if (f) { f(...args); return; }
  // A redirect before the pixel is ready must not count as two page views.
  if (args[1] === 'PageView' && pending.some((a) => a[1] === 'PageView')) return;
  pending.push(args);
}

export function metaTrack(event: string, params?: Record<string, unknown>, eventId?: string): void {
  if (typeof window === 'undefined' || isInternalDevice()) return;
  if (eventId && !once(eventId)) return;
  send(eventId ? ['track', event, params ?? {}, { eventID: eventId }] : params ? ['track', event, params] : ['track', event]);
}

/** Where the visitor came from and their language, as custom params. Passed values win over the URL. */
export function metaTags(src?: string | null, lang?: string | null): { src?: string; lang?: string } {
  let q: URLSearchParams | null = null;
  try { q = new URLSearchParams(window.location.search); } catch { /* ignore */ }
  const s = (src || q?.get('src') || '').slice(0, 60);
  const l = (lang || q?.get('lang') || '').slice(0, 5);
  return { ...(s ? { src: s } : {}), ...(l ? { lang: l } : {}) };
}

/**
 * Reservation form progress, for retargeting by where a visitor stopped.
 * InitiateCheckout fires once per session on the first step completed;
 * the custom ReserveStep fires once per step per session.
 */
export function metaFunnelStep(step: string, stepNumber: number, o: { services?: readonly string[]; src?: string | null; lang?: string | null; value?: number } = {}): void {
  if (typeof window === 'undefined' || !step) return;
  const tags = metaTags(o.src, o.lang);
  const cat = o.services?.length ? { content_category: [...o.services].sort().join(',') } : {};
  if (once('initiate-checkout')) send(['track', 'InitiateCheckout', { ...cat, ...(typeof o.value === 'number' ? { value: o.value } : {}), currency: 'USD', ...tags }]);
  if (once(`reserve-step:${step}`)) send(['trackCustom', 'ReserveStep', { step, step_number: stepNumber, ...cat, ...tags }]);
}

/** Called once, right after fbq('init'). */
export function metaReady(): void {
  ready = true;
  const f = fbq();
  if (!f || isInternalDevice()) { pending.length = 0; return; }
  for (const a of pending.splice(0)) f(...a);
}

/** One id per reservation, shared by the browser event and the server copy. */
export const leadEventId = (reservationId: string): string => `res-${reservationId}`;
/** The completed-booking (Schedule) event id, shared with the server copy. */
export const bookingEventId = (reservationId: string): string => `book-${reservationId}`;

const cookie = (name: string): string | undefined => {
  try {
    const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return m ? decodeURIComponent(m[1]) : undefined;
  } catch { return undefined; }
};

/** Meta browser/click ids for the server copy; never contains personal data. */
export function metaBrowserIds(): { fbp?: string; fbc?: string; url?: string } {
  if (typeof window === 'undefined') return {};
  let fbc = cookie('_fbc');
  if (!fbc) {
    try {
      const id = new URLSearchParams(window.location.search).get('fbclid');
      if (id) fbc = `fb.1.${Date.now()}.${id}`;
    } catch { /* ignore */ }
  }
  return { fbp: cookie('_fbp'), fbc, url: window.location.href.slice(0, 500) };
}

/** Test hook. */
export function resetMetaForTest(): void { pending.length = 0; sentIds.clear(); ready = false; }
