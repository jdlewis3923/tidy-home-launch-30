import '../_shared/http.ts';
// Member expansion: tracked links, a send-nothing dry run, and tagging of email replies.
//   GET ?go=<id>                    → records the click, then opens My services
//   POST {mode:'dry_run'}           (service or admin) → what would go out; never writes, never sends
//   POST {mode:'matrix'}            (service or admin) → which Brevo template every service mix, step and language gets
//   POST {mode:'test_template', key} (service or admin) → one design with sample details, to hello@jointidy.co only
//   POST {mode:'reply', ...}        (x-intake-secret, same secret as the Google message intake) → tags and routes a member's email reply
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { renderLifecycleEmail } from '../_shared/lifecycle-email.ts';
import { clearedServicesByZip, loadBrevoMap, loadMember, planMember } from '../_shared/member-expansion-run.ts';
import { vendorFetch } from '../_shared/http.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { type ExpansionFlags, GIFT_EVENT, eventFor, landingUrl, mailParams, type Step, templateMatrix } from '../_shared/member-expansion.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

const Body = z.discriminatedUnion('mode', [
  // `scenario` replays the test members as if paid, visited and covered, `day` days after their first visit.
  z.object({ mode: z.literal('dry_run'), tests_only: z.boolean().default(true), scenario: z.object({ day: z.number().int().min(0).max(120), lang: z.enum(['en', 'es']).optional(), gifts: z.number().int().min(0).max(2).default(0), services: z.array(z.enum(['cleaning', 'lawn', 'detailing'])).optional(), lawn_sqft: z.number().positive().optional() }).optional() }),
  z.object({ mode: z.literal('matrix') }),
  z.object({ mode: z.literal('test_template'), key: z.string().regex(/^(en|es)-0[1-5]-[a-z0-9-]{4,60}$/), price: z.boolean().default(true) }),
  z.object({ mode: z.literal('reply'), from_address: z.string().min(3).max(320), subject: z.string().max(500).default(''), body_text: z.string().min(1).max(20_000) }),
]);

async function click(id: string) {
  const { data } = UUID.test(id) ? await db.from('member_expansion_log').select('id, step, offered_service, clicks, clicked_at').eq('id', id).maybeSingle() : { data: null };
  if (data) await db.from('member_expansion_log').update({ clicks: data.clicks + 1, clicked_at: data.clicked_at ?? new Date().toISOString() }).eq('id', id);
  return new Response(null, { status: 302, headers: { ...corsHeaders, Location: data ? landingUrl(data.step, data.offered_service) : 'https://jointidy.co/account', 'Cache-Control': 'no-store' } });
}

async function dryRun(b: Extract<z.infer<typeof Body>, { mode: 'dry_run' }>) {
  const now = new Date(), flags: ExpansionFlags = { promo_enabled: true, first_visit_v2_enabled: true, monthly_gift_enabled: true }, s = b.scenario;
  const { data: subs, error } = await db.from('subscriptions').select('user_id').eq('status', 'active').eq('is_test', b.tests_only);
  if (error) throw new Error(error.message);
  const ready = await clearedServicesByZip(db, now), out = [];
  for (const user of [...new Set((subs ?? []).map((x) => String(x.user_id)))]) {
    const m = await loadMember(db, user, ready, now);
    if (s && b.tests_only) {
      const at = (d: number) => new Date(now.getTime() - (s.day - d) * 86_400_000).toISOString();
      if (s.services) { m.facts.services = s.services; m.currentMonthly = null; }
      if (s.lang) m.lang = s.lang;
      if (s.lawn_sqft) m.sizes = { ...m.sizes, lawnSqft: s.lawn_sqft };
      m.gifts = Array.from({ length: s.gifts }, (_, i) => ({ slot: i + 1, status: 'available' }));
      Object.assign(m.facts, { paid: true, addedSinceFirstVisit: false, completedVisits: [at(0), ...(s.day >= 14 ? [at(14)] : [])], readyServices: ['cleaning', 'lawn', 'detailing'] });
    }
    for (const p of planMember(user, m, now, flags, b.tests_only)) {
      let email: { subject: string; text: string } | undefined;
      if (p.action === 'send') {
        const ev = p.what.startsWith('gift') ? GIFT_EVENT : eventFor(p.what as Step, p.channel as 'email' | 'sms');
        const { data: rule } = await db.from('lifecycle_event_rules').select('templates').eq('event', ev).single();
        const { data: t } = await db.from('lifecycle_templates').select('*').eq('key', rule?.templates?.[0] ?? '').maybeSingle();
        const es = p.lang === 'es';
        if (t) { const r = renderLifecycleEmail({ rawBody: es ? t.body_es : t.body_en, rawSubject: (es ? t.subject_es : t.subject_en) ?? '', tokens: p.tokens ?? {}, templateKey: t.key, lang: p.lang }); email = { subject: r.subject, text: r.html.replace(/<(style|head)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500) }; }
      }
      const { tokens: _t, ...rest } = p;
      out.push({ ...rest, email });
    }
  }
  return { ok: true, sent: 0, scenario: s ?? null, members: out };
}

async function matrix() {
  const map = await loadBrevoMap(db), rows = templateMatrix(map), ids = new Set(rows.map((r) => r.id).filter(Boolean)), used = new Set(rows.map((r) => r.key));
  return { ok: true, sent: 0, total: rows.length, distinct: ids.size, missing: rows.filter((r) => !r.id), unused: Object.keys(map.templates).filter((k) => !used.has(k)), rows };
}

