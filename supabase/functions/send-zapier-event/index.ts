// Tidy — Zapier event emitter (Phase 6)
//
// Zapier feeds the Brevo email Zaps; SMS is dispatched directly through
// send-twilio-sms. One secret per event: ZAP_<EVENT_NAME>_URL. A missing
// URL is a graceful skip, not an error, so partial rollouts work.
//
// Hardening rules (prompt 4, part 1):
//   - Every env var is read INSIDE the handler, never at module scope.
//   - The whole handler body is wrapped in try/catch. A throw is logged to
//     integration_logs and returned as HTTP 200 { ok: false, error } so a
//     failing side effect never 500s the caller.
//   - A missing required var returns a named "MISSING_ENV: X" error.
//   - GET (or ?health=1) returns { ok, missing_env: [...] } without firing
//     the side effect, so the admin Health panel can probe safely.

import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { withLogging, logInvocation } from '../_shared/withLogging.ts';
import { readEnv, readOptionalEnv, missingEnvError } from '../_shared/handlerEnv.ts';
import { EMAIL, emailKeyForId, missingRequiredParams } from '../_shared/emailTemplates.ts';
import { vendorFetch } from '../_shared/http.ts';
import { e164Phone } from '../_shared/customer-confirmation.ts';
import { firstVisitThanks } from '../_shared/member-expansion-run.ts';
import { customerTransactionPurpose } from '../_shared/notification-routing.ts';
import { customerEventEmailKey, deliverEmailOnce, restEmailDeliveryStore } from '../_shared/transactional-email-delivery.ts';

const REQUIRED_ENV = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] as const;

// Events with no Zap of their own are sent straight from the Brevo template
// registry instead. Events that DO have a ZAP_*_URL never reach this map, so a
// customer can never receive both a Zap copy and a direct copy.
const EVENT_TEMPLATE: Record<string, number | undefined> = {
  visit_scheduled: EMAIL.FIRST_VISIT_SCHEDULED,
  visit_on_the_way: EMAIL.VISIT_REMINDER,
  visit_complete: EMAIL.VISIT_RATING,
  // password_reset is issued by the auth system itself, which owns the token —
  // it must not be duplicated from here.
  password_reset: undefined,
};

/**
 * Sends an event's Brevo template through send-brevo-email.
 * Returns null when the event has no template (caller then reports a skip).
 * Never throws — a missing recipient or missing merge param is a named,
 * logged failure, never a hand-built HTML fallback.
 */
async function dispatchBrevoTemplate(
  supabaseUrl: string,
  serviceKey: string,
  eventName: string,
  payload: Record<string, unknown>,
  userId: string | undefined,
): Promise<{ ok: boolean; emailed?: boolean; template?: string; error?: string } | null> {
  const templateId = EVENT_TEMPLATE[eventName];
  if (!templateId) return null;
  const key = emailKeyForId(templateId) ?? String(templateId);

  try {
    // Recipient: explicit in the payload, else the linked profile's auth email.
    let email = typeof payload.email === 'string' ? payload.email : '';
    let name = typeof payload.first_name === 'string' ? payload.first_name : '';
    if (!email && userId) {
      const admin = createClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data } = await admin.auth.admin.getUserById(userId);
      email = data?.user?.email ?? '';
      if (!name) {
        const meta = (data?.user?.user_metadata ?? {}) as Record<string, unknown>;
        name = typeof meta.first_name === 'string' ? meta.first_name : '';
      }
    }
    if (!email) {
      const error = `MISSING_RECIPIENT: ${eventName} has no email and no resolvable user`;
      console.error(`[send-zapier-event] ${error}`);
      return { ok: false, error };
    }

    const params: Record<string, unknown> = { ...payload, firstname: name || 'there' };
    const missingParams = missingRequiredParams(templateId, params);
    if (missingParams.length > 0) {
      const error = `MISSING_PARAMS: ${key} requires ${missingParams.join(', ')}`;
      console.error(`[send-zapier-event] ${error}`);
      return { ok: false, error };
    }

    const res = await vendorFetch(`${supabaseUrl}/functions/v1/send-brevo-email`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        template_id: templateId,
        to: { email, name: name || undefined },
        params,
        tags: [eventName],
        idempotency_key: customerEventEmailKey(eventName, payload, userId),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.ok === false) {
      const error = String(body?.error ?? `send-brevo-email ${res.status}`);
      console.error(`[send-zapier-event] template send failed ${key}`, error);
      return { ok: false, error };
    }
    console.log(`[send-zapier-event] sent ${key} for ${eventName}`);
    return { ok: true, emailed: true, template: key };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'unknown error';
    console.error(`[send-zapier-event] template dispatch threw for ${eventName}`, error);
    return { ok: false, error };
  }
}


