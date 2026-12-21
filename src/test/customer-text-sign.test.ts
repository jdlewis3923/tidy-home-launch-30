import { describe, expect, it } from 'vitest';
import { TEXT_SIGN, isCustomerText, signCustomerText } from '../../supabase/functions/_shared/customer-text-sign';
import { mapLeadText } from '../../supabase/functions/_shared/map-leads';

describe('customer texts are signed "Tidy Home Concierge Customer Service"', () => {
  it('signs once, before the STOP line, replacing the short opener or sign-off', () => {
    expect(signCustomerText('Tidy: Your Pinecrest founding price is saved: jointidy.co/f Reply STOP to opt out'))
      .toBe('Your Pinecrest founding price is saved: jointidy.co/f - Tidy Home Concierge Customer Service. Reply STOP to opt out');
    expect(signCustomerText('Ana is on the way! ETA 9:10. — Tidy')).toBe('Ana is on the way! ETA 9:10. - Tidy Home Concierge Customer Service');
    expect(signCustomerText('Welcome to Tidy, Ana! Questions? Just reply here. — Team Tidy')).toBe('Welcome to Tidy, Ana! Questions? Just reply here. - Tidy Home Concierge Customer Service');
    const once = signCustomerText('Your Tidy quote is ready: jointidy.co/q');
    expect(signCustomerText(once)).toBe(once);
  });

  it('signs Spanish texts in Spanish', () => {
    expect(signCustomerText('Tidy: Tu precio fundador en Kendall está guardado: jointidy.co/f Responde STOP para salir'))
      .toBe(`Tu precio fundador en Kendall está guardado: jointidy.co/f - ${TEXT_SIGN.es}. Responde STOP para salir`);
  });

  it('leaves caller texts, which already carry the signature, unchanged', () => {
    const text = mapLeadText('yes_ack', { caller: 'Ana Ruiz', language: 'en', services: [], plan: {} } as never, '');
    expect(text).toContain(TEXT_SIGN.en);
    expect(signCustomerText(text)).toBe(text);
  });

  it('signs only customer texts, never Pro, candidate, owner or keyword-reply texts', () => {
    for (const by of ['reservation-submit', 'lifecycle-tick', 'founding_recovery', 'referral-nudge', 'size-confirm']) expect(isCustomerText(by, 'x')).toBe(true);
    expect(isCustomerText('pro-visit-action', 'pro_on_my_way')).toBe(true);
    expect(isCustomerText('submit-visit-rating', 'pro_praise')).toBe(false);
    expect(isCustomerText('twilio-inbound-sms', 'consent-stop')).toBe(false);
    for (const by of ['candidate-text', 'hiring-invite', 'pipeline-notify', 'signing-day', 'admin-alert-dispatch', 'kpi-alert-dispatcher', undefined]) expect(isCustomerText(by, 'x')).toBe(false);
  });
});
