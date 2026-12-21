import { referralUrl, shareMessage, smsShareHref, whatsappShareHref, nextdoorShareHref, type ShareLang } from './referral-share.ts';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export const JOURNEY_REFERRAL = {en:'Give $50. Get $50, plus $10 every month they stay (up to 12 months).',es:'Regala $50. Recibe $50, más $10 cada mes que se queden (hasta 12 meses).'};
export function referralEmailShare(code:string,lang:ShareLang) {
 if(!code || !/^[A-Z0-9-]{3,64}$/i.test(code)) return '';
 const url=referralUrl(code), message=shareMessage(lang,url), es=lang==='es';
 const links=[[es?'Mensaje':'Text',smsShareHref(message)],['WhatsApp',whatsappShareHref(message)],['Nextdoor',nextdoorShareHref(message)],[es?'Copiar enlace':'Copy link',`${url}?share=1${es?'&lang=es':''}`]];
 return `<table data-tidy-share="1" role="presentation" width="100%" bgcolor="#0B1F3A" style="margin-top:20px;background:#0B1F3A"><tr><td style="padding:20px;color:#FFFFFF"><h2 style="color:#FFFFFF;font:800 21px Montserrat,Arial,sans-serif">${JOURNEY_REFERRAL[lang]}</h2><p>${es?'Tu amigo recibe $50 menos en su primer mes. Tú recibes $50 de crédito después de su primer mes pagado, más $10 al mes hasta 12 meses. Los créditos se aplican a tu membresía.':'Your friend gets $50 off their first month. You get $50 member credit after their first paid month, plus $10 a month for up to 12 months. Credits apply to your membership.'}</p>${links.map(([label,href])=>`<a href="${esc(href)}" style="display:inline-block;margin:4px;padding:10px 14px;background:#F5C518;color:#0B1F3A;font-weight:700;text-decoration:none">${label}</a>`).join('')}<p><a href="${esc(url)}" style="color:#FFFFFF">${esc(url)}</a></p></td></tr></table>`;
}
