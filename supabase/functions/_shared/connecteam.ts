import './http.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { ProviderThrottleError, retryAfterMs, throttleError } from './provider-retry.ts';
import { quotaDecision, quotaMessage, recordCall, type CtPriority, type CtQuota } from './connecteam-budget.ts';
// Tidy — Connecteam REST client (Connecteam is the Pro app, Nov 2026).
// Never sends activation or SMS: shifts are created with notifyUsers=false.

export const CT_BASE = 'https://api.connecteam.com';
export const CT_SCHEDULER_ID = 20735999;
export const CT_VISIT_REPORT_FORM_ID = Number(Deno.env.get('CONNECTEAM_VISIT_FORM_ID') ?? 20738257);
export const CT_OWNER_USER_ID = 31157330;

export class ConnecteamMissingKey extends Error { constructor() { super('connecteam_not_configured: CONNECTEAM_API_KEY is not set'); } }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CT_MIN_GAP_MS = 1100;
let lastCallAt = 0;

// ---------- daily call budget ----------
// The quota Connecteam reports on every response is saved in app_settings so every
// function knows, without spending a call, whether calls are left and who used them.
const QUOTA_KEY = 'connecteam_quota';
const callerCtx = new AsyncLocalStorage<{ label: string; priority: CtPriority }>();
/** Tags every Connecteam call made inside fn. Untagged calls are critical (visit and member work). */
export function withConnecteamCaller<T>(label: string, priority: CtPriority, fn: () => Promise<T>): Promise<T> {
  return callerCtx.run({ label, priority }, fn);
}
let quotaDb: ReturnType<typeof createClient> | null = null;
function qdb() {
  quotaDb ??= createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
  return quotaDb;
}
let quotaCache: { at: number; q: CtQuota | null } | null = null;
/** Never throws: an unreadable quota must not stop visit work. */
export async function connecteamQuota(): Promise<CtQuota | null> {
  if (quotaCache && Date.now() - quotaCache.at < 15000) return quotaCache.q;
  try {
    const { data } = await qdb().from('app_settings').select('value').eq('key', QUOTA_KEY).maybeSingle();
    quotaCache = { at: Date.now(), q: ((data as any)?.value as CtQuota) ?? null };
  } catch { quotaCache = { at: Date.now(), q: quotaCache?.q ?? null }; }
  return quotaCache.q;
}
/** Throws the same daily-limit error Connecteam would cause, without spending a call. */
export async function connecteamGate(priority?: CtPriority): Promise<void> {
  const gate = quotaDecision(await connecteamQuota(), priority ?? callerCtx.getStore()?.priority ?? 'critical', Date.now());
  if (!gate.allow) throw new ProviderThrottleError(quotaMessage(gate), gate.waitMs);
}
export async function connecteamAllowed(priority: CtPriority): Promise<boolean> {
  return quotaDecision(await connecteamQuota(), priority, Date.now()).allow;
}
export async function noteConnecteamResponse(res: Response, label?: string): Promise<void> {
  try {
    const num = (name: string) => { const v = res.headers.get(name); return v === null || v === '' ? null : Number(v); };
    const next = recordCall(await connecteamQuota(), label ?? callerCtx.getStore()?.label ?? 'other',
      { limit: num('x-ratelimit-day-limit'), remaining: num('x-ratelimit-day-remaining'), resetSec: num('x-ratelimit-day-reset'), counted: res.status !== 429 }, Date.now());
    if (!next) return;
    quotaCache = { at: Date.now(), q: next };
    await qdb().from('app_settings').upsert({ key: QUOTA_KEY, value: next, updated_at: next.updated_at } as any, { onConflict: 'key' });
  } catch { /* bookkeeping only */ }
}

