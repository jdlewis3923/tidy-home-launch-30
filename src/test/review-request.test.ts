import { it, expect } from 'vitest';
import { reviewRequestCopy, GOOGLE_REVIEW_URL } from '../../supabase/functions/_shared/review-request';
it('review request is ungated and suggests naming the Pro in both languages', () => {
  const en = reviewRequestCopy(false, 'Ana'); const es = reviewRequestCopy(true, 'Ana');
  expect(en.body).toContain('mention Ana'); expect(es.body).toContain('menciona a Ana, tu Pro');
  expect(en.body).toContain('good or bad'); expect(es.body).toContain('buena o mala');
  expect(reviewRequestCopy(false, null).body).not.toContain('mention');
  expect(GOOGLE_REVIEW_URL).toBe('https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM');
});

// Owner rule: customer Spanish always addresses the reader as tú, never usted.
import { VISIT_RULES } from '../lib/visitRules';
import { START_PENDING_LINE } from '../lib/launch';
it('customer Spanish uses tú, never usted', () => {
  const es = [reviewRequestCopy(true, 'Ana').title, reviewRequestCopy(true, 'Ana').body, START_PENDING_LINE.es, ...VISIT_RULES.flatMap((r) => r.es)].join(' ');
  expect(es).not.toMatch(/\busted\b|\b[Ss]u (Pro|plan|cuenta|primera visita)\b|\b(Toque|Revise|Reporte|Deje|Vea|Responda)\b|\ble (ofrecemos|llamaremos|fue)\b/);
  expect(START_PENDING_LINE.es).toBe('Confirmaremos tu Pro de Tidy, el día y tu primera visita antes de cualquier cobro');
});
