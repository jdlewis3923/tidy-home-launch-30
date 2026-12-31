import { lifecycleHold, unfilledTokens, customerSmsWindow } from '../_shared/customer-message-guard.ts';
// Tidy — lifecycle messaging engine tick.
//
// Drains public.message_queue: sends due SMS through send-twilio-sms and due
// email through _shared/brevo-send.ts. Enforces consent, quiet hours (via the
// queue's send_at, set by lifecycle_next_send_time), the 1-marketing-per-day
// cap, 3x retry with backoff (1m / 10m / 1h), SMS→email fallback on failure,
// and shadow mode (queues and logs what it WOULD send, sends nothing).
//
// Shadow mode: app_settings key 'lifecycle_shadow' = 'on' (default) parks every
// send as status 'dry_run'. A stage is live only when its name appears in the
// comma-separated app_settings key 'lifecycle_live_stages'. This is the Zapier
// cutover switch: Justin turns a Zap off, then the stage is added to the live
// list, one sequence at a time.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { renderLifecycleEmail } from '../_shared/lifecycle-email.ts';
import { lifecycleCanSend, lifecycleTemplatePair } from '../_shared/lifecycle-policy.ts';
import { fmtLaunchDate } from '../_shared/launch.ts';
import { savedCardExpiry } from '../_shared/card-expiry.ts';
import { messageIdentity } from '../_shared/message-identity.ts';
import { withCronCompletion } from '../_shared/cron-completion.ts';
import { isExpansionTemplate } from '../_shared/member-expansion.ts';
import { expansionMail, gateMarketingRow, loadFlags, runExpansion } from '../_shared/member-expansion-run.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RETRY_BACKOFF_MS = [60_000, 600_000, 3_600_000];
const BATCH = 50;

const CAN_SPAM_FOOTER =
  '<p style="font-size:12px;color:#64748b">Tidy Home Concierge LLC · 2121 Biscayne Blvd #1562, Miami FL 33137 · ' +
  '(786) 829-1141 · hello@jointidy.co<br><a href="{unsubscribe_link}">Unsubscribe from marketing emails</a></p>';

function fillTokens(text: string, tokens: Record<string, unknown>): string {
  return text.replace(/\{(\w+)\}/g, (m, k) => (tokens[k] != null ? String(tokens[k]) : m));
}

async function getSetting(admin: ReturnType<typeof createClient>, key: string): Promise<string> {
  const { data } = await admin.from('app_settings').select('value').eq('key', key).maybeSingle();
  return (data?.value ?? '').toString();
}

async function setSetting(admin: ReturnType<typeof createClient>, key: string, value: string) {
  await admin.from('app_settings').upsert({ key, value }, { onConflict: 'key' });
}

