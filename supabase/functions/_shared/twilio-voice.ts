import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// Forwarding to the live answering service is config-driven (FORWARD_ENABLED / FORWARD_TO_NUMBER env).
export const DEFAULT_FORWARD_TO = '+18002536492';
export const DIAL_TIMEOUT_SECONDS = 25;
export function forwardConfig(env: (k: string) => string | undefined) {
  const enabled = (env('FORWARD_ENABLED') ?? 'true').trim().toLowerCase() !== 'false';
  const to = (env('FORWARD_TO_NUMBER') ?? '').trim() || DEFAULT_FORWARD_TO;
  return { enabled: enabled && /^\+\d{8,15}$/.test(to), to };
}
/** Dial outcomes that mean nobody picked up, so the caller gets voicemail. */
export const DIAL_FALLBACK_STATUSES = ['no-answer', 'busy', 'failed', 'canceled'];

/** Under this many seconds connected, a call counts as missed. */
export const MISSED_CALL_MAX_SECONDS = 10;
/** Why a forwarded call counts as missed, or null when it was a real conversation. */
export function missedCallReason(dialCallStatus?: string, dialCallDuration?: string): string | null {
  const status = String(dialCallStatus ?? '').toLowerCase();
  if (DIAL_FALLBACK_STATUSES.includes(status)) return status;
  const seconds = Number(dialCallDuration);
  if ((status === 'completed' || status === 'answered') && Number.isFinite(seconds) && dialCallDuration !== undefined && dialCallDuration !== '' && seconds < MISSED_CALL_MAX_SECONDS) return 'under_10_seconds';
  return null;
}

const TODAY_EN = 'Thank you for calling Tidy Home Concierge. We\'re with other members right now. Leave your name, number and ZIP code after the tone and we\'ll text you your next steps. You can also see your price and book anytime at join tidy dot co.';
const TODAY_ES = 'Gracias por llamar a Tidy Home Concierge. Estamos atendiendo a otros miembros en este momento. Deja tu nombre, número y código postal después del tono y te enviaremos un texto con los próximos pasos. También puedes ver tu precio y reservar en cualquier momento en join tidy punto co.';
const NEXT_DAY_EN = 'Thank you for calling Tidy Home Concierge. Our member team is away right now. Leave your name, number and ZIP code after the tone and we\'ll text you your next steps. You can also see your price and book anytime at join tidy dot co.';
const NEXT_DAY_ES = 'Gracias por llamar a Tidy Home Concierge. Nuestro equipo no está disponible en este momento. Deja tu nombre, número y código postal después del tono y te enviaremos un texto con los próximos pasos. También puedes ver tu precio y reservar en cualquier momento en join tidy punto co.';

export type VoicePeriod = 'today' | 'next_business_day';

export function voicePeriod(now = new Date()): VoicePeriod {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', hour12: false,
  }).formatToParts(now).map((part) => [part.type, part.value]));
  const hour = Number(parts.hour) % 24;
  const businessDay = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].includes(parts.weekday ?? '');
  return businessDay && hour >= 8 && hour < 18 ? 'today' : 'next_business_day';
}

const escapeXml = (value: string) => value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);

const XML = '<?xml version="1.0" encoding="UTF-8"?>';

/** Bilingual greeting + recording (the voicemail fallback). */
export function voicemailTwiml(args: { voiceUrl: string; now?: Date }): string {
  const [english, spanish] = voicePeriod(args.now) === 'today' ? [TODAY_EN, TODAY_ES] : [NEXT_DAY_EN, NEXT_DAY_ES];
  const recordingCallback = `${args.voiceUrl}?handler=recording`;
  const transcribeCallback = `${args.voiceUrl}?handler=transcribe`;
  return `${XML}<Response><Say voice="Polly.Joanna">${escapeXml(english)}</Say><Say voice="Polly.Lupe" language="es-US">${escapeXml(spanish)}</Say><Record maxLength="120" playBeep="true" transcribe="true" recordingStatusCallback="${escapeXml(recordingCallback)}" recordingStatusCallbackMethod="POST" recordingStatusCallbackEvent="completed" transcribeCallback="${escapeXml(transcribeCallback)}" transcribeCallbackMethod="POST"/></Response>`;
}

/** Inbound call: forward to the answering service; the Dial action decides on voicemail. */
export function voiceTwiml(args: {
  forwardTo: string;
  forwardEnabled: boolean;
  caller?: string;
  voiceUrl: string;
  now?: Date;
}): string {
  if (!args.forwardEnabled) return voicemailTwiml(args);
  const callerId = /^\+?\d{8,15}$/.test(args.caller ?? '') ? ` callerId="${escapeXml(args.caller!)}"` : '';
  const action = `${args.voiceUrl}?handler=dial_status`;
  return `${XML}<Response><Dial timeout="${DIAL_TIMEOUT_SECONDS}"${callerId} action="${escapeXml(action)}" method="POST">${escapeXml(args.forwardTo)}</Dial></Response>`;
}

/** Dial action callback: hang up after an answered call, otherwise voicemail. */
export function dialStatusTwiml(args: { dialCallStatus?: string; voiceUrl: string; now?: Date }): string {
  const status = String(args.dialCallStatus ?? '').toLowerCase();
  if (status === 'completed' || status === 'answered') return `${XML}<Response><Hangup/></Response>`;
  return voicemailTwiml(args);
}

export function validateTwilioSignature(
  authToken: string,
  signature: string,
  url: string,
  params: Record<string, string>,
): boolean {
  if (!authToken || !signature) return false;
  const data = url + Object.keys(params).sort().map((key) => key + params[key]).join('');
  const expected = createHmac('sha1', authToken).update(data).digest('base64');
  // Hash both strings to fixed-length buffers; Deno does not provide Node's global Buffer.
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(signature), digest(expected));
}
