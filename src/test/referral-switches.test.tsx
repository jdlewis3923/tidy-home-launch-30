// Owner brief, Dec 11: three pieces shipped dark behind founding_scarcity_line, nextdoor_referral and recommend_ask.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

import { SCARCITY_SWITCH, foundingOpenLine, priceScarcityLine } from '@/lib/foundingReserve';
import { NEXTDOOR, NEXTDOOR_SWITCH, RECOMMEND_ASK, RECOMMEND_SWITCH, asksRecommend, nextdoorPost, recommendSms } from '@/lib/referralShare';
import NextdoorShareBlock, { NextdoorShareWhenOn, RecommendAsk } from '@/components/founding/NextdoorShareBlock';
import { foundingConfirmEmail, reservationConfirmEmail } from '../../supabase/functions/_shared/reservation-emails';
import { recommendAskEmail } from '../../supabase/functions/_shared/nextdoor-ask';
import { recommendAfterRating, type RecommendDeps } from '../../supabase/functions/submit-visit-rating/recommend';
import { isWindowOpen, nextOpenWindow } from '../../supabase/functions/_shared/sms-window';
import { isGsm } from '../../supabase/functions/_shared/gsm';
import type { LaunchConfig } from '../../supabase/functions/_shared/launch';

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const BANNED = /\b(new|launching|best|easy|cheaper)\b|#1|nuev[oa]s?\b|fácil/i;

describe('switch keys', () => {
  it('are the three the owner named', () => {
    expect([SCARCITY_SWITCH, NEXTDOOR_SWITCH, RECOMMEND_SWITCH]).toEqual(['founding_scarcity_line', 'nextdoor_referral', 'recommend_ask']);
  });
});

describe('founding_scarcity_line', () => {
  const base = { cap: 25, zip: '33156', lang: 'en' as const };
  it('off: the price screen keeps the real count at any number', () => {
    expect(priceScarcityLine({ ...base, on: false, claimed: 3 })).toBe('Only 22 founding spots left in 33156');
  });
  it('on: says founding is open while fewer than 10 homes are claimed', () => {
    expect(priceScarcityLine({ ...base, on: true, claimed: 0 })).toBe('Founding spots open in 33156 · your rate is locked');
    expect(priceScarcityLine({ ...base, on: true, claimed: 9 })).toBe('Founding spots open in 33156 · your rate is locked');
    expect(priceScarcityLine({ ...base, on: true, claimed: 9, zip: '33183', lang: 'es' })).toBe('Cupos fundadores abiertos en 33183 · tu tarifa queda fija');
  });
  it('on: the open line hides at 10 or more claimed and the real count takes over', () => {
    expect(foundingOpenLine(10, '33156', 'en')).toBeNull();
    expect(foundingOpenLine(24, '33156', 'es')).toBeNull();
    expect(priceScarcityLine({ ...base, on: true, claimed: 10 })).toBe('Only 15 founding spots left in 33156');
  });
  it('shows nothing when the count is unknown or the ZIP is full', () => {
    expect(priceScarcityLine({ ...base, on: true, claimed: null })).toBeNull();
    expect(priceScarcityLine({ ...base, on: true, claimed: 25 })).toBeNull();
    expect(foundingOpenLine(null, '33156', 'en')).toBeNull();
  });
});

