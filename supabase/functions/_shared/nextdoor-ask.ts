// Nextdoor share: the block in the reservation confirmation email and the ask after a 4–5 star visit.
// Everything here is shown or sent only while the `nextdoor_referral` switch is live (feature_enabled).
// The $50 comes from a neighbor joining with the link, never from the recommendation itself.
// deno-lint-ignore-file no-explicit-any
import { tidyEmailShell } from './email-brand.ts';
import { NEXTDOOR, NEXTDOOR_SWITCH, RECOMMEND_ASK, asksRecommend, nextdoorPost, nextdoorShareHref, recommendSms, referralPath, referralUrl, type ShareLang } from './referral-share.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
const FONT = 'Montserrat,Arial,sans-serif';

export async function nextdoorOn(admin: any): Promise<boolean> {
  const { data, error } = await admin.rpc('feature_enabled', { _key: NEXTDOOR_SWITCH });
  return !error && data === true;
}

/** Navy card with the share button and the personal link; the same card in light and dark mail apps. */
export function nextdoorEmailBlock(code: string, lang: ShareLang, kind: 'reserved' | 'member' = 'reserved', headline: string = NEXTDOOR.headline[lang], line: string = NEXTDOOR.line[lang]) {
  const url = referralUrl(code);
  const share = nextdoorShareHref(nextdoorPost(lang, url, kind));
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0B1F3A" style="margin:18px 0 0;background:#0B1F3A;border-radius:14px"><tr><td style="padding:20px 20px 18px">
<div style="font:800 19px/1.25 ${FONT};color:#FFFFFF">${esc(headline)}</div>
<div style="margin:8px 0 0;font:500 14px/1.5 ${FONT};color:#DCE6F5">${esc(line)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 0"><tr><td align="center" bgcolor="#F5C400" style="background:#F5C400;border-radius:10px"><a href="${esc(share)}" style="display:block;padding:14px 18px;font:800 15px ${FONT};color:#06122A;text-decoration:none">${NEXTDOOR.share[lang]}</a></td></tr></table>
<div style="margin:12px 0 0;font:600 13px/1.4 ${FONT};color:#DCE6F5">${lang === 'es' ? 'Tu enlace' : 'Your link'}: <a href="${url}" style="color:#FBD24A;text-decoration:underline">${referralPath(code)}</a></div>
</td></tr></table>`;
}

/** Email after a 4–5 star rating. */
export function recommendAskEmail(lang: ShareLang, first: string, code: string) {
  const es = lang === 'es';
  const ask = RECOMMEND_ASK[lang];
  const cut = ask.indexOf('!') + 1;
  return {
    subject: es ? '¿Recomendarías Tidy en Nextdoor?' : 'Would you recommend Tidy on Nextdoor?',
    html: tidyEmailShell({
      heading: ask.slice(0, cut), eyebrow: es ? 'Tu visita' : 'Your visit',
      previewText: ask.slice(cut).trim(),
      bodyHtml: `<p>${es ? 'Hola' : 'Hi'} ${esc(first)},</p>${nextdoorEmailBlock(code, lang, 'member', es ? '¿Recomendarías Tidy en Nextdoor?' : 'Would you recommend Tidy on Nextdoor?', ask.slice(ask.indexOf('?') + 1).trim())}`,
      artTopic: 'your visit',
    }),
  };
}

export { asksRecommend, recommendSms };
