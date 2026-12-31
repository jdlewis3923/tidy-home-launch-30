import { testAddress, unfilledTokens } from './customer-message-guard.ts';
// Tidy — single Brevo send helper with CAN-SPAM opt-out enforcement.
//
// Brevo's transactional endpoint (/v3/smtp/email) does NOT honor the marketing
// unsubscribe (blacklist) state. So for any send classified as marketing we look
// the contact up first and refuse to send when emailBlacklisted === true.
//
// Rules:
//  - marketing: true  -> GET /v3/contacts/{email}; blacklisted => do not send.
//                        404 (unknown contact) => send. Any other error => send
//                        (a Brevo outage must not silently kill mail).
//  - marketing: false -> no lookup, send directly (relationship / ops mail).
//
// All traffic routes through the linked Brevo connection. Keeping a single
// transport prevents direct-IP allowlists and per-function secrets drifting.

import { logIntegrationEvent } from './integration-log.ts';
import { vendorFetch } from './http.ts';
import { brandHostedTemplate, ensureTidyEmailBranding, isExpansionDesigned, isTidyEmailCompliant, isReservationDesigned } from './email-brand.ts';
import { isOwnerEmail } from './owner-email.ts';
import { savedCardExpiry } from './card-expiry.ts';
import { adminDigestHeld, type MessagePurpose } from './notification-routing.ts';
import { deliverEmailOnce, restEmailDeliveryStore } from './transactional-email-delivery.ts';

export type BrevoRecipient = { email: string; name?: string };
export type BrevoAttachment = { url?: string; content?: string; name: string };

export interface SendBrevoEmailOptions {
  to: string | BrevoRecipient | Array<string | BrevoRecipient>;
  /** REQUIRED. true = marketing/lifecycle mail (opt-out enforced). */
  marketing: boolean;
  templateId?: number;
  params?: Record<string, unknown>;
  subject?: string;
  htmlContent?: string;
  sender?: { name: string; email: string };
  tags?: string[];
  attachment?: BrevoAttachment[];
  /** Kept for source compatibility. All sends use the gateway. */
  transport?: 'direct' | 'gateway';
  /** Overrides, mainly for tests. */
  apiKey?: string;
  lovableApiKey?: string;
  fetchImpl?: typeof fetch;
  /** Free-form label used in logs only. */
  label?: string;
  /** ISO time — Brevo holds the message until then. */
  scheduledAt?: string;
  /**
   * Mail to the owner inbox is only sent by the alert dispatcher ('urgent' |
   * 'digest') or a test. Anything else is held as a digest item instead.
   */
  adminChannel?: 'urgent' | 'digest' | 'test';
  /** Customer transactions are never held just because the recipient is the owner. */
  messagePurpose?: MessagePurpose;
  /** Stable logical-message identity; never a timestamp or page-load ID. */
  idempotencyKey?: string;
  /** Provider UUID reused across retries of this exact request. */
  providerIdempotencyKey?: string;
}

export interface SendBrevoEmailResult {
  sent: boolean;
  heldForDigest?: boolean;
  alreadySent?: boolean;
  reason?: 'blacklisted' | 'no_api_key' | 'no_recipient' | 'no_card_expiry' | 'branding_error' | 'template_inactive' | 'http_error' | 'network_error' | 'delivery_tracking_error' | 'delivery_pending' | 'provider_duplicate' | 'test_contact' | 'unfilled_placeholder';
  status?: number;
  messageId?: string | null;
  blockedRecipients?: string[];
}

const BREVO_GATEWAY_URL = 'https://connector-gateway.lovable.dev/brevo/smtp/email';
const BREVO_CONTACT_URL = 'https://connector-gateway.lovable.dev/brevo/contacts';
const BREVO_TEMPLATE_URL = 'https://connector-gateway.lovable.dev/brevo/smtp/templates';
const DEFAULT_SENDER = { name: 'Tidy Home Concierge', email: 'hello@jointidy.co' };
const MAX_ATTEMPTS = 3;


const OWNER_EMAILS = new Set(['hello@jointidy.co']);

/** Writes a digest-tier admin alert (deduped per subject per day). Never throws. */
export async function holdForDigest(kind: 'admin_email' | 'admin_text', subject: string, source: string): Promise<void> {
  const url = env('SUPABASE_URL'); const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return;
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  try {
    await vendorFetch(`${url}/rest/v1/admin_alerts?on_conflict=dedupe_key`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        alert_type: kind, level: 'action', category: 'operations', tier: 'digest',
        title: subject.slice(0, 200), body: `Held for your digest (from ${source}).`,
        dedupe_key: `${kind}:${day}:${subject.slice(0, 120)}`,
      }),
    });
  } catch (e) {
    console.warn('[holdForDigest] failed', (e as Error).message);
  }
}

