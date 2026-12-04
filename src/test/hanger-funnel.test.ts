import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { hangerDigestLines, type HangerReport } from '../../supabase/functions/_shared/hanger-funnel';

const placement = (src: 'hanger-foot' | 'hanger-front' | 'hanger-ref', label: 'TOP reserve card' | 'BOTTOM navy bar' | 'Back referral QR', scans: number, zip = 0, price = 0, submitted = 0, reservations = 0) => ({
  src, label, scans, zip_picked: zip, reached_price: price, reservation_submitted: submitted, attributed_reservations: reservations,
});

const report: HangerReport = {
  generated_at: '2026-12-04T14:00:00Z',
  campaign_start: '2026-12-04T05:00:00Z',
  last_12h: {
    starts_at: '2026-12-04T02:00:00Z', unique_scans: 3, zip_picked: 2, reached_price: 1,
    reservation_submitted: 1, attributed_reservations: 1, zips: { '33156': 2 },
    placements: [
      placement('hanger-foot', 'TOP reserve card', 2, 2, 1, 1, 1),
      placement('hanger-front', 'BOTTOM navy bar', 1),
      placement('hanger-ref', 'Back referral QR', 0),
    ],
  },
  campaign: {
    starts_at: '2026-12-04T05:00:00Z', unique_scans: 8, zip_picked: 5, reached_price: 3,
    reservation_submitted: 2, attributed_reservations: 2, zips: { '33156': 3, '33186': 2 },
    placements: [
      placement('hanger-foot', 'TOP reserve card', 4, 3, 2, 1, 1),
      placement('hanger-front', 'BOTTOM navy bar', 3, 2, 1, 1, 1),
      placement('hanger-ref', 'Back referral QR', 1),
    ],
  },
};

describe('door-hanger owner digest', () => {
  it('renders both periods, the real funnel, ZIPs, and attributed reservations', () => {
    const lines = hangerDigestLines(report);
    expect(lines).toHaveLength(8);
    expect(lines[0]).toBe('Last 12h · 3 unique scans · ZIP picked 2 (33156: 2) · Reached price 1 · Reservation submitted 1 · Reservations attributed 1');
    expect(lines[4]).toBe('Campaign to date · 8 unique scans · ZIP picked 5 (33156: 3, 33186: 2) · Reached price 3 · Reservation submitted 2 · Reservations attributed 2');
  });

  it('uses the swapped printed-code mapping exactly', () => {
    const lines = hangerDigestLines(report);
    expect(lines[1]).toContain('TOP reserve card: 2 scans / 2 ZIP / 1 price / 1 submitted / 1 reservations');
    expect(lines[2]).toContain('BOTTOM navy bar: 1 scans');
    expect(lines[3]).toContain('Back referral QR: 0 scans');
    expect(lines[1]).not.toContain('hanger-foot');
    expect(lines[2]).not.toContain('hanger-front');
  });

  it('deduplicates scan sessions and excludes test or signed-in admin events in the database report', () => {
    const sql = readFileSync('drizzle/migrations/0356_door_hanger_funnel_reporting.sql', 'utf8');
    expect(sql).toContain('SELECT DISTINCT e.session_id, e.src');
    expect(sql).toContain('AND NOT e.is_test');
    expect(sql).toContain("public.has_role(auth.uid(), 'admin')");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.admin_hanger_funnel(timestamptz, timestamptz) FROM PUBLIC, anon");
  });
});
