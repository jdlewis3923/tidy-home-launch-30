import { describe, expect, it } from 'vitest';
import { SIZE_CONFIRM_START, approveLink, sizeAlertDue, sizeChannel, sizeMessage, sizeState, type SizeRow } from '../../supabase/functions/_shared/size-confirm';
import { isGsm } from '../../supabase/functions/_shared/gsm';

const base: SizeRow = {
  id: 'r1', created_at: '2026-12-09T15:00:00Z', status: 'reserved', first_name: 'Ana', lang: 'en', services: ['cleaning'], monthly_cents: 13900,
  sms_consent: true, phone: '3055550100', cleaning_verified_at: null, cleaning_verified_size: null, cleaning_size_confirmation: null, cleaning_confirm_token: null,
  lawn_verified_at: null, lawn_verified_size: null, lawn_size_confirmation: null, lawn_confirm_token: null,
};
const verified = { cleaning_verified_at: '2026-12-09T16:00:00Z', cleaning_verified_size: '1', cleaning_size_confirmation: 'not_needed' };
const TOKEN = 'a'.repeat(48);

describe('size confirmation within 24 hours', () => {
  it('waits until every selected service is verified', () => {
    expect(sizeState(base)).toBe('waiting');
    expect(sizeMessage(base)).toBeNull();
    expect(sizeState({ ...base, ...verified, services: ['cleaning', 'lawn'] })).toBe('waiting');
    expect(sizeState({ ...base, ...verified })).toBe('confirmed');
    expect(sizeState({ ...base, services: ['detailing'] })).toBe('none');
  });
  it('confirms the price and says nothing is charged yet', () => {
    const m = sizeMessage({ ...base, ...verified })!;
    expect(m.kind).toBe('confirmed');
    expect(m.sms).toBe('Tidy: Ana, we confirmed the size of your home. Your price is $139/mo. Nothing is charged until you confirm your plan. Reply STOP to opt out.');
  });
  it('sends the approval link when the measured size costs more', () => {
    const r = { ...base, ...verified, cleaning_size_confirmation: 'pending', cleaning_confirm_token: TOKEN };
    expect(sizeState(r)).toBe('approve');
    expect(approveLink(r)).toBe(`https://jointidy.co/cleaning-size/${TOKEN}`);
    expect(sizeMessage(r)!.sms).toContain(`/cleaning-size/${TOKEN}`);
    expect(sizeMessage({ ...r, cleaning_confirm_token: null })).toBeNull();
  });
  it('writes Spanish in tú, never usted, and stays GSM for texts', () => {
    const m = sizeMessage({ ...base, ...verified, lang: 'es', services: ['cleaning', 'lawn'], lawn_verified_at: 'x', lawn_verified_size: '1', lawn_size_confirmation: 'not_needed' })!;
    expect(m.text).toContain('tu hogar y tu grama');
    expect(`${m.text} ${m.sms}`).not.toMatch(/\busted\b|\bsu\b|\bconfirme\b/i);
    expect(isGsm(m.sms)).toBe(true);
  });
  it('texts only with consent and a phone; otherwise email', () => {
    const noon = new Date('2026-12-09T17:00:00Z'); // Wednesday 12 PM ET
    expect(sizeChannel(base, true, noon).channel).toBe('sms');
    expect(sizeChannel({ ...base, sms_consent: false }, true, noon).channel).toBe('email');
    expect(sizeChannel(base, false, noon).channel).toBe('email');
  });
  it('respects quiet hours, and adds email when the text would land after 24 hours', () => {
    const night = sizeChannel(base, true, new Date('2026-12-10T03:00:00Z')); // Wednesday 10 PM ET
    expect(night.channel).toBe('sms');
    expect(night.releaseAt!.toISOString()).toBe('2026-12-10T13:00:00.000Z'); // Thursday 8 AM ET
    const sat = { ...base, created_at: '2026-12-12T23:30:00Z' }; // Saturday 6:30 PM ET
    const weekend = sizeChannel(sat, true, new Date('2026-12-13T01:00:00Z'));
    expect(weekend.channel).toBe('sms_and_email');
    expect(weekend.releaseAt!.toISOString()).toBe('2026-12-14T13:00:00.000Z'); // Monday 8 AM ET
  });
  it('alerts the owner at 20 hours while still unverified, never for older reservations', () => {
    const at = (h: number) => new Date(new Date(base.created_at).getTime() + h * 3600 * 1000);
    expect(sizeAlertDue(base, at(19.9))).toBe(false);
    expect(sizeAlertDue(base, at(20))).toBe(true);
    expect(sizeAlertDue({ ...base, ...verified }, at(21))).toBe(false);
    expect(sizeAlertDue({ ...base, status: 'canceled' }, at(21))).toBe(false);
    expect(sizeAlertDue({ ...base, created_at: '2026-12-07T00:00:00Z' }, new Date('2026-12-09T00:00:00Z'))).toBe(false);
    expect(base.created_at > SIZE_CONFIRM_START).toBe(true);
  });
});
