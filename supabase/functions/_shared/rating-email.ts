import { referralEmailShare } from './referral-email-share.ts';
// The "How was your visit?" email: five tappable stars, each a link that records the rating in one tap.
// Links carry the visit's private rating token (/rate?v=<token>&s=1..5); the page records it once and
// shows Google to every rating, with the fix request added for 1–3 stars.
import { tidyEmailShell, TIDY_SITE } from './email-brand.ts';
import { EMAIL_ASSET_BASE } from './email-v2-layout.ts';

export type RatingLang = 'en' | 'es';
export const RATING_LINE: Record<RatingLang, string> = {
  en: "Something not right? Tell us within 48 hours and we'll send your Tidy Pro back, free.",
  es: '¿Algo no quedó bien? Avísanos dentro de 48 horas y enviamos a tu Pro de Tidy de vuelta, gratis.',
};
export const rateStarUrl = (token: string, stars: number): string => `${TIDY_SITE}/rate?v=${encodeURIComponent(token)}&s=${stars}`;
const starAlt = (n: number, es: boolean) => es ? `${n} ${n === 1 ? 'estrella' : 'estrellas'}` : `${n} ${n === 1 ? 'star' : 'stars'}`;

/** Five star images in one row; an image keeps its colors in any mail app's dark mode. */
export function ratingStars(token: string, lang: RatingLang): string {
  const es = lang === 'es';
  const cells = [1, 2, 3, 4, 5].map((n) => `<td align="center" style="padding:0 3px"><a data-tidy-star="${n}" href="${rateStarUrl(token, n)}" style="text-decoration:none"><img src="${EMAIL_ASSET_BASE}star-${n}-20261212.png" width="52" height="64" alt="${starAlt(n, es)}" style="display:block;width:52px;height:64px;border:0"></a></td>`).join('');
  return `<table data-tidy-stars="1" role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:20px auto 0"><tr>${cells}</tr></table>`;
}

export function ratingEmail(o: { first?: string | null; token: string; lang: RatingLang; service?: string | null; referralCode?: string | null }): { subject: string; html: string } {
  const es = o.lang === 'es', first = (o.first ?? '').trim();
  const lawn = o.service === 'lawn';
  const html = tidyEmailShell({ member: true, lang:o.lang,
    heading: es ? '¿Cómo te fue la visita?' : 'How was your visit?',
    eyebrow: es ? 'Tu visita' : 'Your visit',
    previewText: es ? 'Toca una estrella para calificarla.' : 'Tap a star to rate it.',
    bodyHtml: `<p style="margin:0">${es
      ? `${first ? `Hola ${first}, tu` : 'Tu'} Pro acaba de terminar la visita de hoy. Toca una estrella para calificarla.`
      : `${first ? `Hi ${first}, your` : 'Your'} Pro just finished today's visit. Tap a star to rate it.`}</p>
      ${ratingStars(o.token, o.lang)}
      <p style="margin:20px 0 0;font-size:14px">${RATING_LINE[o.lang]}</p>${referralEmailShare(o.referralCode ?? '', o.lang)}`,
    artTopic: `how was your visit${lawn ? ' lawn' : ''}`,
  });
  return { subject: es ? '¿Cómo te fue con tu visita de Tidy?' : 'How was your Tidy visit?', html };
}
