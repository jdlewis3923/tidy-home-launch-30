import '../_shared/http.ts';
/**
 * twilio-voice — calls forward to the live answering service (FORWARD_TO_NUMBER,
 * FORWARD_ENABLED=false turns it off); unanswered/failed dials fall back to voicemail.
 *   Twilio webhook (form POST)   → <Dial> with action ?handler=dial_status.
 *   ?handler=dial_status         → signed; hangup if answered, else greeting + Record.
 *   ?handler=recording           → signed recording callback; creates one alert.
 *   ?handler=transcribe          → signed transcription callback; updates that alert.
 *   POST JSON {action:'setup'}   → admin only: points the Tidy number's voice URL here.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { vendorFetch } from '../_shared/http.ts';
import { dialStatusTwiml, forwardConfig, missedCallReason, validateTwilioSignature, voiceTwiml } from '../_shared/twilio-voice.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(URL_, KEY, { auth: { persistSession: false } });
const FORWARD = () => forwardConfig((k) => Deno.env.get(k));
const VOICE_URL = Deno.env.get('TWILIO_VOICE_URL') ?? `${URL_}/functions/v1/twilio-voice`;
const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TEST_CALL_SID = 'CA00000000000000000000000000000000';

/** Queues the missed-call text through the central outbox (quiet hours, one per number per day); never blocks the call. */
async function textBack(from: string, callSid: string, reason: string) {
  try {
    const { error } = await admin.rpc('missed_call_textback', { _from: from, _call_sid: callSid, _reason: reason });
    if (error) console.warn('[twilio-voice] missed-call text not queued', error.message);
  } catch (e) { console.warn('[twilio-voice] missed-call text failed', (e as Error).message); }
}

type VoicemailContext = {
  caller_number?: string;
  call_sid?: string;
  recording_sid?: string;
  recording_url?: string;
  recording_duration?: string;
  transcript?: string;
  transcription_status?: string;
  is_test?: boolean;
};

