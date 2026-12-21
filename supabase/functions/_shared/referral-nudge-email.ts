import { referralEmailShare } from './referral-email-share.ts';
// Day-3 / day-10 Give $50 / Get $50 follow-up email (pure, so it is unit-tested).
import { tidyEmailShell } from './email-brand.ts';
import { NUDGE_LINE, SHARE_SEND, SHARE_TITLE, referralPath, referralUrl, shareMessage, whatsappShareHref } from './referral-share.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));

export function referralNudgeEmail(lang: 'en' | 'es', first: string, code: string) {
  const url = referralUrl(code);
  const quoted = esc(shareMessage(lang, '\u0001')).replace('\u0001', `<a href="${url}">${referralPath(code)}</a>`);
  return {
    subject: NUDGE_LINE[lang].slice(0, NUDGE_LINE[lang].indexOf('?') + 1),
    html: tidyEmailShell({ member: true, lang,
      heading: SHARE_TITLE[lang], eyebrow: lang === 'es' ? 'Tu reserva fundadora' : 'Founding homes',
      bodyHtml: `<p>${lang === 'es' ? 'Hola' : 'Hi'} ${esc(first)},</p><p>${esc(NUDGE_LINE[lang])}</p><p>${SHARE_SEND[lang]}<br>&ldquo;${quoted}&rdquo;</p>${referralEmailShare(code,lang)}`,
      ctaUrl: whatsappShareHref(shareMessage(lang, url)), ctaLabel: lang === 'es' ? 'Enviar por WhatsApp' : 'Send on WhatsApp',
    }),
  };
}
