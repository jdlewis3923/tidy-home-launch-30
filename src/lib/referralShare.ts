// Mirrored byte-for-byte at supabase/functions/_shared/referral-share.ts (parity-tested).
// Referral program: the one share message, link and follow-up wording for the screen, email and texts.
export type ShareLang = 'en' | 'es';
/** Member profiles use eight-character codes; reservation codes retain TIDY-. */
export const REFERRAL_CODE_PATTERN = /^(?:TIDY-[A-Z0-9]{3,12}|[A-Z0-9]{8})$/i;

/** A reservation's personal link, without the scheme (texts) and with it (buttons, email). */
export const referralPath = (code: string) => `jointidy.co/r/${encodeURIComponent(code)}`;
export const referralUrl = (code: string) => `https://${referralPath(code)}`;

/** The pre-filled message a member sends to a neighbor. */
export const shareMessage = (lang: ShareLang, link: string) => lang === 'es'
  ? `Acabo de reservar mi Tidy como Hogar Fundador (casa, grama y carro en una sola membresía). Usa mi enlace y cada uno recibe $50: ${link}`
  : `I just booked my Tidy as a Founding Home (house, lawn and car care on one membership). Use my link and we each get $50: ${link}`;

/** Owner headline (Dec 21 2026) without its final period: callers end the sentence. */
export const SHARE_TITLE = { en: 'Give $50. Get $50, plus $10 every month they stay', es: 'Regala $50. Recibe $50, más $10 cada mes que se queden' } as const;
export const SHARE_SEND = { en: 'Send this to a neighbor:', es: 'Envía esto a un vecino:' } as const;
/** Day-3 and day-10 follow-up line. */
export const NUDGE_LINE = {
  en: "Know a neighbor who'd want this? Share your link, you each get $50.",
  es: '¿Conoces a un vecino que quiera esto? Comparte tu enlace, cada uno recibe $50.',
} as const;
/** Small line under the price on /founding. */
/** Owner, Dec 20 2026: the price step shows the founding credit the ads promise, not the referral line. */
export const FOUNDING_CREDIT = { en: 'Founding Home: $50 off your first month.', es: 'Hogar Fundador: $50 menos el primer mes.' } as const;
export const PRICE_STEP_LINE = { en: 'Reserving with a neighbor? You each get $50.', es: '¿Reservas con un vecino? Cada uno recibe $50.' } as const;

export const SHARE_CHANNELS = ['text', 'whatsapp', 'copy', 'nextdoor'] as const;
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

/** Nextdoor share after reserving: the confirmation screen block and the confirmation email card (owner brief, Dec 11). Shown only while this switch is live. */
export const NEXTDOOR_SWITCH = 'nextdoor_referral';
export const NEXTDOOR = {
  headline: { en: "Know a neighbor who'd love this?", es: '¿Conoces a un vecino a quien le encantaría?' },
  line: { en: 'Share Tidy on Nextdoor. When a neighbor joins with your link, you each get $50.', es: 'Comparte Tidy en Nextdoor. Cuando un vecino se une con tu enlace, cada uno recibe $50.' },
  share: { en: 'Share on Nextdoor', es: 'Compartir en Nextdoor' },
  copy: { en: 'Copy my link', es: 'Copiar mi enlace' },
  copied: { en: 'Link copied', es: 'Enlace copiado' },
  toast: { en: 'Copied — paste it in a new post', es: 'Copiado — pégalo en una publicación' },
} as const;
/** The ready-made neighborhood post: 'reserved' right after reserving, 'member' after a visit. */
export const nextdoorPost = (lang: ShareLang, link: string, kind: 'reserved' | 'member' = 'reserved') => lang === 'es'
  ? `${kind === 'member' ? 'Usamos Tidy' : 'Acabamos de reservar un lugar fundador con Tidy'} para limpieza del hogar y cuidado de la grama: tu Pro habitual de Tidy, visita tras visita y un reporte con fotos después de cada una. Los vecinos de Pinecrest, Kendall y Kendall West pueden ver su precio aquí: ${link}`
  : `${kind === 'member' ? 'We use Tidy' : 'We just reserved a founding spot with Tidy'} for house cleaning, lawn care and car care: a regular Tidy Pro, visit after visit, photo report after each one. Neighbors in Pinecrest, Kendall and Kendall West can see their price here: ${link}`;
/** Nextdoor's share page with the post pre-filled (their documented share link). */
export const nextdoorShareHref = (text: string) => `https://nextdoor.com/sharekit/?source=tidy&body=${encodeURIComponent(text)}`;

/** Post-visit ask: only after 4 or 5 stars, only while this switch is live. The $50 comes from a neighbor joining, never from the recommendation. */
export const RECOMMEND_SWITCH = 'recommend_ask';
export const RECOMMEND_ASK = {
  en: 'Glad it went well! Would you recommend Tidy on Nextdoor? Neighbors who join with your link get $50, and so do you.',
  es: '¡Qué bueno que todo salió bien! ¿Recomendarías Tidy en Nextdoor? Los vecinos que se unen con tu enlace reciben $50, y tú también.',
} as const;
/** The ask split for a headline and a line: ["Glad it went well!", "Would you recommend…"]. */
export const recommendParts = (lang: ShareLang): [string, string] => { const a = RECOMMEND_ASK[lang], cut = a.indexOf('!') + 1; return [a.slice(0, cut), a.slice(cut).trim()]; };
export const asksRecommend = (stars: number) => Number.isInteger(stars) && stars >= 4 && stars <= 5;
/** Follow-up text after a 4–5 star rating. English stays GSM-7. */
export const recommendSms = (lang: ShareLang, code: string) => lang === 'es'
  ? `Tidy: ${RECOMMEND_ASK.es} ${referralPath(code)} Responde STOP para cancelar.`
  : `Tidy: ${RECOMMEND_ASK.en} ${referralPath(code)} Reply STOP to opt out.`;