const EventNameSchema = z.enum([
  'welcome_signup',
  'subscription_confirmed',
  'visit_scheduled',
  'visit_on_the_way',
  'visit_complete',
  'visit_canceled',
  'visit_rescheduled',
  'payment_failed',
  'password_reset',
]);

const BodySchema = z.object({
  event_name: EventNameSchema,
  payload: z.record(z.string(), z.unknown()).default({}),
  lang: z.enum(['en', 'es']).default('en'),
  user_id: z.string().uuid().optional(),
});

type SmsEventName =
  | 'welcome_signup'
  | 'subscription_confirmed'
  | 'payment_failed'
  | 'visit_complete'
  | 'visit_canceled'
  | 'visit_rescheduled';

const SMS_TEMPLATES: Record<SmsEventName, (p: Record<string, unknown>) => string> = {
  welcome_signup: (p) =>
    `Hi ${str(p.first_name, 'there')}, welcome to Tidy! Your account is ready: https://jointidy.co/dashboard. Reply STOP to opt out.`,
  subscription_confirmed: (p) =>
    `Tidy: Subscription confirmed (${str(p.services_display, 'your services')}, ${str(p.frequency_display, 'your plan')}). First visit details emailed. Manage: ${str(p.dashboard_url, 'https://jointidy.co/dashboard')}`,
  payment_failed: (p) =>
    `Tidy: Card declined for ${str(p.amount_due_display, 'your latest invoice')}. Update payment to keep service: ${str(p.update_payment_url, 'https://jointidy.co/billing')}`,
  visit_complete: (p) =>
    `Tidy: ${str(p.service_display, 'Your service')} done. Thanks for trusting us, ${str(p.first_name, 'friend')}. Mind leaving a quick review? ${str(p.review_url, 'https://jointidy.co/refer')}`,
  visit_canceled: (p) =>
    `Tidy: Your ${str(p.service_display, 'visit')} on ${str(p.visit_date_display, 'your scheduled date')} was canceled (${str(p.cancel_reason, 'no reason given')}). Reschedule: ${str(p.reschedule_url, 'https://jointidy.co/dashboard')}`,
  visit_rescheduled: (p) =>
    `Tidy: Your ${str(p.service_display, 'visit')} moved from ${str(p.old_visit_date_display, 'previous date')} to ${str(p.new_visit_date_display, 'the updated date')} (${str(p.new_time_window, 'TBD')}). Manage: ${str(p.reschedule_url, 'https://jointidy.co/dashboard')}`,
};

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim().length > 0 ? v : fallback;
}

function isSmsEvent(name: string): name is SmsEventName {
  return name in SMS_TEMPLATES;
}

