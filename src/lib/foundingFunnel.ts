/** Shape of admin_founding_dropoff, shared by the Funnel page and the Command card. */
export type FunnelReport = {
  since: string; until: string; generated_at: string;
  steps: { key: string; label: string; sessions: number }[];
  causes: { cause: string; sessions: number }[];
  step_time: Record<string, { n: number; median_ms: number | null }>;
  top_clicks: { step: string | null; label: string; sessions: number }[];
  fields: { field: string; focuses: number; invalid: number }[];
  prices: { fetches: number; ok: number; retry_ok: number; fallback: number; p50_ms: number | null; p90_ms: number | null } | null;
  tech_failures: number; partial_leads: number; hanger_scans_today: number;
  sessions: { session: string; started_at: string; src: string | null; zip: string | null; stop_step: string; seconds: number; cause: string; last_click: string | null }[];
};
export const FIELD_LABEL: Record<string, string> = { "f-first": "First name", "f-last": "Last name", "f-email": "Email", "f-phone": "Phone", "f-street": "Street address", "fz-other": "Other ZIP", "fz-wait": "Waitlist email" };
export const SRC_LABEL: Record<string, string> = { "hanger-foot": "Hanger · TOP card", "hanger-front": "Hanger · BOTTOM bar", "hanger-ref": "Hanger · referral" };
export const RANGES = { today: "Today", "24h": "Last 24h", "7d": "Last 7 days", campaign: "Since Dec 4" } as const;
export type RangeKey = keyof typeof RANGES;
export function rangeStart(r: RangeKey, now = new Date()): string {
  if (r === "24h") return new Date(now.getTime() - 86400000).toISOString();
  if (r === "7d") return new Date(now.getTime() - 7 * 86400000).toISOString();
  if (r === "campaign") return "2026-12-04T05:00:00Z";
  const d = now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  for (const off of [5, 4]) {
    const iso = `${d}T0${off}:00:00.000Z`;
    if (new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }) === "0") return iso;
  }
  return `${d}T05:00:00.000Z`;
}
/** Share of the previous step that continued, as a whole percent. */
export function stepRates(steps: FunnelReport["steps"]) {
  return steps.map((s, i) => ({ ...s, pctOfPrev: i === 0 ? 100 : steps[i - 1].sessions ? Math.round((s.sessions / steps[i - 1].sessions) * 100) : 0 }));
}
export const secs = (ms: number | null | undefined) => (ms == null ? "—" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s`);
