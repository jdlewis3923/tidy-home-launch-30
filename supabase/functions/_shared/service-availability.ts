// Service availability (owner rule, Jan 1 2027): the single source of truth for whether Home (cleaning), Lawn
// and Car are operational, and what each may do: booking, quotes + customer availability messaging, automated
// promotions, advertising eligibility, member dashboard and scheduling. Stored in public.service_availability,
// read through public.get_service_availability() (cleared Pros and ads eligibility are computed there).
// Pure helpers at the top are imported by the site's tests; the fetch at the bottom is Deno-only.

export type AvailService = 'cleaning' | 'lawn' | 'car';
export type Availability = {
  service: AvailService;
  status: 'pre_opening' | 'operational' | 'paused';
  booking: 'open' | 'waitlist' | 'closed';
  quotes: boolean; promotions: boolean; ads_approved: boolean; dashboard: boolean; scheduling: boolean;
  message_en: string; message_es: string; cleared_pros: number; ads_eligible: boolean;
};
export type AvailabilityMap = Record<AvailService, Availability>;

/** When the table can't be read: keep selling exactly as the site does (booking open, quotes on), but never
 *  promote, advertise or schedule on an unknown state. */
export const FALLBACK: AvailabilityMap = (['cleaning', 'lawn', 'car'] as AvailService[]).reduce((m, s) => {
  m[s] = { service: s, status: 'pre_opening', booking: 'open', quotes: true, promotions: false, ads_approved: false, dashboard: true, scheduling: false,
    message_en: 'Enrollment is open. Tidy Customer Care confirms your first visit date.',
    message_es: 'La inscripción está abierta. Tidy Customer Care confirma la fecha de tu primera visita.', cleared_pros: 0, ads_eligible: false };
  return m;
}, {} as AvailabilityMap);

/** detailing (checkout/Jobber name) and car (availability name) are the same service. */
export const availKey = (s: string): AvailService | null => (s === 'detailing' || s === 'car' || s === 'car_care' ? 'car' : s === 'cleaning' || s === 'lawn' ? s : null);

export function toMap(rows: unknown): AvailabilityMap {
  const out: AvailabilityMap = { ...FALLBACK };
  if (Array.isArray(rows)) for (const r of rows as Availability[]) { const k = availKey(String(r?.service)); if (k) out[k] = { ...FALLBACK[k], ...r, service: k }; }
  return out;
}

/** One customer-facing line per service that is not fully operational (the owner's own wording). */
export function availabilityLines(map: AvailabilityMap, services: string[], lang: 'en' | 'es'): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const s of services) {
    const k = availKey(s); if (!k) continue;
    const a = map[k]; if (a.status === 'operational' && a.booking === 'open') continue;
    const line = lang === 'es' ? a.message_es : a.message_en;
    if (line && !seen.has(line)) { seen.add(line); out.push(line); }
  }
  return out;
}

export async function loadAvailability(): Promise<AvailabilityMap> {
  const env = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env;
  const url = env?.get('SUPABASE_URL'); const key = env?.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return { ...FALLBACK };
  try {
    const r = await fetch(`${url}/rest/v1/rpc/get_service_availability`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' });
    return r.ok ? toMap(await r.json()) : { ...FALLBACK };
  } catch { return { ...FALLBACK }; }
}
