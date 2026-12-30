// Pure rules for the first reply to Meta form leads and Google LSA messages (tested in src/test/first-reply-rules.test.ts).
import { looksSpanish } from './gsm.ts';

export type Details = Record<string, unknown> & { pipeline?: Record<string, unknown> };
export type LeadRow = {
  id: string; first_name: string | null; last_name: string | null; phone: string; zip: string | null;
  source: string; lang: string | null; sms_consent: boolean; details: Details | null;
};

export const isTestLead = (l: Pick<LeadRow, 'first_name' | 'last_name' | 'details'>) =>
  l.details?.is_test === true || /\b(test|testing|prueba|qa|dummy)\b/i.test(`${l.first_name ?? ''} ${l.last_name ?? ''}`);

/** Why this Meta lead must not get a first text; null = may be texted. */
export function metaSkipReason(l: LeadRow, s: { smsStopped: boolean; alreadyMessaged: boolean; textedRecently: boolean }): string | null {
  const d = l.details ?? {}, p = d.pipeline ?? {};
  if (l.source !== 'meta_lead_form') return 'not_meta_lead';
  if (isTestLead(l)) return 'is_test';
  if (!/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(l.phone ?? '')) return 'no_valid_phone';
  if (s.smsStopped || p.status === 'opted_out') return 'opted_out';
  if (!(d.contact_choice === 'text' || d.text_consent === true || l.sms_consent === true)) return 'no_text_permission';
  if (s.alreadyMessaged || p.last_contact_at) return 'already_contacted';
  if (s.textedRecently) return 'texted_last_30_min';
  return null;
}

/** The form answers as the customer's own opening message, in their language. */
export function metaFirstTurn(l: LeadRow): string {
  const d = l.details ?? {}, es = l.lang === 'es';
  const size = [d.size, d.home_size, d.size_answer, d.bedrooms && `${d.bedrooms} ${es ? 'cuartos' : 'bedrooms'}`, d.bathrooms && `${d.bathrooms} ${es ? 'baños' : 'bathrooms'}`].filter(Boolean).join(', ');
  const zip = l.zip || String(d.zip_answer ?? '');
  return es
    ? `Formulario de Meta. Me llamo ${l.first_name ?? ''}. Quiero mi precio. Servicio: ${d.services_answer || 'no indicado'}. ZIP: ${zip || 'no indicado'}. Tamaño: ${size || 'no indicado'}. Idioma: español.`
    : `Meta form. My name is ${l.first_name ?? ''}. I would like my price. Service: ${d.services_answer || 'not given'}. ZIP: ${zip || 'not given'}. Size: ${size || 'not given'}. Language: English.`;
}

/** "Name <4998599334-abc@...>" -> "lsa:4998599334" (how existing LSA leads are stored); null when there is no number. */
export function lsaPhone(from: string): string | null {
  const local = (from.match(/<([^>]+)>/)?.[1] ?? from).split('@')[0];
  const run = (local.match(/\d{6,}/g) ?? [])[0];
  return run ? `lsa:${run}` : null;
}

/** The newest message only: quoted history and earlier replies are cut off. */
export function latestText(body: string): string {
  const out: string[] = [];
  for (const line of body.replace(/\r/g, '').split('\n')) {
    if (/^\s*(On .+wrote:|El .+escribi[oó]:|-{2,}\s*(Original|Forwarded) message)/i.test(line)) break;
    if (!/^\s*>/.test(line)) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 4000);
}

export const zipIn = (text: string): string | null =>
  text.match(/\bzip(?:\s*code)?\s*[:#-]?\s*(\d{5})\b/i)?.[1] ?? text.match(/\b3[2-4]\d{3}\b/)?.[0] ?? null;

export const langOf = (text: string): 'en' | 'es' =>
  looksSpanish(text) || /[¿¡ñ]|\b(hola|gracias|necesito|quiero|cu[aá]nto|limpieza|grama)\b/i.test(text) ? 'es' : 'en';

/** Tidy already answered this message: any Tidy contact at or after the time the customer wrote. */
export function alreadyReplied(receivedAt: string, lastTidyAt: Array<string | null | undefined>): boolean {
  const got = Date.parse(receivedAt);
  return lastTidyAt.some((t) => !!t && Date.parse(t) >= got);
}

/** What the reader decided the message is -> why Tidy must not answer automatically (null = answer). */
export function lsaHold(kind: string, pipelineStatus: unknown, optOut: boolean): string | null {
  if (optOut || pipelineStatus === 'opted_out') return 'opted_out';
  if (['booked', 'declined', 'lost'].includes(String(pipelineStatus))) return String(pipelineStatus);
  return kind === 'sales' ? null : kind;
}

/** LSA answers go back inside the Google thread, so the reply must not say Tidy will text. */
export const forThread = (s: string) => s
  .replace(/\b(we'll|we will) text you\b/gi, "$1 send you")
  .replace(/\btext you\b/gi, 'message you')
  .replace(/\s*(right )?here by text\b/gi, ' right here')
  .replace(/\s*\bpor (mensaje de )?texto\b/gi, ' por aquí');

export const grama = (s: string) => s.replace(/\bjard[ií]n\b/gi, 'grama').replace(/\bc[eé]sped\b/gi, 'grama');

export const mentionsFounding = (s: string) => /\$50\b|\bfounding\b|\bfundador/i.test(s);

/** Owner rule: a first text with no home size offers the ranges to pick from. Adds them when the draft left them out. */
export function withSizeRanges(reply: string, es: boolean): string {
  if (/2,?200/.test(reply) && /3,?200/.test(reply)) return reply;
  const core = reply.replace(/\s*[—–-]\s*Tidy Customer Care\s*$/, '').trimEnd();
  return `${core}\n\n${es
    ? 'Puedes elegir el rango más cercano: menos de 1,400 sq ft, 1,400-2,200, 2,200-3,200, 3,200-4,800 o más grande. Un estimado está perfecto.'
    : 'You can pick the closest range: under 1,400 sq ft, 1,400-2,200, 2,200-3,200, 3,200-4,800 or larger. An estimate is perfectly fine.'}`;
}