/** Best-effort direct Twilio dispatch. Never throws. */
async function dispatchTwilioSms(
  supabaseUrl: string,
  serviceKey: string,
  eventName: SmsEventName,
  payload: Record<string, unknown>,
  userId: string | undefined,
): Promise<{ attempted: boolean; ok: boolean; reason?: string; sid?: string | null }> {
  if (typeof payload.phone !== 'string' || !payload.phone.trim()) return { attempted: false, ok: false, reason: 'no_phone' };
  const to = e164Phone(payload.phone);
  if (!to) return { attempted: false, ok: false, reason: 'phone_not_e164' };

  const body = SMS_TEMPLATES[eventName](payload);
  const idempotency_key = customerEventEmailKey(eventName, payload, userId);
  if (!idempotency_key) return { attempted: false, ok: false, reason: 'missing_event_identity' };

  try {
    const res = await vendorFetch(`${supabaseUrl}/functions/v1/send-twilio-sms`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ to_phone_e164: to, body, idempotency_key, template_name: eventName,
        triggered_by: 'send-zapier-event', message_purpose: customerTransactionPurpose(eventName) }),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return { attempted: true, ok: false, reason: `http_${res.status}` };
    return {
      attempted: true,
      ok: !!json.ok,
      reason: typeof json.reason === 'string'
        ? json.reason
        : typeof json.error === 'string'
          ? json.error
          : undefined,
      sid: (json.message_sid as string | undefined) ?? null,
    };
  } catch (err) {
    console.error('[send-zapier-event] twilio dispatch failed', err);
    return { attempted: true, ok: false, reason: 'fetch_error' };
  }
}

/**
 * Service-role bearer OR an admin user's access token.
 *
 * The token is validated with a service-role client so this path does not
 * depend on SUPABASE_ANON_KEY being present in the function environment.
 */