function env(name: string): string | undefined {
  // Deno at runtime; undefined under vitest/node.
  const d = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno;
  try {
    return d?.env?.get(name);
  } catch {
    return undefined;
  }
}

export function normalizeRecipients(
  to: SendBrevoEmailOptions['to'],
): BrevoRecipient[] {
  const list = Array.isArray(to) ? to : [to];
  return list
    .map((r) => (typeof r === 'string' ? { email: r } : r))
    .filter((r) => !!r?.email)
    // Blank names (e.g. applicants without a first name) must be omitted —
    // Brevo rejects `name: ''` with HTTP 400 "name is missing in to".
    .map((r) => (r.name?.trim() ? { ...r, name: r.name.trim() } : { email: r.email }));
}

/**
 * Returns true when Brevo says this contact is blacklisted (unsubscribed).
 * Fails open: unknown contact or any lookup error returns false.
 */
export async function isBrevoBlacklisted(
  email: string,
  opts: { apiKey?: string; lovableApiKey?: string; fetchImpl?: typeof fetch } = {},
): Promise<boolean> {
  const apiKey = opts.apiKey ?? env('BREVO_API_KEY');
  const lovableApiKey = opts.lovableApiKey ?? env('LOVABLE_API_KEY');
  const doFetch = opts.fetchImpl ?? vendorFetch;
  if (!apiKey || !lovableApiKey) return false;
  try {
    const res = await doFetch(`${BREVO_CONTACT_URL}/${encodeURIComponent(email)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${lovableApiKey}`,
        'X-Connection-Api-Key': apiKey,
        accept: 'application/json',
      },
    });
    if (res.status === 404) return false;
    if (!res.ok) {
      console.warn('[brevo] blacklist lookup failed, sending anyway', res.status);
      return false;
    }
    const json = (await res.json().catch(() => ({}))) as { emailBlacklisted?: boolean };
    return json?.emailBlacklisted === true;
  } catch (e) {
    console.warn('[brevo] blacklist lookup error, sending anyway', (e as Error).message);
    return false;
  }
}

export async function sendBrevoEmail(
  opts: SendBrevoEmailOptions,
): Promise<SendBrevoEmailResult> {
  if (!opts.idempotencyKey) return sendBrevoEmailUnclaimed(opts);
  const url = env('SUPABASE_URL'); const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const recipients = normalizeRecipients(opts.to);
  if (!url || !serviceKey || recipients.length !== 1) return { sent: false, reason: 'delivery_tracking_error' };
  const recipient = recipients[0];
  if (!recipient) return { sent: false, reason: 'no_recipient' };
  const result = await deliverEmailOnce(restEmailDeliveryStore(url, serviceKey, opts.fetchImpl ?? vendorFetch), opts.idempotencyKey, recipient.email,
    (token) => sendBrevoEmailUnclaimed({ ...opts, providerIdempotencyKey: token }));
  if (result.reason === 'delivery_pending' || result.reason === 'delivery_tracking_error') {
    await logIntegrationEvent({ source: 'internal', event: `email.delivery_reconcile:${opts.label ?? 'brevo'}`, status: 'error', error_message: result.reason });
    await holdForDigest('admin_email', 'Email delivery needs receipt verification', `email-delivery:${opts.label ?? 'brevo'}`);
  }
  return result as SendBrevoEmailResult;
}

