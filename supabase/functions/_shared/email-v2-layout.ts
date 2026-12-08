export interface EmailFrameOptions {lang:'en'|'es';logo:string;viewUrl:string;preview:string;heading:string;hero:{image:string;alt:string;brandEdit?:boolean};minimal?:boolean;introHtml:string;summaryHtml?:string;sectionsHtml?:string;ctaHtml?:string;footerContext?:string;fluidReservation?:boolean}
const icon=(name:string,size:number,style:string)=>`<img src="https://vcdhpsfuilrrrqfhfsjt.supabase.co/storage/v1/object/public/social-images/brand%2Femail%2Ficons-v2%2F${name}.png" width="${size}" height="${size}" alt="" style="${style}">`;
const escapeEmail=(s:string)=>s.split(/(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\})/g).map(part=>/^\{[{%]/.test(part)?part:part.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]??c))).join('');
export function emailV2Frame(o:EmailFrameOptions){const es=o.lang==='es',t=(en:string,sp:string)=>es?sp:en;return `<!doctype html>
<html lang="${o.lang}" data-tidy-designed="reservation-v2">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${escapeEmail(o.heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,500;0,700;0,800;1,800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light only}
body{margin:0;padding:0;background:#F1F4F9}
.f{font-family:'Montserrat',Arial,Helvetica,sans-serif}
@media (max-width:620px){
 .w{width:100%!important}
 .stack{display:block!important;width:100%!important;box-sizing:border-box}
 .pad{padding-left:20px!important;padding-right:20px!important}
 .h1{font-size:${o.fluidReservation?30:38}px!important}
 .pill{font-size:28px!important}
 .hide-m{display:none!important}
 .v2-content table{max-width:100%!important}
 .v2-content td{overflow-wrap:anywhere}
 .v2-content .mp{padding-left:0!important;padding-right:0!important}
 .v2-content td[width="25%"],.v2-content td[width="33%"],.v2-content td[width="50%"]{display:block!important;width:100%!important;box-sizing:border-box;padding:12px 0!important}
 .v2-content [style*="padding:28px"]{padding:8px 0!important}
 .v2-content [style*="padding:26px"]{padding:8px 0!important}
 .v2-content img{max-width:100%!important;height:auto}
 .icol{display:inline-block!important;width:33%!important;margin-bottom:12px}
 .multi-title{font-size:14px!important;letter-spacing:2px!important;overflow-wrap:break-word}
}
${o.fluidReservation?'@media (min-width:621px){.reservation-h1{font-size:36px!important}.convert-h1{font-size:34px!important}.reservation-total-cell{display:table-cell!important;width:55%!important;padding:14px 12px 14px 0!important}.reservation-total-price{width:45%!important;text-align:right!important;padding:14px 0 14px 12px!important}}':''}
</style>
</head>
<body style="margin:0;padding:0;background:#F1F4F9">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeEmail(o.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#F1F4F9" style="background:#F1F4F9">
<tr><td align="center" style="padding:20px 8px">
<table class="w" role="presentation" width="${o.fluidReservation?'100%':'640'}" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="width:${o.fluidReservation?'100%;max-width:640px':'640px'};background:#FFFFFF;border-radius:14px${o.fluidReservation?';table-layout:fixed':''}">
<!-- Header -->
<tr><td class="pad" style="padding:22px 36px 18px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td valign="middle" width="80"><a href="https://jointidy.co"><img src="${o.logo}" width="72" alt="Tidy" style="display:block;width:72px;height:auto;border:0"></a></td>
  <td valign="middle" style="padding-left:12px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-left:2px solid #0B1F3A;height:30px;padding-left:12px" class="f"><span class="f" style="font:800 19px Montserrat,Arial,sans-serif;color:#0B1F3A">${t('Home Concierge','Servicios para el hogar')}</span></td></tr></table></td>
  <td valign="top" align="right" class="hide-m"><a href="${o.viewUrl}" class="f" style="font:500 12px Montserrat,Arial,sans-serif;color:#64748B;text-decoration:underline">${t('View in browser','Ver en el navegador')}</a></td>
 </tr></table>
</td></tr>
${o.minimal?'':`<!-- Hero banner: navy panel + photo -->
<tr><td class="pad" style="padding:0 28px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:12px;overflow:hidden"><tr>
  <td width="44%" valign="middle" bgcolor="#0B1F3A" style="background:#0B1F3A;border-radius:12px 0 0 12px;border-right:6px solid #F5C518;padding:26px 24px">
   <div class="f" style="font:italic 800 28px/1.12 Montserrat,Arial,sans-serif;color:#FFFFFF">${t('More life.','Más vida.')}</div>
   <div class="f" style="font:italic 800 28px/1.12 Montserrat,Arial,sans-serif;color:#F5C518">${t('Less chores.','Menos tareas.')}</div>
  </td>
  <td width="56%" valign="middle" style="padding:0;font-size:0;line-height:0;border-radius:0 12px 12px 0"><img${o.hero.brandEdit ? ' data-brand-edit="true"' : ''} src="${o.hero.image}" width="300" alt="${o.hero.alt}" style="display:block;width:100%;height:150px;object-fit:cover;border:0;border-radius:0 12px 12px 0"></td>
 </tr></table>
</td></tr>
`}
${o.fluidReservation?`<tr><td class="pad" style="padding:28px 28px 8px;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937">${o.introHtml}</td></tr>${o.summaryHtml?`<tr><td class="pad" style="padding:18px 28px 0">${o.summaryHtml}</td></tr>`:''}`:`<tr><td class="pad" style="padding:28px 28px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="stack v2-content" ${o.summaryHtml?'width="58%"':''} valign="top" style="padding:6px 16px 0 8px;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937">${o.introHtml}</td>${o.summaryHtml?`<td class="stack" width="42%" valign="top" style="padding:0">${o.summaryHtml}</td>`:''}</tr></table></td></tr>`}
${o.sectionsHtml??''}
${o.ctaHtml??''}
<!-- Footer -->
<tr><td class="pad" style="padding:0 28px 26px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E2E8F0"><tr>
  <td width="80" valign="middle" style="padding-top:18px"><img src="${o.logo}" width="64" alt="Tidy" style="display:block;width:64px;height:auto;border:0"></td>
  <td valign="middle" style="padding:18px 0 0 14px;border-left:1px solid #E2E8F0"><div class="f" style="font:800 14px Montserrat,Arial,sans-serif;color:#0B1F3A">Tidy Home Concierge LLC</div><div class="f" style="margin-top:4px;font:500 13px Montserrat,Arial,sans-serif;color:#475569">2121 Biscayne Blvd #1562, Miami, FL 33137</div>${o.footerContext?`<div style="margin-top:4px;font:500 11px Montserrat,Arial,sans-serif;color:#64748B">${o.footerContext}</div>`:''}</td>
  <td valign="middle" align="right" style="padding-top:18px"><table role="presentation" cellpadding="0" cellspacing="0" style="border-left:1px solid #E2E8F0"><tr><td style="padding-left:20px">
   <div class="f" style="font:500 14px Montserrat,Arial,sans-serif;color:#334155">${icon('phone',16,'vertical-align:-3px;border:0')}&nbsp; <a href="tel:+17868291141" style="color:#334155;text-decoration:none">(786) 829-1141</a></div>
   <div class="f" style="margin-top:6px;font:700 14px Montserrat,Arial,sans-serif;color:#0B1F3A">${icon('link',16,'vertical-align:-3px;border:0')}&nbsp; <a href="https://jointidy.co" style="color:#0B1F3A;text-decoration:none">jointidy.co</a></div>
  </td></tr></table></td>
 </tr></table>
</td></tr>
</table>
</td></tr></table>
</body></html>`;}
