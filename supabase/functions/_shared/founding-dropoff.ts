export type FoundingDropoff = {
  steps: { key: string; label: string; sessions: number }[];
  causes: { cause: string; sessions: number }[];
  prices: { fetches: number; ok: number; retry_ok: number; fallback: number; p50_ms: number | null } | null;
  tech_failures: number;
  partial_leads: number;
};

/** Digest lines for the 9 AM / 9 PM owner email; values come from admin_founding_dropoff. */
export function foundingDropoffLines(r: FoundingDropoff): string[] {
  const steps = r.steps.map((s) => `${s.label} ${s.sessions}`).join(' → ');
  const causes = r.causes.slice(0, 4).map((c) => `${c.cause} (${c.sessions})`).join(' · ') || 'none';
  const p = r.prices;
  const price = p && p.fetches ? `Live prices ${p.ok + p.retry_ok}/${p.fetches} · median ${p.p50_ms ?? '—'} ms · ${p.fallback} backup` : 'Live prices: no lookups';
  const lines = [`Visits: ${steps}`, `Drop-off causes: ${causes}`, price, `Unfinished reservations to follow up: ${r.partial_leads}`];
  if (r.tech_failures > 0) lines.unshift(`EMERGENCY · ${r.tech_failures} technical failures hit real visitors`);
  return lines;
}
