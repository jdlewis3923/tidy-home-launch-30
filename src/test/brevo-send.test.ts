import { describe, it, expect, vi } from 'vitest';
// Deno-style specifier resolves fine under vitest since the helper is plain TS.
import { sendBrevoEmail, normalizeRecipients } from '../../supabase/functions/_shared/brevo-send';
import { brandHostedTemplate, tidyEmailShell } from '../../supabase/functions/_shared/email-brand';
import { ownerEmail } from '../../supabase/functions/_shared/owner-email';

const SEND_URL = 'https://connector-gateway.lovable.dev/brevo/smtp/email';
const CONTACT_PREFIX = 'https://connector-gateway.lovable.dev/brevo/contacts/';
const TEMPLATE_PREFIX = 'https://connector-gateway.lovable.dev/brevo/smtp/templates/';
// Header lockup image (real logo + ® + HOME CONCIERGE), Dec 11 2026.
const OFFICIAL_LOGO = 'https://vcdhpsfuilrrrqfhfsjt.supabase.co/storage/v1/object/public/social-images/brand%2Femail%2Flockup-20261211.png';
const COMPLIANT_TEMPLATE = tidyEmailShell({ heading: 'Test', bodyHtml: '<p>Ready</p>' });

function mockFetch(handler: (url: string, init?: RequestInit) => { status: number; body?: unknown } | Error) {
  const calls: string[] = [];
  const impl = vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    calls.push(u);
    if (u.startsWith(TEMPLATE_PREFIX)) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ subject: 'Test', htmlContent: COMPLIANT_TEMPLATE }),
        text: async () => JSON.stringify({ subject: 'Test', htmlContent: COMPLIANT_TEMPLATE }),
        headers: new Headers(),
      } as unknown as Response;
    }
    const out = handler(u, init);
    if (out instanceof Error) throw out;
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      json: async () => out.body ?? {},
      text: async () => JSON.stringify(out.body ?? {}),
      headers: new Headers(),
    } as unknown as Response;
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

const base = {
  to: 'person@member-mail.com',
  templateId: 42,
  params: { first_name: 'Jane' },
  apiKey: 'test-key',
  lovableApiKey: 'test-lovable-key',
};

describe('recipient names', () => {
  it('omits blank names so Brevo accepts nameless applicants', () => {
    expect(normalizeRecipients([{ email: 'a@example.com', name: '' }])).toEqual([{ email: 'a@example.com' }]);
    expect(normalizeRecipients([{ email: 'a@example.com', name: '   ' }])).toEqual([{ email: 'a@example.com' }]);
    expect(normalizeRecipients('a@example.com')).toEqual([{ email: 'a@example.com' }]);
  });
  it('keeps and trims real names', () => {
    expect(normalizeRecipients([{ email: 'a@example.com', name: '  Jane  ' }])).toEqual([{ email: 'a@example.com', name: 'Jane' }]);
  });
});