async function sendSmsRow(admin: ReturnType<typeof createClient>, to: string, body: string, idem: string) {
  const resp = await fetch(`${SUPABASE_URL}/functions/v1/send-twilio-sms`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to_phone_e164: to,
      body,
      idempotency_key: idem,
      template_name: 'lifecycle',
      triggered_by: 'lifecycle-tick',
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (resp.status === 202 && data?.queued) return { ok: true as const, queued: true as const, sid: null };
  if (resp.ok && data?.sent) return { ok: true as const, queued: false as const, sid: data.message_sid ?? null };
  return { ok: false as const, error: `send-twilio-sms ${resp.status}: ${String(data?.error ?? '').slice(0, 200)}` };
}

Deno.serve(withCronCompletion(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!(await isCronAuthorized(req))) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: corsHeaders });
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // Preview-only. Test contacts never reach a provider.
  const reqBody = await req.clone().json().catch(() => ({}));
  if (reqBody?.test) return new Response(JSON.stringify({ok:true,skipped:'Use referral-previews for no-send previews'}),{headers:{...corsHeaders,'Content-Type':'application/json'}});
  const globalSince = await getSetting(admin,'lifecycle_go_live_at');
  const shadow = (await getSetting(admin, 'lifecycle_shadow')) !== 'off';
  const liveStages = new Set(
    (await getSetting(admin, 'lifecycle_live_stages')).split(',').map((s) => s.trim()).filter(Boolean),
  );

  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  if ((await getSetting(admin, 'lifecycle_last_planned_day')) !== day) {
    const { error: planningError } = await admin.rpc('lifecycle_daily_events');
    if (!planningError) await setSetting(admin, 'lifecycle_last_planned_day', day);
    else console.error('[lifecycle-tick] daily planning failed', planningError.message);
    // Member expansion: a no-op while app_settings.member_expansion is off.
    await runExpansion(admin).catch((e: Error) => console.error('[lifecycle-tick] expansion planning', e?.message));
  }
  // One sales department: cancel automated sales follow-ups the Sales desk already owns, and closed founding offers.
  await admin.rpc('sales_outreach_sweep').then(() => {}, (e: Error) => console.error('[lifecycle-tick] outreach sweep', e?.message));
  // Claim due rows.
  const { data: due, error } = await admin
    .from('message_queue')
    .select('*')
    .eq('status', 'queued')
    .lte('send_at', new Date().toISOString())
    .order('send_at', { ascending: true })
    .limit(BATCH);
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders });
  }

  const expansion = await loadFlags(admin);
  const results = { sent: 0, dry_run: 0, failed: 0, retried: 0, skipped_consent: 0, tasks: 0 };

  for (const row of due ?? []) {
    // Claim atomically-ish: only proceed if still queued.
    const { data: claimed } = await admin
      .from('message_queue')
      .update({ status: 'sending' })
      .eq('id', row.id)
      .eq('status', 'queued')
      .select('id');
    if (!claimed?.length) continue;

    const { data: contact } = await admin.from('contacts').select('*').eq('id', row.contact_id).single();
    if (!contact) {
      await admin.from('message_queue').update({ status: 'cancelled', error: 'contact missing' }).eq('id', row.id);
      continue;
    }

    if (/card_expiring/i.test(`${row.template_key} ${row.stage}`)) {
      const expiry = contact.email ? await savedCardExpiry(contact.email, SUPABASE_URL, SERVICE_ROLE_KEY, fetch, new Date(), contact.lang === 'es' ? 'es' : 'en') : null;
      if (!expiry) {
        await admin.from('message_queue').update({ status: 'cancelled', error: 'no real saved card expiry' }).eq('id', row.id);
        continue;
      }
      row.tokens = { ...row.tokens, ...expiry };
    }

    let eventLive = false;
    let occurred: string | undefined;
    let liveSince: string | undefined;
    let zapBlocked = false;
    if (row.event_id) {
      const { data: event } = await admin.from('lifecycle_events').select('event,occurred_at').eq('id', row.event_id).maybeSingle();
      if (event) {
        const { data: rule } = await admin.from('lifecycle_event_rules').select('live,live_since,hold_reason').eq('event', event.event).maybeSingle();
        eventLive = rule?.live === true;
        occurred = event.occurred_at; liveSince = rule?.live_since;
        zapBlocked = /waiting on Zapier off/.test(rule?.hold_reason ?? '');
      }
    }
    const hold = lifecycleHold({created:row.created_at, occurred, globalSince, liveSince: liveSince ?? globalSince, test:contact.is_test || row.force_shadow || !!row.simulation_id, email:contact.email, zapBlocked});
    if (hold) {
      await admin.from('message_queue').update({status:'cancelled',error:hold}).eq('id',row.id);
      continue;
    }
    if(row.channel==='sms' && !customerSmsWindow(new Date())) {
      const {data:next} = await admin.rpc('lifecycle_next_send_time',{_at:new Date().toISOString()});
      await admin.from('message_queue').update({status:'queued',send_at:next}).eq('id',row.id); continue;
    }
    const allowedLive = lifecycleCanSend({ shadow, test: contact.is_test, forceShadow: row.force_shadow, eventBacked: !!row.event_id, eventLive, stageLive: liveStages.has(row.stage) });
    if (!allowedLive && row.channel !== 'task') {
      await admin.from('message_queue').update({ status: 'dry_run', sent_at: new Date().toISOString() }).eq('id', row.id);
      results.dry_run++;
      continue;
    }
    // Admin task rows become Today-list alerts, never sends.
    if (row.channel === 'task') {
      if (allowedLive) {
        await admin.from('admin_alerts').insert({
          alert_type: 'lifecycle_task', level: 'critical', category: 'operations', tier: 'urgent',
          title: fillTokens(row.template_key ?? 'Lifecycle task', row.tokens),
          body: fillTokens(row.template_key ?? '', row.tokens),
          dedupe_key: `lifecycle_task:${row.id}`,
        });
        await admin.from('message_queue').update({ status: 'task_done', sent_at: new Date().toISOString() }).eq('id', row.id);
        results.tasks++;
      } else {
        await admin.from('message_queue').update({ status: 'dry_run', sent_at: new Date().toISOString() }).eq('id', row.id);
        results.dry_run++;
      }
      continue;
    }

    // Member expansion: re-check stop rules, promotional-text consent and the 7-day spacing right before sending.
    if (row.marketing) {
      const gate = await gateMarketingRow(admin, row, contact, expansion).catch((e: Error) => { console.error('[lifecycle-tick] expansion gate', e?.message); return String(row.template_key).startsWith('expansion_') ? { cancel: 'expansion check failed' } : null; });
      if (gate && 'cancel' in gate) { await admin.from('message_queue').update({ status: 'cancelled', error: gate.cancel }).eq('id', row.id); continue; }
      if (gate) { await admin.from('message_queue').update({ status: 'queued', send_at: gate.defer }).eq('id', row.id); continue; }
    }

    // Consent gates.
    const wantsSms = row.channel === 'sms';
    if (wantsSms) {
      const allowed = row.marketing
        ? contact.sms_marketing && !contact.sms_stopped
        : contact.sms_service && !contact.sms_stopped;
      if (!allowed || !contact.phone) {
        // Marketing text without consent → email version only, if one exists.
        const { data: emailTpl } = await admin
          .from('lifecycle_templates').select('*')
          .eq('key', lifecycleTemplatePair(row.template_key)).eq('channel', 'email').eq('active', true).maybeSingle();
        if (emailTpl && contact.email && (row.marketing ? contact.email_marketing && !contact.email_suppressed : true)) {
          const { data: existingEmail } = await admin.from('message_queue').select('id').eq('contact_id', row.contact_id).eq('template_key', emailTpl.key).eq('channel', 'email').eq('event_id', row.event_id).neq('status', 'cancelled').limit(1);
          if (existingEmail?.length) {
            await admin.from('message_queue').update({ status: 'cancelled', error: 'email counterpart already queued' }).eq('id', row.id);
            continue;
          }
          await admin.from('message_queue').update({ channel: 'email', template_key: emailTpl.key }).eq('id', row.id);
          row.channel = 'email';
          row.template_key = emailTpl.key;
        } else {
          await admin.from('message_queue').update({ status: 'cancelled', error: 'no consent' }).eq('id', row.id);
          results.skipped_consent++;
          continue;
        }
      }
    } else if (row.channel === 'email' && row.marketing && (!contact.email_marketing || contact.email_suppressed)) {
      await admin.from('message_queue').update({ status: 'cancelled', error: 'email marketing off' }).eq('id', row.id);
      results.skipped_consent++;
      continue;
    }

    // Frequency cap: max 1 marketing message per contact per day.
    if (row.marketing && contact.last_marketing_sent_at) {
      const last = new Date(contact.last_marketing_sent_at).getTime();
      if (Date.now() - last < 24 * 3600_000) {
        const { data: nextTs } = await admin.rpc('lifecycle_next_send_time', {
          _at: new Date(last + 24 * 3600_000).toISOString(),
        });
        await admin.from('message_queue').update({ status: 'queued', send_at: nextTs }).eq('id', row.id);
        continue;
      }
    }

    // Template: ES only when reviewed, otherwise EN.
    const { data: tpl } = await admin
      .from('lifecycle_templates').select('*')
      .eq('key', row.template_key).eq('channel', row.channel).eq('active', true).maybeSingle();
    if (!tpl) {
      await admin.from('message_queue').update({ status: 'failed', error: `no template ${row.template_key}/${row.channel}` }).eq('id', row.id);
      results.failed++;
      continue;
    }
    const useEs = contact.lang === 'es' && tpl.es_reviewed && tpl.body_es;
    // Founding lines appear only while founding rates are open for this ZIP (deadline Jan 10, spots left).
    const { data: foundingOpen } = await admin.rpc('founding_offer_open', { _zip: contact.zip ?? null });
    const fo = foundingOpen === true;
    row.tokens = {first: contact.first_name || (contact.lang==='es' ? 'hola' : 'there'),
      founding_note: fo ? (useEs ? ' Los Hogares Fundadores conservan su tarifa mientras sean miembros.' : ' Founding Homes keep their rate for as long as they stay.') : '',
      founding_deadline: fo ? (useEs ? ' Las tarifas fundadoras terminan el 10 de enero.' : ' Founding rates end January 10.') : '',
      ...(row.tokens ?? {})};
    const bodyText = fillTokens(useEs ? tpl.body_es : tpl.body_en, row.tokens);
    const subject = fillTokens(useEs ? (tpl.subject_es ?? tpl.subject_en ?? '') : (tpl.subject_en ?? ''), row.tokens);

    if (unfilledTokens(bodyText + subject).length || (row.channel==='email' && !contact.email)) {
      await admin.from('message_queue').update({status:'failed',error:'unfilled placeholder or no email: not sent'}).eq('id',row.id); results.failed++; continue;
    }
    const isLive = allowedLive;
    if (!isLive) {
      await admin.from('message_queue').update({ status: 'dry_run', sent_at: new Date().toISOString() }).eq('id', row.id);
      results.dry_run++;
      continue;
    }

    // Member expansion emails are designed in Brevo. No matching design = the row fails; a plain email never stands in.
    let designed: { templateId: number; params: Record<string, unknown> } | null = null;
    if (row.channel === 'email' && isExpansionTemplate(row.template_key)) {
      const mail = await expansionMail(admin, row, contact).catch((e: Error) => ({ error: `expansion email: ${e?.message}` }));
      if ('error' in mail) {
        await admin.from('message_queue').update({ status: 'failed', error: mail.error.slice(0, 300) }).eq('id', row.id);
        results.failed++;
        continue;
      }
      designed = mail;
    }

    let sendOk = false;
    let providerId: string | null = null;
    let sendError: string | null = null;

    if (row.channel === 'sms') {
      const r = await sendSmsRow(admin, contact.phone, bodyText, messageIdentity('lifecycle', row.id, row.template_key));
      sendOk = r.ok;
      if (r.ok) providerId = r.sid;
      else sendError = r.error ?? 'sms failed';
    } else {
      try {
        const html = designed ? '' : renderLifecycleEmail({
          rawBody: useEs ? tpl.body_es : tpl.body_en,
          rawSubject: useEs ? (tpl.subject_es ?? tpl.subject_en ?? '') : (tpl.subject_en ?? ''),
          tokens: { first: contact.first_name ?? '', ...(row.tokens ?? {}) }, templateKey: row.template_key, lang: useEs ? 'es' : 'en',
          footerHtml: row.marketing ? CAN_SPAM_FOOTER.replace('{unsubscribe_link}', `${SUPABASE_URL}/functions/v1/lifecycle-unsubscribe?c=${contact.id}`) : '',
        }).html;
        const r = await sendBrevoEmail({
          to: { email: contact.email, name: [contact.first_name, contact.last_name].filter(Boolean).join(' ') || undefined },
          marketing: row.marketing,
          ...(designed ?? { subject: subject || 'Tidy', htmlContent: html }),
          label: `lifecycle:${row.template_key}`,
          idempotencyKey: messageIdentity('lifecycle', row.id, row.template_key),
        });
        sendOk = r.sent;
        providerId = r.messageId ?? null;
        if (!r.sent) sendError = `brevo: ${r.reason}${r.status ? ` ${r.status}` : ''}`;
      } catch (e) {
        sendError = (e as Error).message;
      }
    }

    if (sendOk) {
      await admin.from('message_queue').update({ status: 'sent', provider_id: providerId, sent_at: new Date().toISOString() }).eq('id', row.id);
      if (row.marketing) {
        await admin.from('contacts').update({ last_marketing_sent_at: new Date().toISOString() }).eq('id', contact.id);
      }
      results.sent++;
      continue;
    }

    // Retry with backoff, then fail. SMS failure falls back to the email version.
    if (row.attempts < 3) {
      const { data: retryAt } = await admin.rpc('lifecycle_next_send_time', { _at: new Date(Date.now() + RETRY_BACKOFF_MS[row.attempts]).toISOString() });
      await admin.from('message_queue').update({ status: 'queued', attempts: row.attempts + 1, send_at: retryAt, error: sendError }).eq('id', row.id);
      results.retried++;
    } else {
      let fellBack = false;
      if (row.channel === 'sms') {
        const { data: emailTpl } = await admin
          .from('lifecycle_templates').select('key').eq('key', lifecycleTemplatePair(row.template_key)).eq('channel', 'email').eq('active', true).maybeSingle();
        if (emailTpl && contact.email) {
          const { data: nextSend } = await admin.rpc('lifecycle_next_send_time', { _at: new Date().toISOString() });
          await admin.from('message_queue').insert({
            contact_id: contact.id, stage: row.stage, step_order: row.step_order,
            template_key: emailTpl.key, channel: 'email', marketing: row.marketing,
            tokens: row.tokens, send_at: nextSend, queue_scope: row.queue_scope, force_shadow: row.force_shadow,
            event_id: row.event_id, simulation_id: row.simulation_id,
          });
          fellBack = true;
        }
      }
      await admin.from('message_queue').update({ status: 'failed', error: `${sendError}${fellBack ? ' (email fallback queued)' : ''}` }).eq('id', row.id);
      await admin.from('admin_alerts').insert({
        alert_type: 'lifecycle_send_failed', level: 'warning', category: 'operations', tier: 'digest',
        title: `Message failed: ${contact.first_name ?? contact.email ?? contact.phone} · ${row.template_key}`,
        body: (sendError ?? '').slice(0, 300),
        dedupe_key: `lifecycle_fail:${row.id}`,
      }).then(() => {}, () => {});
      results.failed++;
    }
  }

  return new Response(JSON.stringify({ ok: true, shadow, ...results }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}));
