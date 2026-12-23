// Admin only: text and/or email a customer their prefilled /founding quote link and log it (quote_links).
// The owner pressing "Send quote link" is the approval for that one send. dry_run logs without sending.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { tidyEmailShell } from '../_shared/email-brand.ts';
import { queueSms, isWindowOpen, nextOpenWindow } from '../_shared/sms-window.ts';
import { toE164 } from '../_shared/member-followups.ts';
import { priceLine, totalLine } from '../_shared/price-display.ts';
import { toGsm } from '../_shared/gsm.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const Line = z.object({ service: z.enum(['cleaning', 'lawn', 'detailing']), cadence: z.enum(['monthly', 'biweekly', 'weekly']).nullable(), monthly: z.number().min(0).max(5000), label: z.string().max(80).optional() });
const Body = z.object({
  first_name: z.string().trim().max(60).default(''), phone: z.string().trim().max(30).optional(), email: z.string().trim().email().max(200).optional(),
  zip: z.string().regex(/^\d{5}$/), lang: z.enum(['en', 'es']).default('en'),
  lines: z.array(Line).min(1).max(3), url: z.string().url().max(600).refine(u => u.startsWith('https://jointidy.co/founding?'), 'quote link must point to /founding'),
  channels: z.array(z.enum(['sms', 'email'])).min(1), text_ok: z.boolean().default(false),
  partial_lead_id: z.string().uuid().optional(), reservation_id: z.string().uuid().optional(), map_message_id: z.string().uuid().optional(),
  estimate: z.record(z.unknown()).optional(), dry_run: z.boolean().default(false),
});
const esc = (s: string) => s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
const NAME: Record<string, [string, string]> = { cleaning: ['House Cleaning', 'Limpieza del hogar'], lawn: ['Lawn Care', 'Cuidado de la grama'], detailing: ['Car Care', 'Cuidado del carro'] };

export function quoteSms(first: string, total: number, url: string, es: boolean) {
  const hi = first ? `${first}, ` : '';
  return toGsm(es
    ? `${hi}tu precio de Tidy es ${totalLine(total, true)}. Míralo y contrata sin tarjeta: ${url}\n— Tidy Customer Care\nResponde STOP para salir.`
    : `${hi}your Tidy price is ${totalLine(total)}. See it and book, no card: ${url}\n— Tidy Customer Care\nReply STOP to opt out.`, es ? 'es' : 'en');
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req); if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: parsed.error.flatten().fieldErrors }, 400);
  const b = parsed.data; const es = b.lang === 'es';
  const total = b.lines.reduce((n, l) => n + l.monthly, 0);
  const phone = b.phone ? toE164(b.phone) : null;
  const isTest = b.dry_run || /^test/i.test(b.first_name);
  let sms: string | null = null, email: string | null = null;
  if (b.channels.includes('sms')) {
    if (!phone) sms = 'no_phone';
    else if (!b.text_ok) sms = 'no_consent';
    else if (b.dry_run) sms = 'dry_run';
    else {
      const now = new Date();
      const r = await queueSms(admin, { to_phone_e164: phone, body: quoteSms(b.first_name, total, b.url, es), idempotency_key: `quote_link:${phone}:${now.toISOString().slice(0, 13)}`, template_name: 'quote_link', triggered_by: 'admin-quote' }, 'quote_link', isWindowOpen(now) ? now : nextOpenWindow(now));
      sms = r.queued ? (isWindowOpen(now) ? 'queued' : 'queued_for_window') : `error:${r.error ?? 'queue failed'}`;
    }
  }
  if (b.channels.includes('email')) {
    if (!b.email) email = 'no_email';
    else if (b.dry_run) email = 'dry_run';
    else {
      const rows = b.lines.map(l => `<p style="margin:0 0 8px"><b>${esc(NAME[l.service][es ? 1 : 0])}</b>${l.label ? ` · ${esc(l.label)}` : ''}<br>${esc(priceLine(l.monthly, l.service === 'detailing' ? null : l.cadence, es))}</p>`).join('');
      const html = tidyEmailShell({ member: true,
        heading: es ? 'Tu precio de Tidy' : 'Your Tidy price', eyebrow: es ? 'Cotización' : 'Quote',
        bodyHtml: `<p>${es ? `Hola${b.first_name ? ` ${esc(b.first_name)}` : ''}, este es el plan del que hablamos.` : `Hi${b.first_name ? ` ${esc(b.first_name)}` : ''}, here is the plan we talked about.`}</p>${rows}<p><b>${es ? 'Total' : 'Total'}: ${esc(totalLine(total, es))}</b></p><p>${es ? 'Contratar no requiere tarjeta. Tidy Customer Care confirma el día de tu primera visita y no se cobra nada hasta después de ella.' : "Booking needs no card. Tidy Customer Care confirms your first visit day, and nothing is charged until after it."}</p>`,
        ctaUrl: b.url, ctaLabel: es ? 'Ver mi precio y reservar' : 'See my price and reserve',
      });
      const sent = await sendBrevoEmail({ to: { email: b.email, name: b.first_name || undefined }, marketing: false, subject: es ? 'Tu precio de Tidy' : 'Your Tidy price', htmlContent: html, label: 'quote-link', tags: ['quote'] });
      email = sent.sent ? 'sent' : `error:${sent.reason ?? 'send failed'}`;
    }
  }
  const { data: row, error } = await admin.from('quote_links').insert({
    created_by: auth.userId, first_name: b.first_name || null, phone, email: b.email ?? null, zip: b.zip, lang: b.lang, lines: b.lines, total_cents: Math.round(total * 100),
    url: b.url, channels: b.channels, sms_status: sms, email_status: email, partial_lead_id: b.partial_lead_id ?? null, reservation_id: b.reservation_id ?? null, map_message_id: b.map_message_id ?? null,
    estimate: b.estimate ?? null, is_test: isTest,
  }).select('id').single();
  if (error) return jsonResponse({ error: error.message }, 500);
  return jsonResponse({ ok: true, id: row.id, sms, email });
});
