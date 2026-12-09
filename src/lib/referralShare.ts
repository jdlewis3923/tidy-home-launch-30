// Mirrored byte-for-byte at supabase/functions/_shared/referral-share.ts (parity-tested).
// Give $50 / Get $50: the one share message, link and follow-up wording for the screen, email and texts.
export type ShareLang = 'en' | 'es';

/** A reservation's personal link, without the scheme (texts) and with it (buttons, email). */
export const referralPath = (code: string) => `jointidy.co/refer?ref=${code}`;
export const referralUrl = (code: string) => `https://${referralPath(code)}`;

/** The pre-filled message a member sends to a neighbor. */
export const shareMessage = (lang: ShareLang, link: string) => lang === 'es'
  ? `Acabo de reservar mi lugar fundador con Tidy (limpieza y grama en una membresía). Usa mi enlace y cada uno recibe $50: ${link}`
  : `I just reserved my founding spot with Tidy (house cleaning + lawn care on one membership). Use my link and we each get $50: ${link}`;

export const SHARE_TITLE = { en: 'Give $50, get $50', es: 'Da $50, recibe $50' } as const;
export const SHARE_SEND = { en: 'Send this to a neighbor:', es: 'Envía esto a un vecino:' } as const;
/** Day-3 and day-10 follow-up line. */
export const NUDGE_LINE = {
  en: "Know a neighbor who'd want this? Share your link, you each get $50.",
  es: '¿Conoces a un vecino que quiera esto? Comparte tu enlace, cada uno recibe $50.',
} as const;
/** Small line under the price on /founding. */
export const PRICE_STEP_LINE = { en: 'Reserving with a neighbor? You each get $50.', es: '¿Reservas con un vecino? Cada uno recibe $50.' } as const;

export const SHARE_CHANNELS = ['text', 'whatsapp', 'copy'] as const;
export type ShareChannel = typeof SHARE_CHANNELS[number];
/** One-tap links. `sms:?&body=` opens a new message on both iPhone and Android. */
export const smsShareHref = (text: string) => `sms:?&body=${encodeURIComponent(text)}`;
export const whatsappShareHref = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Which follow-up a reservation of this age is due: day 3 until day 10, then day 10. */
export function nudgeKind(createdAt: string | Date, now: Date = new Date()): 'd3' | 'd10' | null {
  const days = (now.getTime() - new Date(createdAt).getTime()) / 86_400_000;
  if (!Number.isFinite(days)) return null;
  return days >= 10 ? 'd10' : days >= 3 ? 'd3' : null;
}
/** Follow-up text to the member. English stays GSM-7. */
export const nudgeSms = (lang: ShareLang, code: string) => lang === 'es'
  ? `Tidy: ${NUDGE_LINE.es} ${referralPath(code)} Responde STOP para cancelar.`
  : `Tidy: ${NUDGE_LINE.en} ${referralPath(code)} Reply STOP to opt out.`;