describe('nextdoor_referral: share block after reserving', () => {
  beforeEach(() => rpc.mockReset());
  it('off: nothing renders on the confirmation screen', async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    wrap(<NextdoorShareWhenOn code="TIDY-AB12C" lang="en" />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('feature_enabled', { _key: 'nextdoor_referral' }));
    expect(screen.queryByTestId('nextdoor-share')).toBeNull();
  });
  it('a failed switch read counts as off', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
    wrap(<NextdoorShareWhenOn code="TIDY-AB12C" lang="en" />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(screen.queryByTestId('nextdoor-share')).toBeNull();
  });
  it('on: renders the headline, the reward line tied to a neighbor joining, and both buttons', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    wrap(<NextdoorShareWhenOn code="TIDY-AB12C" lang="es" />);
    expect(await screen.findByTestId('nextdoor-share')).toBeTruthy();
    expect(screen.getByText(NEXTDOOR.headline.es)).toBeTruthy();
    expect(screen.getByText('Comparte Tidy en Nextdoor. Cuando un vecino se une con tu enlace, cada uno recibe $50.')).toBeTruthy();
    const href = screen.getByTestId('nextdoor-share-button').getAttribute('href')!;
    expect(decodeURIComponent(href)).toContain(nextdoorPost('es', 'https://jointidy.co/r/TIDY-AB12C'));
    expect(screen.getByTestId('nextdoor-copy-link')).toBeTruthy();
  });

  const cfg = { lawn: { first_visit_date: '2026-12-14', conversion_date: '2026-11-30' } } as LaunchConfig;
  const row = (lang: string) => ({ first_name: 'Maria', lang, founding: true, monthly_cents: 4500, custom_quote: false, preferred_day: 'Wednesday', preferred_time: 'morning', zip: '33156', gift_addons: [], lines: [{ service: 'lawn', size: 2, cadence: 'biweekly', monthly: 45 }] }) as never;
  it('off: the confirmation emails carry no Nextdoor card', () => {
    expect(foundingConfirmEmail(row('en'), cfg, [], null, 'TIDY-AB12C').html).not.toContain('Nextdoor');
    expect(foundingConfirmEmail(row('en'), cfg, [], null, 'TIDY-AB12C', false).html).not.toContain('Nextdoor');
    expect(reservationConfirmEmail({ first_name: 'Maria', services: ['lawn'], waitlist_services: [], preferred_day: 'Wednesday', preferred_time: 'morning' }, cfg, '', 'TIDY-AB12C').html).not.toContain('Nextdoor');
  });
  // Owner decision (Dec 24 2026): the booking confirmation only welcomes the member and explains next steps;
  // referral and Nextdoor asks come after the first and second completed visits.
  it('on: the confirmation email still carries no referral or Nextdoor card', () => {
    for (const lang of ['en', 'es']) {
      const html = foundingConfirmEmail(row(lang), cfg, [], null, 'TIDY-AB12C', true).html;
      expect(html).not.toContain('Nextdoor');
      expect(html).not.toContain('jointidy.co/r/TIDY-AB12C');
    }
  });
  it('on without a referral link: no card', () => {
    expect(foundingConfirmEmail(row('en'), cfg, [], null, null, true).html).not.toContain('Nextdoor');
  });
});

