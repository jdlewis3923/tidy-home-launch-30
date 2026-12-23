// Tidy — unfinished-scan recovery (+1h, +24h; rows queued before Dec 9 2026 are '2h'/'48h'). Rows are queued by the
// founding_recovery_schedule SQL function (consent-checked, once per lead) and
// canceled by the reservation trigger. This processor sends due EMAIL rows and
// mirrors SMS rows' outbox outcome (quiet hours live in sms_outbox release_after),
// logging every real send to the funnel as founding_events 'recovery_sent'.
import { sendBrevoEmail } from './brevo-send.ts';
import { tidyEmailShell } from './email-brand.ts';
import { isWindowOpen } from './sms-window.ts';

const HOODS: Record<string, string> = { '33156': 'Pinecrest', '33183': 'Kendall', '33186': 'Kendall West' };
export const recoveryHood = (zip: string | null | undefined) => HOODS[String(zip ?? '')] ?? null;

export type RecoveryKind = '1h' | '24h' | '2h' | '48h';
export function recoveryLink(kind: RecoveryKind, zip: string, lang: 'en' | 'es', services: string[] = []) {
  return `jointidy.co/founding?src=recover-${kind}&zip=${zip}${services.length ? `&svc=${services.map((x) => ({ cleaning: 'c', lawn: 'l', detailing: 'd' } as Record<string, string>)[x] ?? x).join(',')}` : ''}${lang === 'es' ? '&lang=es' : ''}`;
}

/** Same words as the SMS (founding_recovery_sms_body), mirrored for email and tests. */
export function recoveryCopy(kind: RecoveryKind, lang: 'en' | 'es', zip: string, services: string[] = []) {
  const hood = recoveryHood(zip) ?? zip; const link = recoveryLink(kind, zip, lang, services);
  if (kind === '2h' || kind === '1h') return lang === 'es'
    ? { subject: `Tu precio fundador en ${hood} está guardado`, line: `Tu precio fundador en ${hood} está guardado: ${link}`, link }
    : { subject: `Your ${hood} founding price is saved`, line: `Your ${hood} founding price is saved: ${link}`, link };
  return lang === 'es'
    ? { subject: `Tarifas fundadoras en ${hood}: terminan el 10 de enero`, line: `Las tarifas fundadoras en ${hood} terminan el 10 de enero: $50 de descuento en tu primer mes. Tu precio: ${link}`, link }
    : { subject: `${hood} founding rates end January 10`, line: `Founding rates in ${hood} end January 10: $50 off your first month. Your price: ${link}`, link };
}

// deno-lint-ignore no-explicit-any
export async function runFoundingRecovery(db: any, now = new Date()) {
  const out = { emails_sent: 0, sms_marked: 0, canceled: 0, errors: [] as string[] };
  const { data: rows } = await db.from('founding_recovery_sends')
    .select('id, lead_id, kind, channel, due_at, status, sms_key, detail, lead:founding_partial_leads(id, session_id, first_name, email, email_consent, sms_consent, zip, services, src, lang, is_test, converted_reservation_id)')
    .eq('status', 'queued').lte('due_at', now.toISOString()).order('due_at').limit(40);
  for (const r of rows ?? []) {
    const l = r.lead; const lang = l?.lang === 'es' ? 'es' : 'en';
    const done = async (status: string, extra: Record<string, unknown> = {}) => {
      await db.from('founding_recovery_sends').update({ status, sent_at: status === 'sent' ? now.toISOString() : null, updated_at: now.toISOString(), detail: { ...(r.detail ?? {}), ...extra } }).eq('id', r.id).eq('status', 'queued');
      if (status === 'sent' && l && !l.is_test) await db.from('founding_events').insert({ session_id: l.session_id, event: 'recovery_sent', src: l.src, zip: l.zip, lang, detail: { kind: r.kind, channel: r.channel } }).then(() => {}, () => {});
      if (status === 'canceled' && l && !l.is_test) await db.from('founding_events').insert({ session_id: l.session_id, event: 'recovery_canceled', src: l.src, zip: l.zip, lang, detail: { kind: r.kind, channel: r.channel, ...extra } }).then(() => {}, () => {});
    };
    try {
      if (!l || l.is_test || l.converted_reservation_id) { await done('canceled', { reason: !l ? 'lead_missing' : l.is_test ? 'test' : 'reserved' }); out.canceled++; continue; }
      if (r.channel === 'sms') {
        const { data: sms } = await db.from('sms_outbox').select('status, sent_at').eq('idempotency_key', r.sms_key).maybeSingle();
        if (!sms || sms.status === 'queued') continue;
        await done(sms.status === 'sent' ? 'sent' : sms.status === 'canceled' ? 'canceled' : 'failed', { sms_status: sms.status });
        out.sms_marked++; continue;
      }
      if (!l.email_consent || !l.email) { await done('canceled', { reason: 'no_email_consent' }); out.canceled++; continue; }
      if (!isWindowOpen(now)) continue; // same 8 AM–9 PM ET courtesy window as texts
      const c = recoveryCopy(r.kind, lang, l.zip, l.services ?? []);
      const href = `https://${c.link}`;
      const res = await sendBrevoEmail({
        to: { email: l.email, name: l.first_name ?? undefined }, marketing: true, subject: c.subject, label: 'founding-recovery', tags: ['founding-recovery'],
        idempotencyKey: `founding-recovery:${r.kind}:${l.id}`,
        htmlContent: tidyEmailShell({ member: true,
          heading: c.subject, eyebrow: lang === 'es' ? 'Tu precio fundador' : 'Founding homes',
          bodyHtml: `<p>${lang === 'es' ? 'Hola' : 'Hi'} ${(l.first_name ?? '').replace(/[<>&"]/g, '')},</p><p>${c.line.replace(c.link, `<a href="${href}">${c.link.replace(/\?.*/, '')}</a>`)}</p><p>${lang === 'es' ? 'Sin tarjeta. Sin cargo hoy.' : 'No card. No charge today.'}</p>`,
          ctaUrl: href, ctaLabel: lang === 'es' ? 'Ver mi precio' : 'See my price',
        }),
      });
      if (res.sent || res.alreadySent) { await done('sent'); out.emails_sent++; }
      else if (res.reason === 'blacklisted') { await done('canceled', { reason: 'unsubscribed' }); out.canceled++; }
      else out.errors.push(`${r.id}:${res.reason}`);
    } catch (e) { out.errors.push(`${r.id}:${(e as Error).message}`); }
  }
  return out;
}
