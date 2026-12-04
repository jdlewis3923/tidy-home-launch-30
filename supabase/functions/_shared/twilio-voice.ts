import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const WEEKEND_CUTOFF_ISO = '2026-12-07T13:00:00.000Z'; // Monday Dec 7, 8:00 AM America/New_York.
// Single switch for the optional first ring. Voicemail is the default while hangers are on doors.
export const RING_FIRST = false;

const WEEKEND_EN = 'Thank you for calling Tidy Home Concierge. Our member team is away this weekend and back Monday at 8 A M. You can reserve your founding home anytime at join tidy dot co. Or leave your name, number and ZIP code after the tone, and we\'ll call you Monday.';
const WEEKEND_ES = 'Gracias por llamar a Tidy Home Concierge. Nuestro equipo regresa el lunes a las 8 de la mañana. Deje su nombre, número y código postal después del tono y le llamaremos el lunes.';
const TODAY_EN = 'Thank you for calling Tidy Home Concierge. We\'re with other members right now. Leave your name, number and ZIP code after the tone and we\'ll call you back today. You can also reserve anytime at join tidy dot co.';
const TODAY_ES = 'Gracias por llamar a Tidy Home Concierge. Estamos atendiendo a otros miembros en este momento. Deje su nombre, número y código postal después del tono y le llamaremos hoy. También puede reservar en cualquier momento en join tidy punto co.';
const NEXT_DAY_EN = 'Thank you for calling Tidy Home Concierge. Our member team is away right now. Leave your name, number and ZIP code after the tone and we\'ll call you back the next business day. You can also reserve anytime at join tidy dot co.';
const NEXT_DAY_ES = 'Gracias por llamar a Tidy Home Concierge. Nuestro equipo no está disponible en este momento. Deje su nombre, número y código postal después del tono y le llamaremos el siguiente día laborable. También puede reservar en cualquier momento en join tidy punto co.';

export type VoicePeriod = 'founding_weekend' | 'today' | 'next_business_day';

export function voicePeriod(now = new Date()): VoicePeriod {
  if (now.getTime() < Date.parse(WEEKEND_CUTOFF_ISO)) return 'founding_weekend';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', hour12: false,
  }).formatToParts(now).map((part) => [part.type, part.value]));
  const hour = Number(parts.hour) % 24;
  const businessDay = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].includes(parts.weekday ?? '');
  return businessDay && hour >= 8 && hour < 18 ? 'today' : 'next_business_day';
}

const escapeXml = (value: string) => value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function voiceTwiml(args: {
  forwardTo: string;
  caller?: string;
  voiceUrl: string;
  now?: Date;
  ringFirst?: boolean;
}): string {
  const period = voicePeriod(args.now);
  const [english, spanish] = period === 'founding_weekend'
    ? [WEEKEND_EN, WEEKEND_ES]
    : period === 'today' ? [TODAY_EN, TODAY_ES] : [NEXT_DAY_EN, NEXT_DAY_ES];
  const callerId = /^\+?\d{8,15}$/.test(args.caller ?? '') ? ` callerId="${escapeXml(args.caller!)}"` : '';
  const dial = (args.ringFirst ?? RING_FIRST)
    ? `<Dial timeout="25"${callerId}>${escapeXml(args.forwardTo)}</Dial>`
    : '';
  const recordingCallback = `${args.voiceUrl}?handler=recording`;
  const transcribeCallback = `${args.voiceUrl}?handler=transcribe`;
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${dial}<Say voice="Polly.Joanna">${escapeXml(english)}</Say><Say voice="Polly.Lupe" language="es-US">${escapeXml(spanish)}</Say><Record maxLength="120" playBeep="true" transcribe="true" recordingStatusCallback="${escapeXml(recordingCallback)}" recordingStatusCallbackMethod="POST" recordingStatusCallbackEvent="completed" transcribeCallback="${escapeXml(transcribeCallback)}" transcribeCallbackMethod="POST"/></Response>`;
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