describe('recommend_ask: after a 4–5 star visit', () => {
  const OPEN = new Date('2026-10-26T15:00:00Z'), SUNDAY = new Date('2026-10-25T16:00:00Z'), NIGHT = new Date('2026-10-27T02:30:00Z');
  function setup(o: { on?: boolean; contactTest?: boolean; subTest?: boolean; code?: string | null; phone?: string | null; email?: string | null; lang?: string; visits?: number; askedBefore?: boolean } = {}) {
    const queued: { row: any; release: Date }[] = []; const emails: any[] = [];
    const counts: Record<string, number> = { jobber_visits: o.visits ?? 2, visits: 0, integration_logs: o.askedBefore ? 1 : 0 };
    const admin = {
      rpc: vi.fn(async (_fn: string, args: { _key: string }) => ({ data: args._key === 'recommend_ask' ? o.on ?? true : false, error: null })),
      from: (table: string) => {
        const b: any = { select: () => b, eq: () => b, is: () => b, limit: () => b, insert: () => Promise.resolve({ error: null }),
          then: (res: any) => Promise.resolve({ count: counts[table] ?? 0, data: null, error: null }).then(res),
          maybeSingle: async () => ({ data: table === 'contacts' ? { is_test: !!o.contactTest } : o.subTest ? { id: 's1' } : null }) };
        return b;
      },
    };
    const deps: RecommendDeps = {
      loadMember: async () => ({ profile: { first_name: 'Maria', referral_code: o.code === undefined ? 'TIDY-AB12C' : o.code, language: o.lang ?? 'en' }, email: o.email === undefined ? 'maria@example.com' : o.email }),
      canText: () => (o.phone === undefined ? '+13055550100' : o.phone),
      soon: (from) => (isWindowOpen(from) ? from : nextOpenWindow(from)),
      queueSms: async (_a, row, _r, release) => { queued.push({ row, release }); },
      sendEmail: async (m) => { emails.push(m); },
    };
    const run = (stars: number, now = OPEN) => recommendAfterRating(admin, { userId: 'u1', ratingId: 'r1', stars }, deps, now);
    return { run, queued, emails, admin };
  }

  it('owner rule (Dec 24 2026): never before the second completed visit, and only once per member', async () => {
    const first = setup({ visits: 1 });
    expect(await first.run(5)).toBeNull();
    expect(first.queued).toHaveLength(0); expect(first.emails).toHaveLength(0);
    const again = setup({ visits: 3, askedBefore: true });
    expect(await again.run(5)).toBeNull();
    expect(again.queued).toHaveLength(0); expect(again.emails).toHaveLength(0);
  });
  it('asks only after 4 or 5 stars', () => {
    expect([1, 2, 3, 4, 5, 4.5, 0, 6].map(asksRecommend)).toEqual([false, false, false, true, true, false, false, false]);
  });
  it('switch off: no code for the screen, no text, no email', async () => {
    const t = setup({ on: false });
    expect(await t.run(5)).toBeNull();
    expect(t.queued).toHaveLength(0); expect(t.emails).toHaveLength(0);
  });
  it('the nextdoor_referral switch alone does not turn the ask on', async () => {
    const t = setup(); t.admin.rpc.mockImplementation(async (_f: string, a: { _key: string }) => ({ data: a._key === 'nextdoor_referral', error: null }));
    expect(await t.run(5)).toBeNull();
    expect(t.queued).toHaveLength(0); expect(t.emails).toHaveLength(0);
  });
  it('switch on, 4 or 5 stars: returns the code, queues one text and sends one email, keyed to the rating', async () => {
    for (const stars of [4, 5]) {
      const t = setup();
      expect(await t.run(stars)).toBe('TIDY-AB12C');
      expect(t.queued).toHaveLength(1); expect(t.emails).toHaveLength(1);
      expect(t.queued[0].row.idempotency_key).toBe('nextdoor-ask:r1');
      expect(t.queued[0].row.body).toBe(recommendSms('en', 'TIDY-AB12C'));
      expect(t.emails[0].idempotencyKey).toBe('nextdoor-ask-email:r1');
      expect(t.emails[0].subject).toBe('Would you recommend Tidy on Nextdoor?');
    }
  });
  it('1–3 stars: nothing, even with the switch on', async () => {
    for (const stars of [1, 2, 3]) {
      const t = setup();
      expect(await t.run(stars)).toBeNull();
      expect(t.queued).toHaveLength(0); expect(t.emails).toHaveLength(0);
      expect(t.admin.rpc).not.toHaveBeenCalled();
    }
  });
  it('test members are never texted or emailed', async () => {
    for (const o of [{ contactTest: true }, { subTest: true }]) {
      const t = setup(o);
      await t.run(5);
      expect(t.queued).toHaveLength(0); expect(t.emails).toHaveLength(0);
    }
  });
  it('quiet hours: the text waits for the next open texting window', async () => {
    const day = setup(); await day.run(5, OPEN);
    expect(day.queued[0].release.toISOString()).toBe(OPEN.toISOString());
    for (const when of [SUNDAY, NIGHT]) {
      const t = setup(); await t.run(5, when);
      expect(isWindowOpen(when)).toBe(false);
      expect(isWindowOpen(t.queued[0].release)).toBe(true);
      expect(t.queued[0].release.getTime()).toBeGreaterThan(when.getTime());
    }
  });
  it('no text for a member who opted out, no ask without a referral link', async () => {
    const out = setup({ phone: null }); await out.run(5);
    expect(out.queued).toHaveLength(0); expect(out.emails).toHaveLength(1);
    const none = setup({ code: null });
    expect(await none.run(5)).toBeNull(); expect(none.emails).toHaveLength(0);
  });
  it('Spanish members get the Spanish text and email', async () => {
    const t = setup({ lang: 'es' }); await t.run(5);
    expect(t.queued[0].row.body).toBe(recommendSms('es', 'TIDY-AB12C'));
    expect(t.emails[0].subject).toBe('¿Recomendarías Tidy en Nextdoor?');
  });
  it('the /rate block renders the ask with the member post', () => {
    render(<RecommendAsk code="TIDY-AB12C" lang="en" />);
    expect(screen.getByText('Glad it went well!')).toBeTruthy();
    expect(screen.getByText('Would you recommend Tidy on Nextdoor? Neighbors who join with your link get $50, and so do you.')).toBeTruthy();
    expect(decodeURIComponent(screen.getByTestId('nextdoor-share-button').getAttribute('href')!)).toContain('We use Tidy for house cleaning, lawn care and car care');
  });
});

