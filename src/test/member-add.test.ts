import { describe, expect, it } from 'vitest';
import { addServiceLink, MEMBER_ADD_SRC } from '@/lib/memberAdd';
import { parseFoundingLink, linkIsPriced } from '@/lib/foundingLink';
import { maskEmail, isActivationToken, newActivationToken, hashToken, activationEmail } from '../../supabase/functions/_shared/account-activation';

const ZIPS = ['33156', '33183', '33186'];
const plan = { zip: '33183', services: ['cleaning'], lines: [{ service: 'cleaning', size: 2, cadence: 'biweekly' }], cleaning_selected_size: '2', cleaning_bathrooms: 2 };
const parse = (href: string) => parseFoundingLink(new URLSearchParams(href.split('?')[1]), ZIPS)!;

describe('adding a service from the Customer Center', () => {
  it('keeps the booked service with its size and frequency and adds the new one', () => {
    const l = parse(addServiceLink(plan, 'lawn'));
    expect(l.services).toEqual(['cleaning', 'lawn']);
    expect(l.cleaningRange).toBe(2);
    expect(l.baths).toBe('2');
    expect(l.cadence.cleaning).toBe('biweekly');
    expect(l.lawn).toBeUndefined(); // the new service is sized by the customer
    expect(linkIsPriced(l)).toBe(false);
  });
  it('tags the visit and never puts personal data in the URL', () => {
    const href = addServiceLink({ ...plan, services: ['lawn'], lines: [{ service: 'lawn', size: 3, cadence: 'weekly' }] }, 'detailing');
    expect(href).toContain(`src=${MEMBER_ADD_SRC}`);
    expect(href).not.toMatch(/addr=|email|phone|name=/);
    expect(parse(href).lawn).toBe(3);
  });
  it('without a new service it reopens the booking as it is (change size or frequency)', () => {
    const l = parse(addServiceLink(plan, null));
    expect(l.services).toEqual(['cleaning']);
    expect(linkIsPriced(l)).toBe(true);
  });
  it('keeps a custom-quote home on the custom-quote path', () => {
    expect(parse(addServiceLink({ ...plan, cleaning_selected_size: 'custom', cleaning_bathrooms: null }, 'lawn')).cleaningRange).toBe('quote');
  });
});

describe('account activation helpers', () => {
  it('tokens are 64 hex and hash deterministically', async () => {
    const t = newActivationToken();
    expect(isActivationToken(t)).toBe(true);
    expect(isActivationToken('abc')).toBe(false);
    expect(await hashToken(t)).toBe(await hashToken(t));
    expect(await hashToken(t)).not.toBe(t);
  });
  it('masks the email', () => {
    expect(maskEmail('maria@example.com')).toBe('m****@example.com');
    expect(maskEmail('a@b.co')).toBe('a**@b.co');
  });
  it('builds the activation email in English and Spanish with the private link', () => {
    const en = activationEmail({ first: 'Ana', services: ['cleaning'], url: 'https://jointidy.co/activate?t=x', lang: 'en' });
    const es = activationEmail({ first: 'Ana', services: ['lawn'], url: 'https://jointidy.co/activate?t=x&lang=es', lang: 'es' });
    expect(en.subject).toBe('Activate your Tidy account');
    expect(en.html).toContain('https://jointidy.co/activate?t=x');
    expect(en.html).toContain('Activate my account');
    expect(es.subject).toBe('Activa tu cuenta Tidy');
    expect(es.html).toContain('Cuidado de la Grama');
    expect(es.html).toContain('Activar mi cuenta');
    expect(en.html).not.toMatch(/background.check|insured|licensed/i);
  });
});