describe('sendBrevoEmail opt-out enforcement', () => {
  for (const label of ['payment-confirmation', 'customer-welcome', 'payment-receipt']) {
    it(`sends Justin's customer ${label} immediately with no digest hold`, async () => {
      const { impl, calls } = mockFetch(() => ({ status: 201, body: { messageId: label } }));
      const res = await sendBrevoEmail({ ...base, to: 'jdlewis3923@gmail.com', marketing: false,
        messagePurpose: 'customer_transactional', label, fetchImpl: impl });
      expect(res).toMatchObject({ sent: true, messageId: label });
      expect(res.heldForDigest).not.toBe(true);
      expect(calls).toContain(SEND_URL);
    });
  }

  it('does not digest-hold a customer transaction even at the administrative inbox', async () => {
    const { impl, calls } = mockFetch(() => ({ status: 201, body: { messageId: 'member-not-admin' } }));
    const res = await sendBrevoEmail({ ...base, to: 'hello@jointidy.co', marketing: false,
      messagePurpose: 'customer_transactional', fetchImpl: impl });
    expect(res).toMatchObject({ sent: true, messageId: 'member-not-admin' });
    expect(res.heldForDigest).not.toBe(true);
    expect(calls).toContain(SEND_URL);
  });

  it('retains the admin-only email digest hold', async () => {
    const { impl, calls } = mockFetch(() => ({ status: 201, body: {} }));
    const res = await sendBrevoEmail({ ...base, to: 'hello@jointidy.co', marketing: false,
      messagePurpose: 'admin_alert', fetchImpl: impl });
    expect(res.heldForDigest).toBe(true);
    expect(calls).not.toContain(SEND_URL);
  });

  it('does not send to a blacklisted contact', async () => {
    const { impl, calls } = mockFetch((url) =>
      url.startsWith(CONTACT_PREFIX)
        ? { status: 200, body: { email: 'person@member-mail.com', emailBlacklisted: true } }
        : { status: 201, body: { messageId: 'should-not-happen' } },
    );
    const res = await sendBrevoEmail({ ...base, marketing: true, fetchImpl: impl });
    expect(res).toMatchObject({ sent: false, reason: 'blacklisted' });
    expect(calls.some((c) => c === SEND_URL)).toBe(false);
  });

  it('sends to a non-blacklisted contact', async () => {
    const { impl, calls } = mockFetch((url) =>
      url.startsWith(CONTACT_PREFIX)
        ? { status: 200, body: { emailBlacklisted: false } }
        : { status: 201, body: { messageId: 'mid-1' } },
    );
    const res = await sendBrevoEmail({ ...base, marketing: true, fetchImpl: impl });
    expect(res.sent).toBe(true);
    expect(res.messageId).toBe('mid-1');
    expect(calls).toContain(SEND_URL);
  });

  it('sends when the contact lookup returns 404', async () => {
    const { impl, calls } = mockFetch((url) =>
      url.startsWith(CONTACT_PREFIX)
        ? { status: 404, body: { code: 'document_not_found' } }
        : { status: 201, body: { messageId: 'mid-2' } },
    );
    const res = await sendBrevoEmail({ ...base, marketing: true, fetchImpl: impl });
    expect(res.sent).toBe(true);
    expect(calls).toContain(SEND_URL);
  });

  it('sends when the contact lookup errors (fails open)', async () => {
    const { impl, calls } = mockFetch((url) =>
      url.startsWith(CONTACT_PREFIX)
        ? new Error('brevo down')
        : { status: 201, body: { messageId: 'mid-3' } },
    );
    const res = await sendBrevoEmail({ ...base, marketing: true, fetchImpl: impl });
    expect(res.sent).toBe(true);
    expect(calls).toContain(SEND_URL);

    const { impl: impl500, calls: calls500 } = mockFetch((url) =>
      url.startsWith(CONTACT_PREFIX)
        ? { status: 500, body: { message: 'oops' } }
        : { status: 201, body: { messageId: 'mid-4' } },
    );
    const res500 = await sendBrevoEmail({ ...base, marketing: true, fetchImpl: impl500 });
    expect(res500.sent).toBe(true);
    expect(calls500).toContain(SEND_URL);
  });

  it('never performs the lookup when marketing is false', async () => {
    const { impl, calls } = mockFetch(() => ({ status: 201, body: { messageId: 'mid-5' } }));
    const res = await sendBrevoEmail({ ...base, marketing: false, fetchImpl: impl });
    expect(res.sent).toBe(true);
    expect(calls).toEqual([TEMPLATE_PREFIX + '42', SEND_URL]);
    expect(calls.some((c) => c.startsWith(CONTACT_PREFIX))).toBe(false);
  });
});