export async function ct<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const key = Deno.env.get('CONNECTEAM_API_KEY');
  if (!key) throw new ConnecteamMissingKey();
  await connecteamGate(); // no call, and no retry, while the day's calls are spent or reserved
  const label = callerCtx.getStore()?.label ?? `other:${path.split('/')[1] ?? ''}`;
  let last: Error | null = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      // Pace every call to ~1 request per second so bursts never trip Connecteam's per-second limit.
      const gap = CT_MIN_GAP_MS - (Date.now() - lastCallAt);
      if (gap > 0) await sleep(gap);
      lastCallAt = Date.now();
      const res = await fetch(`${CT_BASE}${path}`, {
        method,
        headers: { 'X-API-KEY': key, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      await noteConnecteamResponse(res, label);
      if (res.status === 404 && method === 'DELETE') return {} as T; // already gone
      if (!res.ok) {
        const err = new Error(`connecteam ${method} ${path} [${res.status}] ${text.slice(0, 400)}`);
        if (res.status === 429) {
          last = err;
          const dailyReset = Number(res.headers.get('x-ratelimit-day-reset'));
          if (res.headers.get('x-ratelimit-day-remaining') === '0') {
            const wait = dailyReset > 0 ? Math.max(1000, dailyReset * 1000 - Date.now()) : 3600000;
            last = new ProviderThrottleError(`connecteam_daily_limit_exceeded${dailyReset > 0 ? `; reset ${new Date(dailyReset * 1000).toISOString()}` : ''}`, wait);
            break; // Retrying for minutes cannot restore a daily quota and causes gateway timeouts.
          }
          // Respect Retry-After when Connecteam sends it; otherwise back off exponentially.
          const wait = retryAfterMs(res.headers.get('Retry-After')) ?? 5000 * 2 ** attempt;
          if (wait > 60000) { last = throttleError(err.message, wait); break; }
          await sleep(wait);
          continue;
        }
        if (res.status >= 400 && res.status < 500 && res.status !== 429) { last = err; break; }
        throw err;
      }
      return (text ? JSON.parse(text) : {}) as T;
    } catch (e) {
      last = e as Error;
      if (last instanceof ProviderThrottleError && last.retryAfterMs > 60000) break;
      if (attempt < 4) await sleep(last instanceof ProviderThrottleError ? last.retryAfterMs : 1000 * 3 ** attempt);
    }
  }
  throw last ?? new Error('connecteam call failed');
}

export interface ShiftInput {
  title: string;
  startTime: number; // unix seconds
  endTime: number;
  address: string;
  notesHtml: string;
  assignedUserId: number | null;
  /** Default true. Readback tests pass false so no Pro ever sees the shift. */
  published?: boolean;
}

function shiftBody(s: ShiftInput, forUpdate = false) {
  const open = !s.assignedUserId;
  return {
    title: s.title.slice(0, 120),
    startTime: s.startTime,
    endTime: s.endTime,
    timezone: 'America/New_York',
    isOpenShift: open,
    // Connecteam V1 update rejects open_spots; it is only sent on create.
    ...(open ? (forUpdate ? { assignedUserIds: [] } : { openSpots: 1 }) : { assignedUserIds: [s.assignedUserId] }),
    isPublished: s.published !== false,
    locationData: { isReferencedToJob: false, gps: { address: s.address } },
    notes: [{ type: 'html', html: s.notesHtml }],
  };
}

export async function createShift(s: ShiftInput): Promise<string> {
  const r = await ct<any>('POST', `/scheduler/v1/schedulers/${CT_SCHEDULER_ID}/shifts?notifyUsers=false`, [shiftBody(s)]);
  const id = r?.data?.shifts?.[0]?.id;
  if (!id) throw new Error(`connecteam createShift returned no id: ${JSON.stringify(r).slice(0, 300)}`);
  return String(id);
}

/**
 * Updates a shift and returns its (possibly new) id. Connecteam refuses to edit
 * an open shift it treats as a multi-spot "root" open shift (400, code 1004), so
 * such shifts are replaced by a fresh single-spot shift (openSpots: 1).
 */
export async function updateShift(id: string, s: ShiftInput): Promise<string> {
  try {
    await ct('PUT', `/scheduler/v1/schedulers/${CT_SCHEDULER_ID}/shifts?notifyUsers=false`, [{ shiftId: id, ...shiftBody(s, true) }]);
    return id;
  } catch (e) {
    const msg = (e as Error).message ?? '';
    if (!/1004|multiple open spots/i.test(msg)) throw e;
    const fresh = await createShift(s);
    try { await deleteShift(id); } catch { /* old shift already gone */ }
    return fresh;
  }
}

export async function deleteShift(id: string): Promise<void> {
  await ct('DELETE', `/scheduler/v1/schedulers/${CT_SCHEDULER_ID}/shifts/${encodeURIComponent(id)}?notifyUsers=false`);
}

export async function getShift(id: string): Promise<any | null> {
  try {
    const r = await ct<any>('GET', `/scheduler/v1/schedulers/${CT_SCHEDULER_ID}/shifts/${encodeURIComponent(id)}`);
    return r?.data ?? null;
  } catch (error) {
    if (error instanceof Error && error.message.includes('[404]')) return null;
    throw error;
  }
}

export async function listSubmissions(sinceSec: number): Promise<any[]> {
  const out: any[] = [];
  let offset = 0;
  for (let page = 0; page < 10; page++) {
    const r = await ct<any>('GET', `/forms/v1/forms/${CT_VISIT_REPORT_FORM_ID}/form-submissions?limit=100&offset=${offset}&submittingStartTimestamp=${sinceSec}`);
    const subs = r?.data?.formSubmissions ?? r?.data?.submissions ?? [];
    out.push(...subs);
    if (subs.length < 100) break;
    offset += 100;
  }
  return out;
}
