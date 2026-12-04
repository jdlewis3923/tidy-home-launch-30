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
