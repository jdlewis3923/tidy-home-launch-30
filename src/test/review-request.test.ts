import { it, expect } from 'vitest';
import { reviewRequestCopy, GOOGLE_REVIEW_URL } from '../../supabase/functions/_shared/review-request';
it('review request is ungated and suggests naming the Pro in both languages', () => {
  const en = reviewRequestCopy(false, 'Ana'); const es = reviewRequestCopy(true, 'Ana');
  expect(en.body).toContain('mention Ana'); expect(es.body).toContain('mencione a Ana');
  expect(en.body).toContain('good or bad'); expect(es.body).toContain('buena o mala');
  expect(reviewRequestCopy(false, null).body).not.toContain('mention');
  expect(GOOGLE_REVIEW_URL).toBe('https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM');
});
