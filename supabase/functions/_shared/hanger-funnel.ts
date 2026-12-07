export type HangerPlacement = {
  src: 'hanger-foot' | 'hanger-front' | 'hanger-ref';
  label: 'TOP reserve card' | 'BOTTOM navy bar' | 'Back referral QR';
  scans: number;
  zip_picked: number;
  reached_price: number;
  reservation_submitted: number;
  attributed_reservations: number;
};

export type HangerPeriod = {
  starts_at: string;
  unique_scans: number;
  zip_picked: number;
  reached_price: number;
  reservation_submitted: number;
  attributed_reservations: number;
  zips: Record<string, number>;
  placements: HangerPlacement[];
};

export type HangerReport = {
  generated_at: string;
  campaign_start: string;
  last_12h: HangerPeriod;
  campaign: HangerPeriod;
};

const zipList = (period: HangerPeriod) => {
  const entries = Object.entries(period.zips ?? {});
  return entries.length ? entries.map(([zip, count]) => `${zip}: ${count}`).join(', ') : 'none';
};

/** One renderer for the 9 AM and 9 PM owner email; values come from admin_hanger_funnel. */
export function hangerDigestLines(report: HangerReport): string[] {
  const periods = [
    ['Last 12h', report.last_12h],
    ['Campaign to date', report.campaign],
  ] as const;
  return periods.flatMap(([label, period]) => [
    `${label} · ${period.unique_scans} unique scans · ZIP picked ${period.zip_picked} (${zipList(period)}) · Reached price ${period.reached_price} · Reservation submitted ${period.reservation_submitted} · Reservations attributed ${period.attributed_reservations}`,
    ...period.placements.map((p) =>
      `${label} · ${p.label}: ${p.scans} scans / ${p.zip_picked} ZIP / ${p.reached_price} price / ${p.reservation_submitted} submitted / ${p.attributed_reservations} reservations`
    ),
  ]);
}

export type SourceZipCounts = Record<string, Record<string, { scans: number; starts: number; reservations: number }>>;
const SOURCE_LABEL: Record<string, string> = { hanger: 'Hangers (hanger-*)', nextdoor: 'Nextdoor (nd-*)', facebook_groups: 'Facebook groups (fbg-*)' };
/** Today's per-ZIP scans/starts/reservations by source, from admin_source_zip_counts. */
export function sourceZipDigestLines(counts: SourceZipCounts): string[] {
  return ['hanger', 'nextdoor', 'facebook_groups'].map((grp) => {
    const zips = Object.entries(counts?.[grp] ?? {}).sort(([a], [b]) => a.localeCompare(b));
    if (!zips.length) return `Today · ${SOURCE_LABEL[grp]}: no scans`;
    const t = zips.reduce((n, [, v]) => ({ scans: n.scans + v.scans, starts: n.starts + v.starts, reservations: n.reservations + v.reservations }), { scans: 0, starts: 0, reservations: 0 });
    return `Today · ${SOURCE_LABEL[grp]}: ${t.scans} scans / ${t.starts} starts / ${t.reservations} reservations — ${zips.map(([z, v]) => `${z}: ${v.scans}/${v.starts}/${v.reservations}`).join(', ')}`;
  });
}