/** Sample details only, and the address is fixed here: this can never reach a customer. */
async function testTemplate(key: string, price: boolean) {
  const map = await loadBrevoMap(db), row = templateMatrix(map).find((r) => r.key === key);
  if (!row?.id) return { ok: false, error: 'unknown template' };
  const current = { cleaning: 139, lawn: 85, detailing: 89 }, services = row.services;
  const params = mailParams({ lang: row.lang, assetBaseUrl: map.asset_base_url, actionUrl: landingUrl(row.step, row.recommended ?? null), unsubscribeUrl: 'https://jointidy.co/privacy', rateToken: 'sample', services, current,
    currentTotal: price ? services.reduce((t, s) => t + current[s], 0) : null, offer: row.recommended ? { service: row.recommended, cadence: 'monthly', size: 1, monthly: current[row.recommended] } : null });
  // Brevo drops mail from a disabled template, so the one being tested is enabled first. On its own that sends nothing.
  const on = await vendorFetch(`https://connector-gateway.lovable.dev/brevo/smtp/templates/${row.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('LOVABLE_API_KEY')}`, 'X-Connection-Api-Key': Deno.env.get('BREVO_API_KEY') ?? '' }, body: JSON.stringify({ isActive: true }) });
  if (!on.ok) return { ok: false, key, template_id: row.id, error: `could not enable the template: ${on.status}` };
  const r = await sendBrevoEmail({ to: 'hello@jointidy.co', marketing: false, adminChannel: 'test', templateId: row.id, params, tags: ['expansion-test'], label: `expansion-test:${key}` });
  return { ok: r.sent, key, template_id: row.id, reason: r.reason, status: r.status, message_id: r.messageId, params };
}

async function reply(b: Extract<z.infer<typeof Body>, { mode: 'reply' }>) {
  const email = (b.from_address.match(/[^\s<>"]+@[^\s<>"]+/)?.[0] ?? '').toLowerCase();
  const { data: contact } = email ? await db.from('contacts').select('user_id, first_name, phone, is_test').eq('email', email).not('user_id', 'is', null).limit(1).maybeSingle() : { data: null };
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const { data: log } = contact ? await db.from('member_expansion_log').select('id, step, replied_at').eq('user_id', contact.user_id).gte('created_at', since).order('created_at', { ascending: false }).limit(1).maybeSingle() : { data: null };
  if (!contact || !log) return { ok: true, matched: false };
  const text = (b.body_text.split(/\n(?:On .{5,200} wrote:|El .{5,200} escribió:|>)/)[0] ?? b.body_text).trim().slice(0, 4000);
  const { data: open } = await db.from('support_conversations').select('id').ilike('customer_email', email).neq('status', 'resolved').order('last_message_at', { ascending: false }).limit(1).maybeSingle();
  const now = new Date().toISOString();
  let id = open?.id as string | undefined;
  if (id) await db.from('support_conversations').update({ status: 'escalated', last_message_at: now }).eq('id', id);
  else {
    const { data, error } = await db.from('support_conversations').insert({ channel: 'web', customer_email: email, customer_name: `${contact.is_test ? 'TEST QA ' : ''}${contact.first_name ?? 'Member'}`, status: 'escalated', last_message_at: now }).select('id').single();
    if (error) throw new Error(error.message);
    id = data.id;
  }
  const { error } = await db.from('support_messages').insert({ conversation_id: id, direction: 'inbound', sender_type: 'customer', body: `[source: expansion, ${log.step}] ${text}` });
  if (error) throw new Error(error.message);
  await db.from('member_expansion_log').update({ replied_at: log.replied_at ?? now }).eq('id', log.id);
  if (!contact.is_test) await db.from('admin_alerts').insert({ alert_type: 'expansion_reply', level: 'action', category: 'acquisition', tier: 'urgent', title: `${contact.first_name ?? 'A member'} replied about adding a service`, body: `${email}${contact.phone ? `, ${contact.phone}` : ''}: ${text.slice(0, 400)}`, action_label: 'Open Sales Assist', action_url: '/admin/sales-assist', context: { source: 'expansion', step: log.step, conversation_id: id, user_id: contact.user_id } });
  return { ok: true, matched: true, source: 'expansion', conversation_id: id };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    if (req.method === 'GET') return await click(new URL(req.url).searchParams.get('go') ?? '');
    const raw = await req.json().catch(() => null);
    if (raw?.mode === 'reply') {
      const { data } = await db.from('app_settings').select('value').eq('key', 'lsa_intake_secret').maybeSingle();
      const secret = typeof data?.value === 'string' ? data.value : '';
      if (secret.length < 32 || !same(req.headers.get('x-intake-secret') ?? '', secret)) return json({ ok: false, error: 'unauthorized' }, 401);
    } else {
      const a = await requireServiceOrAdmin(req);
      if (a.ok === false) return json({ ok: false, error: a.error }, a.status);
    }
    const b = Body.safeParse(raw);
    if (!b.success) return json({ ok: false, error: b.error.flatten().fieldErrors }, 400);
    if (b.data.mode === 'matrix') return json(await matrix());
    if (b.data.mode === 'test_template') return json(await testTemplate(b.data.key, b.data.price));
    return json(b.data.mode === 'reply' ? await reply(b.data) : await dryRun(b.data));
  } catch (e) {
    console.error('[member-expansion]', (e as Error).message);
    return json({ ok: false, error: 'error' }, 500);
  }
});
