// Tidy — Connecteam daily call budget (pure rules, tested in src/test/connecteam-budget.test.ts).
// Connecteam allows a fixed number of API calls per UTC day. Visit work (Visit Report
// polling, shifts) is "critical"; paperwork, photo retries, health probes and test/audit
// runs are "background" and stop while the remaining calls are inside the visit reserve.

export type CtPriority = 'critical' | 'background';
export interface CtQuota { limit: number; remaining: number; reset_at: string; updated_at: string; calls: Record<string, number> }
export type CtGate = { allow: true } | { allow: false; reason: 'daily_limit' | 'reserved'; resetAt: string; waitMs: number };

export const CT_RESERVE_SHARE = 0.6;
export const POLL_IDLE_MS = 6 * 3600000;
export const PAPERWORK_MIN_GAP_MS = 2 * 3600000;

export const reserveFor = (limit: number) => Math.ceil(Math.max(0, limit) * CT_RESERVE_SHARE);

/** A stored quota only counts until its reset time; after that the day is fresh. */
export function quotaLive(q: CtQuota | null | undefined, now: number): q is CtQuota {
  return !!q && Number.isFinite(Date.parse(q.reset_at)) && Date.parse(q.reset_at) > now;
}

export function quotaDecision(q: CtQuota | null | undefined, priority: CtPriority, now: number): CtGate {
  if (!quotaLive(q, now)) return { allow: true };
  const waitMs = Math.max(1000, Date.parse(q.reset_at) - now);
  if (q.remaining <= 0) return { allow: false, reason: 'daily_limit', resetAt: q.reset_at, waitMs };
  if (priority === 'background' && q.remaining <= reserveFor(q.limit)) return { allow: false, reason: 'reserved', resetAt: q.reset_at, waitMs };
  return { allow: true };
}

export function quotaMessage(gate: Exclude<CtGate, { allow: true }>): string {
  return `connecteam_daily_limit_exceeded; reset ${gate.resetAt}${gate.reason === 'reserved' ? '; remaining calls are kept for visit work' : ''}`;
}
export const isConnecteamQuotaError = (error: unknown) => String((error as Error)?.message ?? error).includes('connecteam_daily_limit_exceeded');

/** Folds one Connecteam response into the stored quota. Connecteam's headers are the truth when present. */
export function recordCall(q: CtQuota | null | undefined, label: string, seen: { limit?: number | null; remaining?: number | null; resetSec?: number | null; counted: boolean }, now: number): CtQuota | null {
  const resetAt = seen.resetSec && seen.resetSec > 0 ? new Date(seen.resetSec * 1000).toISOString() : quotaLive(q, now) ? q.reset_at : null;
  if (!resetAt) return q ?? null;
  const sameDay = !!q && q.reset_at === resetAt;
  const calls = sameDay ? { ...(q!.calls ?? {}) } : {};
  if (seen.counted) calls[label] = (calls[label] ?? 0) + 1;
  const limit = Number.isFinite(seen.limit as number) && (seen.limit as number) > 0 ? Number(seen.limit) : q?.limit ?? 100;
  const prior = sameDay ? q!.remaining : limit;
  const remaining = Number.isFinite(seen.remaining as number) && seen.remaining !== null && seen.remaining !== undefined
    ? Math.max(0, Number(seen.remaining)) : Math.max(0, prior - (seen.counted ? 1 : 0));
  return { limit, remaining, reset_at: resetAt, updated_at: new Date(now).toISOString(), calls };
}

/** Visit Reports are only fetched when a started visit still waits for one; otherwise a light check every few hours. */
export function shouldPollReports(input: { awaiting: number; lastPolledAt?: string | null; now: number }): boolean {
  if (input.awaiting > 0) return true;
  const last = Date.parse(input.lastPolledAt ?? '');
  return !Number.isFinite(last) || input.now - last >= POLL_IDLE_MS;
}

export function gapPassed(last: string | null | undefined, now: number, minMs: number): boolean {
  const at = Date.parse(last ?? '');
  return !Number.isFinite(at) || now - at >= minMs;
}

const BACKGROUND_JOBBER_ACTIONS = new Set(['inspect_connecteam', 'ct_readback', 'form_readback', 'sweep_qa_shifts', 'list_shifts', 'seed_checklists']);
/** Test and audit runs never spend the visit reserve; their clean-up always may. */
export function jobberActionPriority(action: unknown): CtPriority {
  const name = String(action ?? '');
  if (/^audit_cleanup_/.test(name)) return 'critical';
  return /^(audit_|test_)/.test(name) || BACKGROUND_JOBBER_ACTIONS.has(name) ? 'background' : 'critical';
}
