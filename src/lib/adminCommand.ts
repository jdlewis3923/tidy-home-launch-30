/** Pure helpers for the Tidy Command (admin Today) screen. Data comes from workforce-center, admin_alerts and KPI snapshots. */

export type CmdService = { service: string; label?: string; status: string; reason?: string; ready_pros: number; committed_members: number; unscheduled_members?: number };
export type CmdAlert = { id: string; alert_type?: string | null; title?: string | null; created_at: string };
export type Decision = { key: string; title: string; detail: string; cta: string; to: string; tone: 'amber' | 'red'; strong?: boolean };

export const SERVICE_NAME: Record<string, string> = { cleaning: 'HOME', lawn: 'LAWN', car: 'CAR' };
export const SERVICE_WORD: Record<string, string> = { cleaning: 'cleaning', lawn: 'lawn', car: 'car care' };
const SEV = ['GREEN', 'WATCH', 'UNVERIFIED', 'NO_READY_CAPACITY', 'RECRUIT', 'EXPEDITE', 'CRITICAL'];

/** "8 in-area leads (30 d) · quote rate 63% · booked 1" → numbers. */
export function parseSales(what: string | null | undefined): { inArea: number | null; quoteRate: number | null } {
  const s = what ?? '';
  const a = s.match(/(\d+)\s+in-area leads/i);
  const q = s.match(/quote rate\s+(\d+)%/i);
  return { inArea: a ? Number(a[1]) : null, quoteRate: q ? Number(q[1]) : null };
}

/** Chip on a service coverage card. */
export function coverageChip(s: CmdService): { label: string; tone: 'red' | 'amber' | 'green' } {
  if (s.ready_pros === 0 && s.committed_members > 0) return { label: 'URGENT', tone: 'red' };
  if (s.ready_pros === 0) return { label: 'NOT READY', tone: 'red' };
  if (s.status === 'CRITICAL' || s.status === 'EXPEDITE') return { label: 'URGENT', tone: 'red' };
  if (s.status === 'RECRUIT' || s.status === 'WATCH') return { label: 'WATCH', tone: 'amber' };
  return { label: 'READY', tone: 'green' };
}

export function coverageLine(s: CmdService): string {
  if (s.committed_members > 0) {
    const unsched = (s.unscheduled_members ?? 0) > 0 ? ' · unscheduled' : '';
    return `${s.committed_members} booking${s.committed_members === 1 ? '' : 's'}${unsched}`;
  }
  return s.ready_pros > 0 ? 'Ready for bookings' : 'Readiness pending';
}

/** The one service that most needs Justin today, or null when nothing is at risk. */
export function topPriority(services: CmdService[]): { service: CmdService; headline: string; body: string } | null {
  const atRisk = services.filter((s) => s.committed_members > 0 && (s.ready_pros === 0 || ['CRITICAL', 'EXPEDITE', 'NO_READY_CAPACITY'].includes(s.status)));
  const pool = atRisk.length ? atRisk : services.filter((s) => ['CRITICAL', 'EXPEDITE'].includes(s.status));
  if (!pool.length) return null;
  const s = [...pool].sort((a, b) => b.committed_members - a.committed_members || SEV.indexOf(b.status) - SEV.indexOf(a.status))[0];
  const word = SERVICE_WORD[s.service] ?? s.service;
  const n = s.committed_members;
  const body = s.ready_pros === 0
    ? `${n} booked household${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} confirmed coverage. No ${word} Pro is cleared yet.`
    : (s.reason ?? `${word} capacity needs review.`);
  return { service: s, headline: `Get ${word}`, body };
}

/** Alerts + counts → the short "Needs your decision" list (noise collapsed, most important first). */
export function buildDecisions(input: { alerts: CmdAlert[]; paperwork: number | null; webhookPct: number | null }): Decision[] {
  const out: Decision[] = [];
  const skip = new Set(['ops_digest', 'kpi_alert_sms_failed', 'cron_manifest_drift']);
  const stale = input.alerts.filter((a) => a.alert_type === 'cron_stale');
  const social = input.alerts.filter((a) => /^Social slot missed/i.test(a.title ?? ''));
  const leads = input.alerts.filter((a) => /lead|inquiry|lsa/i.test(a.alert_type ?? ''));
  const size = input.alerts.filter((a) => /size/i.test(`${a.alert_type} ${a.title}`));
  for (const a of size.slice(0, 1)) out.push({ key: `size:${a.id}`, title: 'Verify booked home’s size', detail: a.title ?? 'Size review waiting', cta: 'Review size', to: '/admin/size-review', tone: 'amber' });
  if (leads.length) {
    const t = leads[0].title ?? '';
    const src = /meta/i.test(leads[0].alert_type ?? '') ? 'Meta inquiry' : /lsa|google/i.test(leads[0].alert_type ?? '') ? 'Google inquiry' : 'Inquiry';
    const zip = /ZIP not supplied/i.test(t) ? 'ZIP not supplied' : (t.match(/\b(33\d{3})\b/)?.[1] ? `ZIP ${t.match(/\b(33\d{3})\b/)![1]}` : '');
    out.push({ key: 'leads', title: leads.length > 1 ? `Review ${leads.length} new customer inquiries` : 'Review new customer inquiry', detail: [src, zip].filter(Boolean).join(' · '), cta: 'Open inquiry', to: '/admin/leads', tone: 'amber' });
  }
  if (input.paperwork) out.push({ key: 'paperwork', title: 'Clear outstanding Pro paperwork', detail: `${input.paperwork} paperwork item${input.paperwork === 1 ? '' : 's'} waiting for review`, cta: 'Review paperwork', to: '/admin/paperwork', tone: 'amber' });
  if (social.length) out.push({ key: 'social', title: 'Catch up missed social posts', detail: `${social.length} scheduled post${social.length === 1 ? '' : 's'} did not go out`, cta: 'Review posts', to: '/admin/social', tone: 'amber' });
  const used = new Set([...stale, ...social, ...leads, ...size].map((a) => a.id));
  for (const a of input.alerts) {
    if (used.has(a.id) || skip.has(a.alert_type ?? '')) continue;
    out.push({ key: `a:${a.id}`, title: (a.title ?? 'Alert').replace(/\s*·.*$/, ''), detail: (a.alert_type ?? 'alert').replace(/_/g, ' '), cta: 'Review', to: '/admin/alerts', tone: 'amber' });
  }
  if (stale.length) out.push({ key: 'cron', title: 'Restart stalled scheduled jobs', detail: `${stale.length} job${stale.length === 1 ? '' : 's'} not running`, cta: 'Inspect health', to: '/admin/health', tone: 'red', strong: true });
  if (input.webhookPct != null && input.webhookPct < 99) out.push({ key: 'webhook', title: 'Investigate webhook delivery', detail: `${input.webhookPct}% shown · target 99%`, cta: 'Inspect health', to: '/admin/health', tone: 'red', strong: true });
  // amber items first, system items last (as designed); cap the list
  const amber = out.filter((d) => d.tone === 'amber').slice(0, 4);
  const red = out.filter((d) => d.tone === 'red');
  return [...amber, ...red].slice(0, 6);
}

export const CHANNEL_NAME: Record<string, string> = { lsa: 'Google LSA', meta: 'Meta' };
