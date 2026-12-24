/** Resolve only established service-scheduled actions, never a manual admin request. */
export function scheduledJobIdentity(fn: string, body: Record<string, unknown>, trusted: boolean): string | null {
  if (!trusted) return null;
  const action = body.action;
  if (fn === 'jobber-sync' && action === 'reconcile') return 'jobber-reconcile-nightly';
  if (fn === 'jobber-sync' && action === 'poll_reports') return 'connecteam-visit-reports-10min';
  if (fn === 'connecteam-paperwork' && (!action || action === 'sync')) return 'connecteam-paperwork-15min';
  if (fn === 'pro-pay' && action === 'statements') return 'pro-pay-statements-friday';
  if (fn === 'pro-application' && action === 'retry_photos') return 'pro-photos-retry-hourly';
  if (fn === 'hiring-triggers' && action === 'tick') return 'hiring-triggers-tick';
  if (fn === 'workforce-center' && action === 'snapshot') return 'workforce-center-snapshot';
  if (fn === 'sales-desk' && ['tick', 'nightly', 'weekly'].includes(String(body.mode))) return `sales-desk-${body.mode}`;
  if (fn === 'kpi-alerts' && (body.window === 'am' || body.window === 'pm')) return `kpi-alerts-${body.window}`;
  if (fn === 'kpi-rollup' && (body.window === 'am' || body.window === 'pm')) return `kpi-rollup-${body.window}`;
  const single: Record<string, string> = {
    'sms-status-backfill': 'sms-status-backfill-hourly',
    'visit-photo-retention': 'visit-photo-retention-daily',
    'kpi-calendar-sync': 'kpi-calendar-sync-daily',
    'admin-alert-dispatch': 'admin-alert-dispatch',
    'ops-agents': 'ops-agents-tick',
    'sms-outbox-release': 'sms-outbox-release',
    'member-ops-tick': 'member-ops-tick-daily',
    'schedule-tick': 'schedule-tick-hourly',
    'roadmap-tick': 'roadmap-tick',
    'lifecycle-tick': 'lifecycle-tick-15min',
    'google-reviews-poller': 'google-reviews-poller-1h',
    'kpi-external-fetch': 'kpi-external-hourly',
    'kpi-compute': body.mode === 'realtime' ? 'kpi-compute-realtime' : 'kpi-compute-hourly',
    'sheets-master-sync': 'sheets-master-sync-1h',
    'social-launch-publisher': 'social-launch-publisher',
    'social-plan': 'social-plan-nightly',
    'pro-demand-report': 'pro-demand-report',
    'referral-bonus-check': 'referral-bonus-check-daily',
  };
  return single[fn] ?? null;
}