import { describe, expect, it } from 'vitest';
import { linkedinPayload, linkedinReceiptValid, linkedinNeedsConfirmation, normalizeLinkedinReceipt } from '../../supabase/functions/_shared/linkedin-contract';
describe('LinkedIn Zap contract', () => {
  it('photo sends exactly the four fields with full caption', () => expect(linkedinPayload('Full text\n#Tidy', 'calendar-id', 'https://example.com/callback', 'https://example.com/finished.jpg')).toEqual({caption:'Full text\n#Tidy', post_id:'calendar-id', callback_url:'https://example.com/callback', image_url:'https://example.com/finished.jpg'}));
  it('text omits image_url entirely', () => expect(Object.keys(linkedinPayload('Text #Tidy', 'id', 'https://example.com/callback'))).toEqual(['caption','callback_url','post_id']));
  it('times out at ten minutes, not before', () => { expect(linkedinNeedsConfirmation(0,599999)).toBe(false); expect(linkedinNeedsConfirmation(0,600000)).toBe(true); });
  it('never times out a post with a URN', () => expect(linkedinNeedsConfirmation(0,999999,'urn:li:share:123')).toBe(false));
  const id = '63a8d35f-b3ad-4254-a14a-a7fc41ab02f4';
  it('accepts a receipt with extra fields and keeps its link', () => expect(normalizeLinkedinReceipt({ post_id: id, linkedin_urn: 'urn:li:share:123', linkedin_url: 'https://www.linkedin.com/feed/update/urn:li:share:123', status: 'posted', zap_meta: 'x' })).toEqual({ ok: true, post_id: id, linkedin_urn: 'urn:li:share:123', linkedin_url: 'https://www.linkedin.com/feed/update/urn:li:share:123' }));
  it('finds the URN inside the link and builds a link when none is sent', () => {
    expect(normalizeLinkedinReceipt({ post_id: id, linkedin_url: 'https://www.linkedin.com/feed/update/urn%3Ali%3AugcPost%3A77/' })).toMatchObject({ ok: true, linkedin_urn: 'urn:li:ugcPost:77' });
    expect(normalizeLinkedinReceipt({ post_id: id, linkedin_urn: 'urn:li:share:9', status: 'Posted' })).toEqual({ ok: true, post_id: id, linkedin_urn: 'urn:li:share:9', linkedin_url: 'https://www.linkedin.com/feed/update/urn:li:share:9' });
  });
  it('never confirms without a real post URN, a calendar id or a success status', () => {
    expect(normalizeLinkedinReceipt({ post_id: id, linkedin_urn: 'urn:li:image:5', status: 'posted' })).toMatchObject({ ok: false, reason: 'no LinkedIn post URN in the receipt' });
    expect(normalizeLinkedinReceipt({ post_id: 'test', linkedin_urn: 'urn:li:share:9' })).toMatchObject({ ok: false });
    expect(normalizeLinkedinReceipt({ post_id: id, linkedin_urn: 'urn:li:share:9', status: 'failed' })).toMatchObject({ ok: false });
    expect(normalizeLinkedinReceipt(null)).toMatchObject({ ok: false, fields: [] });
  });
  it('validates LinkedIn receipts', () => { expect(linkedinReceiptValid('urn:li:share:123','https://www.linkedin.com/feed/update/urn:li:share:123/')).toBe(true); expect(linkedinReceiptValid('urn:li:share:123','https://evil.example/posts/123')).toBe(false); });
});