async function sendBrevoEmailUnclaimed(
  opts: SendBrevoEmailOptions,
): Promise<SendBrevoEmailResult> {
  const doFetch = opts.fetchImpl ?? vendorFetch;
  const apiKey = opts.apiKey ?? env('BREVO_API_KEY');
  const lovableKey = opts.lovableApiKey ?? env('LOVABLE_API_KEY');
  const label = opts.label ?? 'brevo';

  let recipients = normalizeRecipients(opts.to);
  if (!opts.adminChannel && recipients.some(r => testAddress(r.email))) return {sent:false,reason:'test_contact'};
  if (unfilledTokens((opts.htmlContent ?? '')+(opts.subject ?? '')).length && !opts.templateId) return {sent:false,reason:'unfilled_placeholder'};
  if (recipients.length === 0) return { sent: false, reason: 'no_recipient' };

  // Recheck persisted test status at the final transport, not only in producers.
  const contactUrl=env('SUPABASE_URL'), contactKey=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!opts.adminChannel && contactUrl && contactKey) {
    for(const r of recipients) {
      try {
        const response=await doFetch(`${contactUrl}/rest/v1/contacts?select=is_test&email=ilike.${encodeURIComponent(r.email)}`,{headers:{apikey:contactKey,Authorization:`Bearer ${contactKey}`}});
        if(!response.ok) return {sent:false,reason:'delivery_tracking_error'};
        const contacts=await response.json();
        if(!Array.isArray(contacts)) return {sent:false,reason:'delivery_tracking_error'};
        if(contacts.some(c=>c.is_test)) return {sent:false,reason:'test_contact'};
      } catch {return {sent:false,reason:'delivery_tracking_error'};}
    }
  }

  if (opts.templateId === 16 || opts.templateId === 59) {
    const backendUrl = env('SUPABASE_URL');
    const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!backendUrl || !serviceKey || recipients.length !== 1) return { sent: false, reason: 'no_card_expiry' };
    const recipient = recipients[0];
    if (!recipient) return { sent: false, reason: 'no_recipient' };
    const expiry = await savedCardExpiry(recipient.email, backendUrl, serviceKey, doFetch);
    if (!expiry) return { sent: false, reason: 'no_card_expiry' };
    opts = { ...opts, params: { ...opts.params, ...expiry } };
  }

  // Owner inbox: two digests a day plus urgent alerts only (Part E). Routine
  // mail to the owner becomes a digest line instead of an email.
  const purpose = opts.messagePurpose ?? (opts.adminChannel || isOwnerEmail(opts.htmlContent ?? '') || /^(admin|owner|kpi)[-_:]/i.test(label) ? 'admin_alert' : 'customer_transactional');
  if (adminDigestHeld(purpose, recipients.some((r) => OWNER_EMAILS.has(r.email.trim().toLowerCase())), opts.adminChannel)) {
    const others = recipients.filter((r) => !OWNER_EMAILS.has(r.email.trim().toLowerCase()));
    await holdForDigest('admin_email', opts.subject ?? `Template ${opts.templateId ?? ''}`.trim(), label);
    if (!others.length) return { sent: true, heldForDigest: true, messageId: null };
    recipients = others;
  }
  if (!apiKey) {
    console.warn(`[${label}] BREVO_API_KEY missing — not sending`);
    return { sent: false, reason: 'no_api_key' };
  }
  if (!lovableKey) {
    console.warn(`[${label}] LOVABLE_API_KEY missing — not sending`);
    return { sent: false, reason: 'no_api_key' };
  }

  const blocked: string[] = [];
  if (opts.marketing) {
    const keep: BrevoRecipient[] = [];
    for (const r of recipients) {
      if (await isBrevoBlacklisted(r.email, { apiKey, lovableApiKey: lovableKey, fetchImpl: doFetch })) {
        blocked.push(r.email);
      } else {
        keep.push(r);
      }
    }
    if (keep.length === 0) {
      console.info(`[${label}] suppressed marketing send — contact blacklisted in Brevo`, {
        blocked: blocked.length,
      });
      return { sent: false, reason: 'blacklisted', blockedRecipients: blocked };
    }
    recipients = keep;
  }

  const body: Record<string, unknown> = { to: recipients, headers: { idempotencyKey: opts.providerIdempotencyKey ?? crypto.randomUUID() } };
  if (opts.templateId) body.templateId = Number(opts.templateId);
  if (opts.params) body.params = opts.params;
  if (opts.subject) body.subject = opts.subject;
  // Every code-generated email gets the complete Tidy shell. Template-driven
  // sends remain untouched because their design lives in the provider template.
  if (opts.htmlContent) {
    const ownerOnly = recipients.every((r) => OWNER_EMAILS.has(r.email.trim().toLowerCase()));
    body.htmlContent = (ownerOnly && opts.adminChannel && isOwnerEmail(opts.htmlContent))
      ? opts.htmlContent : ensureTidyEmailBranding(opts.htmlContent, opts.subject);
  }
  body.sender = opts.sender ?? DEFAULT_SENDER;
  if (opts.tags?.length) body.tags = opts.tags;
  if (opts.attachment?.length) body.attachment = opts.attachment;
  if (opts.scheduledAt && new Date(opts.scheduledAt).getTime() > Date.now() + 60_000) body.scheduledAt = opts.scheduledAt;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    accept: 'application/json',
    Authorization: `Bearer ${lovableKey}`,
    'X-Connection-Api-Key': apiKey,
  };

  // Hosted templates are checked immediately before every send. If someone
  // changes one in Brevo, Tidy repairs it first; if repair fails, the email is
  // blocked rather than sending dark, plain, or with the wrong logo.
  if (opts.templateId) {
    try {
      const templateResponse = await doFetch(`${BREVO_TEMPLATE_URL}/${Number(opts.templateId)}`, {
        method: 'GET', headers,
      });
      if (!templateResponse.ok) {
        console.error(`[${label}] template branding check failed`, templateResponse.status);
        return { sent: false, reason: 'branding_error', status: templateResponse.status, blockedRecipients: blocked };
      }
      const template = await templateResponse.json() as { subject?: string; name?: string; htmlContent?: string; isActive?: boolean };
      // Brevo answers 201 for a disabled template and then drops the email, so it would look sent.
      if (template.isActive === false && isExpansionDesigned(template.htmlContent ?? '')) return { sent: false, reason: 'template_inactive', blockedRecipients: blocked };
      const branded = brandHostedTemplate(
        template.htmlContent ?? '',
        template.subject ?? template.name ?? opts.subject ?? 'A Tidy update',
      );
      if (branded.changed) {
        const repairResponse = await doFetch(`${BREVO_TEMPLATE_URL}/${Number(opts.templateId)}`, {
          method: 'PUT', headers, body: JSON.stringify({ htmlContent: branded.html }),
        });
        if (!repairResponse.ok || !isTidyEmailCompliant(branded.html)) {
          console.error(`[${label}] template branding repair failed`, repairResponse.status);
          return { sent: false, reason: 'branding_error', status: repairResponse.status, blockedRecipients: blocked };
        }
      }
    } catch (e) {
      console.error(`[${label}] template branding guard error`, (e as Error).message);
      return { sent: false, reason: 'branding_error', blockedRecipients: blocked };
    }
  }

  let res: Response;
  const started = Date.now();
  try {
    let attempt = 0;
    while (true) {
      attempt += 1;
      res = await doFetch(BREVO_GATEWAY_URL, { method: 'POST', headers, body: JSON.stringify(body) });
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= MAX_ATTEMPTS) break;
      const retryAfter = Number(res.headers.get('retry-after') ?? '0');
      const waitMs = retryAfter > 0 ? Math.min(retryAfter * 1000, 5000) : 250 * (2 ** (attempt - 1));
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  } catch (e) {
    console.error(`[${label}] brevo network error`, (e as Error).message);
    await logIntegrationEvent({
      source: 'brevo', event: `email.send:${label}`, status: 'error',
      latency_ms: Date.now() - started, error_message: (e as Error).message,
    });
    return { sent: false, reason: 'network_error', blockedRecipients: blocked };
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    // Brevo's duplicate_parameter means the first request was accepted, but
    // is not a delivery receipt. Keep uncertain until its real ID is read back.
    if (text.includes('duplicate_parameter') && /idempoten/i.test(text)) return { sent: false, reason: 'provider_duplicate', status: res.status };
    console.error(`[${label}] brevo send failed`, res.status, text.slice(0, 500));
    await logIntegrationEvent({
      source: 'brevo', event: `email.send:${label}`, status: 'error',
      latency_ms: Date.now() - started, error_message: `HTTP ${res.status}: ${text.slice(0, 300)}`,
    });
    return { sent: false, reason: 'http_error', status: res.status, blockedRecipients: blocked };
  }
  await logIntegrationEvent({
    source: 'brevo', event: `email.send:${label}`, status: 'success',
    latency_ms: Date.now() - started,
  });
  const json = (await res.json().catch(() => ({}))) as { messageId?: string };
  return {
    sent: true,
    status: res.status,
    messageId: json?.messageId ?? null,
    blockedRecipients: blocked,
  };
}

/**
 * Phase 4: a transport failure that nobody can see is worse than a crash.
 * sendBrevoEmail() returns { sent: false } — which every historical caller
 * ignored — so use this variant wherever a failure must reach a catch block,
 * suppress a dedupe latch, or fail the request.
 *
 * A recipient suppressed by the Brevo unsubscribe list is NOT an error: it
 * returns { sent: false, reason: 'blacklisted' } without throwing.
 */
export class BrevoSendError extends Error {
  readonly reason: SendBrevoEmailResult['reason'];
  readonly status?: number;
  constructor(result: SendBrevoEmailResult, label = 'brevo') {
    super(`[${label}] brevo send failed: ${result.reason}${result.status ? ` (HTTP ${result.status})` : ''}`);
    this.name = 'BrevoSendError';
    this.reason = result.reason;
    this.status = result.status;
  }
}

export async function sendBrevoEmailOrThrow(
  opts: SendBrevoEmailOptions,
): Promise<SendBrevoEmailResult> {
  const result = await sendBrevoEmail(opts);
  if (!result.sent && result.reason !== 'blacklisted' && result.reason !== 'no_card_expiry') {
    throw new BrevoSendError(result, opts.label ?? 'brevo');
  }
  return result;
}