async function isAuthorized(
  req: Request,
  supabaseUrl: string,
  serviceKey: string,
): Promise<boolean> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return false;
  const token = auth.slice(7).trim();
  if (!token) return false;

  if (token === serviceKey) return true;

  try {
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error } = await admin.auth.getUser(token);
    const userId = userData?.user?.id;
    if (error || !userId) {
      console.error('[auth] getUser failed', error?.message ?? 'no user');
      return false;
    }
    const { data: roleRow } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .maybeSingle();
    return !!roleRow;
  } catch (err) {
    console.error('[auth] check threw', err instanceof Error ? err.message : err);
    return false;
  }
}

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;

  // ---- Health probe: no side effect, no auth, no secrets leaked ----
  const url = new URL(req.url);
  const wantsHealth = req.method === 'GET' || url.searchParams.get('health') === '1';
  if (wantsHealth) {
    const { missing } = readEnv(REQUIRED_ENV);
    const configuredEvents = EventNameSchema.options.filter(
      (e) => !!readOptionalEnv(`ZAP_${e.toUpperCase()}_URL`),
    );
    return jsonResponse({
      ok: missing.length === 0,
      function: 'send-zapier-event',
      missing_env: missing,
      zapier_events: configuredEvents,
      // Sent directly from the Brevo template registry (no Zap needed).
      template_events: EventNameSchema.options.filter(
        (e) => !configuredEvents.includes(e) && !!EVENT_TEMPLATE[e],
      ),
      // Genuinely nowhere to go — needs a Zap URL or a template.
      unconfigured_events: EventNameSchema.options.filter(
        (e) => !configuredEvents.includes(e) && !EVENT_TEMPLATE[e],
      ),

    }, 200);
  }

  // Entry log BEFORE any work, so a crash still leaves a row in Health.
  let finish: (status: 'success' | 'error' | 'warning', msg?: string | null) => Promise<void>;
  try {
    finish = await logInvocation('zapier', 'send_zapier_event', { method: req.method });
  } catch {
    finish = async () => {};
  }

  try {
    if (req.method !== 'POST') {
      await finish('error', 'method_not_allowed');
      return jsonResponse({ ok: false, error: 'method_not_allowed' }, 200);
    }

    const { values, missing } = readEnv(REQUIRED_ENV);
    if (missing.length > 0) {
      const err = missingEnvError(missing);
      console.error(`[send-zapier-event] ${err}`);
      await finish('error', err);
      return jsonResponse({ ok: false, error: err, missing_env: missing }, 200);
    }
    const SUPABASE_URL = values.SUPABASE_URL;
    const SERVICE_KEY = values.SUPABASE_SERVICE_ROLE_KEY;

    const authorized = await isAuthorized(req, SUPABASE_URL, SERVICE_KEY);
    if (!authorized) {
      await finish('error', 'unauthorized');
      return jsonResponse(
        {
          ok: false,
          error: 'unauthorized',
          hint: 'send a service-role bearer token or an admin user access token',
        },
        401,
      );
    }

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      await finish('error', 'invalid_json_body');
      return jsonResponse({ ok: false, error: 'invalid_json_body' }, 200);
    }

    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      await finish('error', 'validation_failed');
      return jsonResponse(
        { ok: false, error: 'validation_failed', details: parsed.error.flatten().fieldErrors },
        200,
      );
    }

    const { event_name, payload, lang, user_id } = parsed.data;

    const zapierPromise = withLogging({
      source: 'zapier',
      event: event_name,
      payload: { user_id, lang, payload },
      fn: async () => {
        if (event_name === 'visit_complete' && user_id) {
          // Off by default: returns null, and template 42 goes out exactly as before.
          const thanks = await firstVisitThanks(createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } }), { user_id });
          if (thanks) return { ok: thanks.sent, emailed: thanks.sent, template: 'first_visit_thanks', ...(thanks.reason ? { error: thanks.reason } : {}) };
        }
        const zapUrl = readOptionalEnv(`ZAP_${event_name.toUpperCase()}_URL`);
        if (!zapUrl) {
          // No Zap for this event. Rather than dying quietly, send the email
          // ourselves from the Brevo template registry when one exists. Events
          // with a Zap keep going to Zapier untouched, so nobody gets two copies.
          const emailed = await dispatchBrevoTemplate(
            SUPABASE_URL, SERVICE_KEY, event_name, payload, user_id,
          );
          if (emailed) return emailed;
          console.log(`[send-zapier-event] no URL and no template for ${event_name} — skipping`);
          return { ok: true as const, skipped: 'no_url_configured' as const };
        }

        const key = customerEventEmailKey(event_name, payload, user_id);
        let email = typeof payload.email === 'string' ? payload.email : '';
        if (key && !email && user_id) {
          const admin = createClient(SUPABASE_URL, SERVICE_KEY);
          const { data } = await admin.auth.admin.getUserById(user_id);
          email = data?.user?.email ?? '';
        }
        const dispatch = async (token: string) => {
          const res = await vendorFetch(zapUrl, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ event_name, lang, user_id, ...payload, email_idempotency_key: key }),
          });
          await res.text().catch(() => '');
          // This ID records Zap acceptance ONLY, not email delivery. A provider
          // receipt remains necessary to establish actual delivery downstream.
          return { sent: res.ok, status: res.status, messageId: res.ok ? `zap-accepted:${token}` : null, reason: res.ok ? undefined : 'http_error', alreadySent: false };
        };
        const sent = key && email
          ? await deliverEmailOnce(restEmailDeliveryStore(SUPABASE_URL, SERVICE_KEY, vendorFetch), `${key}:${email.trim().toLowerCase()}`, email, dispatch)
          : await dispatch(crypto.randomUUID());
        return { ok: sent.sent, status: sent.status, dispatched: sent.sent && !sent.alreadySent, already_sent: sent.alreadySent ?? false,
          error: sent.sent ? undefined : sent.reason, email_delivery: 'unverified' };
      },
    }).catch((err) => {
      const message = err instanceof Error ? err.message : 'unknown error';
      console.error('[send-zapier-event] zapier failed', event_name, message);
      return { ok: false as const, error: message };
    });


    const twilioPromise = isSmsEvent(event_name)
      ? dispatchTwilioSms(SUPABASE_URL, SERVICE_KEY, event_name, payload, user_id)
      : Promise.resolve({ attempted: false, ok: false, reason: 'event_not_sms' as const });

    const [zapier, twilio] = await Promise.all([zapierPromise, twilioPromise]);

    const overallOk = (zapier as { ok?: boolean }).ok !== false;
    await finish(
      overallOk ? 'success' : 'error',
      overallOk ? null : (zapier as { error?: string }).error ?? 'zapier dispatch failed',
    );
    // Always 200: a failed side effect must not 500 the caller. Read `ok`.
    return jsonResponse({ ok: overallOk, event_name, zapier, twilio }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    console.error('[send-zapier-event] unhandled', message);
    await finish('error', `unhandled: ${message}`);
    return jsonResponse({ ok: false, error: message }, 200);
  }
});
