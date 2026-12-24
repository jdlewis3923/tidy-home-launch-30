import { referralEmailShare } from './referral-email-share.ts';
// The "How was your visit?" email: five tappable stars, each a link that records the rating in one tap.
// Links carry the visit's private rating token (/rate?v=<token>&s=1..5); the page records it once and
// shows Google to every rating, with the fix request added for 1–3 stars.
import { renderV3 } from './email-v3-kinds.ts';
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
  void lawn; void first;
  // Owner V3 mockup 10 (Dec 22 2026): five star links, each one tap to /rate?v=…&s=N.
  const subject = es ? '¿Cómo te fue con tu visita de Tidy?' : 'How was your Tidy visit?';
  const html = renderV3('10', o.lang, { first: (o.first ?? '').trim() || undefined, rate_links: [1, 2, 3, 4, 5].map((n) => rateStarUrl(o.token, n)).join('|'), url: `${TIDY_SITE}/rate?v=${encodeURIComponent(o.token)}`, service: o.service ?? undefined, subject }).html;
  return { subject: es ? '¿Cómo te fue con tu visita de Tidy?' : 'How was your Tidy visit?', html };
}