async function handleVoicemail(handler: string, params: Record<string, string>) {
  if (handler === 'recording' && params.RecordingStatus && params.RecordingStatus !== 'completed') {
    return jsonResponse({ ok: true, skipped: params.RecordingStatus });
  }
  const callSid = String(params.CallSid ?? '');
  if (!/^CA[A-Za-z0-9]{32}$/.test(callSid)) return jsonResponse({ error: 'valid CallSid required' }, 400);

  const dedupeKey = `voicemail:${callSid}`;
  const { data: existing, error: readError } = await admin.from('admin_alerts')
    .select('id,context').eq('dedupe_key', dedupeKey).maybeSingle();
  if (readError) return jsonResponse({ error: readError.message }, 500);
  const previous = (existing?.context ?? {}) as VoicemailContext;
  const caller = params.From || previous.caller_number || 'Unknown caller';
  const transcript = params.TranscriptionText?.trim() || previous.transcript || '';
  const recordingUrl = params.RecordingUrl || previous.recording_url || '';
  const context: VoicemailContext = {
    ...previous,
    caller_number: caller,
    call_sid: callSid,
    recording_sid: params.RecordingSid || previous.recording_sid,
    recording_url: recordingUrl,
    recording_duration: params.RecordingDuration || previous.recording_duration,
    transcript,
    transcription_status: params.TranscriptionStatus || previous.transcription_status,
    is_test: callSid === TEST_CALL_SID,
  };
  const body = [`Caller: ${caller}`, `Transcript: ${transcript || 'Pending'}`, `Recording: ${recordingUrl || 'Pending'}`].join('\n');
  const { data: alert, error } = await admin.from('admin_alerts').upsert({
    id: existing?.id,
    alert_type: 'voicemail',
    level: 'action',
    category: 'customer_health',
    tier: 'dashboard',
    title: `Voicemail from ${caller}`,
    body,
    context,
    action_label: 'Open voicemail',
    action_url: `/admin/inbox?voicemail=${callSid}`,
    dedupe_key: dedupeKey,
  }, { onConflict: 'dedupe_key' }).select('id').single();
  if (error) return jsonResponse({ error: error.message }, 500);

  // The dispatcher's voicemail mode sends email only. Its stable delivery key
  // prevents recording/transcription retries from producing a second email.
  const dispatch = await vendorFetch(`${URL_}/functions/v1/admin-alert-dispatch`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'voicemail', alert_id: alert.id }),
  });
  const delivery = await dispatch.json().catch(() => ({}));
  return jsonResponse({ ok: dispatch.ok, alert_id: alert.id, delivery }, dispatch.ok ? 200 : 502);
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const ct = req.headers.get('content-type') ?? '';

  if (ct.includes('application/json')) {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data: u } = await admin.auth.getUser(jwt);
    if (!u?.user) return jsonResponse({ error: 'unauthorized' }, 401);
    const { data: isAdmin } = await admin.rpc('has_role', { _user_id: u.user.id, _role: 'admin' });
    if (!isAdmin) return jsonResponse({ error: 'forbidden' }, 403);
    const tok = Deno.env.get('TWILIO_AUTH_TOKEN'); const from = Deno.env.get('TWILIO_FROM_NUMBER');
    const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
    if (!accountSid || !tok || !from) return jsonResponse({ error: 'twilio_not_configured' }, 500);
    const auth = 'Basic ' + btoa(`${accountSid}:${tok}`);
    const base = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}`;
    const list = await fetch(`${base}/IncomingPhoneNumbers.json?PhoneNumber=${encodeURIComponent(from)}`, { headers: { Authorization: auth } });
    const lj = await list.json().catch(() => ({}));
    const num = lj?.incoming_phone_numbers?.[0];
    if (!list.ok || !num) return jsonResponse({ error: 'number_not_found', status: list.status, details: lj }, 502);
    const upd = await fetch(`${base}/IncomingPhoneNumbers/${num.sid}.json`, {
      method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ VoiceUrl: VOICE_URL, VoiceMethod: 'POST' }),
    });
    const uj = await upd.json().catch(() => ({}));
    if (!upd.ok) return jsonResponse({ error: 'update_failed', status: upd.status, details: uj }, 502);
    return jsonResponse({ ok: true, voice_url: uj.voice_url, previous: num.voice_url ?? null, forward_to_last4: FORWARD().to.slice(-4), forward_enabled: FORWARD().enabled });
  }

  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const raw = await req.text();
  const params = Object.fromEntries(new URLSearchParams(raw).entries());
  const requestUrl = new URL(req.url);
  const handler = requestUrl.searchParams.get('handler');

  if (handler === 'recording' || handler === 'transcribe' || handler === 'dial_status') {
    const token = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
    const signature = req.headers.get('x-twilio-signature') ?? '';
    const signedUrl = `${VOICE_URL}${requestUrl.search}`;
    if (!validateTwilioSignature(token, signature, signedUrl, params)) {
      console.warn(`[twilio-voice] invalid ${handler} callback signature`);
      return new Response('invalid signature', { status: 403 });
    }
    if (handler === 'dial_status') {
      // Missed call (nobody answered, busy, failed, or connected for under 10 seconds): one text back per number per day.
      const missed = missedCallReason(params.DialCallStatus, params.DialCallDuration);
      if (missed) await textBack(String(params.From ?? ''), String(params.CallSid ?? ''), missed);
      return new Response(dialStatusTwiml({ dialCallStatus: params.DialCallStatus, voiceUrl: VOICE_URL }), {
        headers: { 'Content-Type': 'text/xml' },
      });
    }
    return handleVoicemail(handler, params);
  }

  const caller = String(params.From ?? '');
  // Forwarding off: every call goes straight to voicemail, so it counts as missed.
  if (!FORWARD().enabled) await textBack(caller, String(params.CallSid ?? ''), 'voicemail_only');
  return new Response(voiceTwiml({ forwardTo: FORWARD().to, forwardEnabled: FORWARD().enabled, caller, voiceUrl: VOICE_URL }), {
    headers: { 'Content-Type': 'text/xml' },
  });
});
