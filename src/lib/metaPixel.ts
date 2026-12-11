// Meta Pixel event door. Events raised before the pixel script is ready wait
// in a queue and are flushed, in order, once `metaReady()` runs after init.
// An event with an id fires once per browser session and carries that id so
// the server-side copy (track-conversion) is deduplicated by Meta.

type FbqArgs = unknown[];

const pending: FbqArgs[] = [];
const sentIds = new Set<string>();
let ready = false;

const fbq = (): ((...a: unknown[]) => void) | undefined =>
  typeof window !== 'undefined' && typeof window.fbq === 'function' ? window.fbq : undefined;

export function metaTrack(event: string, params?: Record<string, unknown>, eventId?: string): void {
  if (typeof window === 'undefined') return;
  if (eventId) {
    if (sentIds.has(eventId)) return;
    sentIds.add(eventId);
    try {
      const key = `tidy_meta_evt:${eventId}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* storage unavailable: the in-memory set still dedupes */ }
  }
  const args: FbqArgs = eventId ? ['track', event, params ?? {}, { eventID: eventId }] : params ? ['track', event, params] : ['track', event];
  const f = ready ? fbq() : undefined;
  if (f) { f(...args); return; }
  // A redirect before the pixel is ready must not count as two page views.
  if (event === 'PageView' && pending.some((a) => a[1] === 'PageView')) return;
  pending.push(args);
}

/** Called once, right after fbq('init'). */
export function metaReady(): void {
  ready = true;
  const f = fbq();
  if (!f) return;
  for (const a of pending.splice(0)) f(...a);
}

/** One id per reservation, shared by the browser event and the server copy. */
export const leadEventId = (reservationId: string): string => `res-${reservationId}`;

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