describe('sendBrevoEmail Tidy branding enforcement', () => {
  it('preserves authorized owner report without customer normalization', async () => {
    let payload: Record<string, unknown> = {};
    const { impl } = mockFetch((_url, init) => {
      payload = JSON.parse(String(init?.body ?? '{}'));
      return { status: 201, body: { messageId: 'owner-report' } };
    });
    const report = ownerEmail({ date: '2026-10-20', edition: 'Tonight', sections: [], attention: [], unresolved: [] });
    const result = await sendBrevoEmail({ to: 'hello@jointidy.co', adminChannel: 'digest', htmlContent: report, marketing: false, apiKey: 'test-key', lovableApiKey: 'test-lovable-key', fetchImpl: impl });
    expect(result.sent).toBe(true);
    expect(payload.htmlContent).toBe(report);
  });
  it('uses the same approved V2 appearance for every recipient', async () => {
    let payload: Record<string, unknown> = {};
    const { impl } = mockFetch((_url, init) => {
      payload = JSON.parse(String(init?.body ?? '{}'));
      return { status: 201, body: { messageId: 'customer' } };
    });
    const report = ownerEmail({ date: '2026-10-20', edition: 'Tonight', sections: [] });
    await sendBrevoEmail({ to: 'person@member-mail.com', adminChannel: 'digest', htmlContent: report, marketing: false, apiKey: 'test-key', lovableApiKey: 'test-lovable-key', fetchImpl: impl });
    expect(payload.htmlContent).toBe(report);
  });
  it('wraps every code-generated HTML email in the shared Tidy design', async () => {
    let payload: Record<string, unknown> = {};
    const { impl } = mockFetch((_url, init) => {
      payload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return { status: 201, body: { messageId: 'branded-1' } };
    });
    await sendBrevoEmail({
      to: 'person@member-mail.com',
      subject: 'A Tidy update',
      htmlContent: '<p>Plain content</p>',
      marketing: false,
      apiKey: 'test-key',
      lovableApiKey: 'test-lovable-key',
      fetchImpl: impl,
    });
    const html = String(payload.htmlContent ?? '');
    expect(html).toContain('data-tidy-designed="reservation-v2"');
    expect(html).toContain(OFFICIAL_LOGO);
    expect(html).toContain('2121 Biscayne Blvd #1562');
    expect(html).toContain('<p>Plain content</p>');
    // Light mode only: no dark panels anywhere.
    expect(html).not.toMatch(/background(?:-color)?\s*:\s*#0f172a/i);
    expect(html).not.toMatch(/bgcolor\s*=\s*"#0f172a"/i);
    expect(html).toContain('Hero: full-width photo + bold line');
  });

  it('lightens dark panels inside the caller HTML and keeps a hero focal point', async () => {
    let payload: Record<string, unknown> = {};
    const { impl } = mockFetch((_url, init) => {
      payload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return { status: 201, body: { messageId: 'branded-3' } };
    });
    await sendBrevoEmail({
      to: 'person@member-mail.com',
      subject: 'Your visit is confirmed',
      htmlContent: '<div style="background:#0f172a"><p style="color:#ffffff">Dark block</p></div>',
      marketing: false,
      apiKey: 'test-key',
      lovableApiKey: 'test-lovable-key',
      fetchImpl: impl,
    });
    const html = String(payload.htmlContent ?? '');
    expect(html).not.toMatch(/background\s*:\s*#0f172a/i);
    expect(html).toContain('Dark block</p>');
    expect(html).toContain('Hero: full-width photo + bold line');
    expect(html).toContain('email%2Freal%2Fcleaning.jpg');
  });

  it('does not nest an already branded email', async () => {
    let payload: Record<string, unknown> = {};
    const { impl } = mockFetch((_url, init) => {
      payload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return { status: 201, body: { messageId: 'branded-2' } };
    });
    const branded = '<!doctype html><html data-tidy-email="branded"><body>Ready</body></html>';
    await sendBrevoEmail({
      to: 'person@member-mail.com', htmlContent: branded, marketing: false,
      apiKey: 'test-key', lovableApiKey: 'test-lovable-key', fetchImpl: impl,
    });
    expect(payload.htmlContent).not.toBe(branded);
    expect(String(payload.htmlContent)).toContain(OFFICIAL_LOGO);
    expect(String(payload.htmlContent)).toContain('data-tidy-designed="reservation-v2"');
  });
});

describe('hosted Tidy template branding', () => {
  it('upgrades the logo and inserts the white service strip without losing merge fields', () => {
    const source = '<!doctype html><html><body><table><!-- Brand bar --><tr><td style="background:#0f172a"><img src="https://raw.githubusercontent.com/jdlewis3923/tidy-home-launch-30/main/tidy-logo-circle.png"></td></tr><!-- Hero banner --><tr><td>Hello {{ params.first_name }}</td></tr></table></body></html>';
    const result = brandHostedTemplate(source, 'Welcome');
    expect(result.changed).toBe(true);
    expect(result.html).toContain(OFFICIAL_LOGO);
    expect(result.html).toContain('data-tidy-designed="reservation-v2"');
    expect(result.html).toContain('{{ params.first_name }}');
  });

  it('wraps a plain hosted template in the complete Tidy shell', () => {
    const result = brandHostedTemplate('<html><body><p>Hello {{ contact.FIRSTNAME }}</p></body></html>', 'Hello');
    expect(result.mode).toBe('updated');
    expect(result.html).toContain('data-tidy-designed="reservation-v2"');
    expect(result.html).toContain('{{ contact.FIRSTNAME }}');
  });
});