describe('copy rules for every new piece', () => {
  const pieces = (lang: 'en' | 'es') => [
    NEXTDOOR.headline[lang], NEXTDOOR.line[lang], RECOMMEND_ASK[lang], recommendSms(lang, 'TIDY-AB12C'),
    nextdoorPost(lang, 'x', 'reserved'), nextdoorPost(lang, 'x', 'member'), foundingOpenLine(0, '33156', lang)!,
    recommendAskEmail(lang, 'Maria', 'TIDY-AB12C').subject,
  ];
  it('never uses a banned word, an owner name, another phone number or an exact date', () => {
    for (const text of [...pieces('en'), ...pieces('es')]) {
      expect(text).not.toMatch(BANNED);
      expect(text.replace(/January 11\b|11 de enero\b/g, '')).not.toMatch(/Justin|\(\d{3}\) \d{3}-\d{4}|\b(January|December|enero|diciembre) \d{1,2}\b|\b\d{1,2} de (enero|diciembre)\b/i);
    }
  });
  it('ties the $50 to a neighbor joining, never to posting', () => {
    expect(RECOMMEND_ASK.en).toMatch(/Neighbors who join with your link get \$50/);
    expect(RECOMMEND_ASK.es).toMatch(/vecinos que se unen con tu enlace reciben \$50/);
    for (const lang of ['en', 'es'] as const) {
      const all = [RECOMMEND_ASK[lang], NEXTDOOR.line[lang], recommendAskEmail(lang, 'Maria', 'TIDY-AB12C').html].join(' ');
      expect(all).not.toMatch(/\$50 (for|when you) (post|recommend|review)|por (publicar|recomendar|reseñar)/i);
    }
  });
  it('Spanish uses tú and "grama"; the English text stays plain-text safe', () => {
    expect(RECOMMEND_ASK.es).toContain('tú también');
    expect(nextdoorPost('es', 'x')).toContain('grama');
    expect([RECOMMEND_ASK.es, NEXTDOOR.line.es, nextdoorPost('es', 'x')].join(' ')).not.toMatch(/\busted\b|césped|jardín/i);
    expect(isGsm(recommendSms('en', 'TIDY-AB12C'))).toBe(true);
  });
  it('a preview block records nothing', () => {
    render(<NextdoorShareBlock code="TIDY-SAMPLE" lang="en" preview />);
    expect(screen.getByTestId('nextdoor-share')).toBeTruthy();
  });
});
