export interface EmailFrameOptions {lang:'en'|'es';logo:string;viewUrl:string;preview:string;heading:string;hero:{image:string;alt:string;brandEdit?:boolean};minimal?:boolean;introHtml:string;summaryHtml?:string;sectionsHtml?:string;ctaHtml?:string;footerContext?:string;fluidReservation?:boolean}
const escapeEmail=(s:string)=>s.split(/(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\})/g).map(part=>/^\{[{%]/.test(part)?part:part.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]??c))).join('');
/** Dark-first palette (Dec 10 2026): email apps leave a dark email alone instead of recoloring a light one. */
export const EMAIL_DARK = { page:'#06122A', card:'#0B1F3A', panel:'#132B4F', blue:'#1E6BF0', yellow:'#F5C400', text:'#FFFFFF', body:'#E6EDF7', muted:'#A9B8D0' };
const YELLOW_BG=/#(?:F5C518|F5C400|FFCC00|FCCC00|FBD24A|FFD54A|FACC15)\b/i;
const TEXT_MAP:Record<string,string>={'0b1f3a':'#FFFFFF','0f172a':'#FFFFFF','111827':'#FFFFFF','1f2937':'#E6EDF7','1e293b':'#E6EDF7','334155':'#E6EDF7','374151':'#E6EDF7','475569':'#A9B8D0','4b5563':'#A9B8D0','64748b':'#A9B8D0','6b7280':'#A9B8D0','94a3b8':'#A9B8D0','1e6fe8':'#7FB0FF','2563eb':'#7FB0FF','1d4ed8':'#7FB0FF','1e6bf0':'#7FB0FF','b48a00':'#F5C400','000000':'#FFFFFF','000':'#FFFFFF','333333':'#E6EDF7','333':'#E6EDF7','666666':'#A9B8D0','666':'#A9B8D0'};
const isLight=(hex:string)=>{const h=hex.replace('#','');const f=h.length===3?h.split('').map(c=>c+c).join(''):h.slice(0,6);if(f.length!==6)return false;const [r,g,b]=[0,2,4].map(i=>parseInt(f.slice(i,i+2),16));return 0.299*r+0.587*g+0.114*b>200;};
/** Recolors caller-built content for the dark frame: light panels go navy, dark text goes light; anything on a yellow fill keeps navy text. */
export function darkenEmailContent(html:string):string{
 let yellowDepth=0;const stack:boolean[]=[];
 return html.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g,(tag,name:string)=>{
  const lower=name.toLowerCase();
  if(tag.startsWith('</')){if(['td','table','div','span','a','p','tr','th'].includes(lower)&&stack.length){const was=stack.pop();if(was)yellowDepth--;}return tag;}
  const onYellow=YELLOW_BG.test((tag.match(/(?:bgcolor="([^"]*)")|(?:background(?:-color)?\s*:\s*([^;"']+))/gi)??[]).join(' '));
  let out=tag;
  if(!onYellow){
   out=out.replace(/(bgcolor=")(#[0-9a-f]{3,8})(")/gi,(m,a,c,b)=>isLight(c)?a+(/^#f{3}$|^#f{6}$/i.test(c)?EMAIL_DARK.card:EMAIL_DARK.panel)+b:m)
    .replace(/(background(?:-color)?\s*:\s*)(#[0-9a-f]{3,8})/gi,(m,a,c)=>isLight(c)?a+(/^#f{3}$|^#f{6}$/i.test(c)?EMAIL_DARK.card:EMAIL_DARK.panel):m)
    .replace(/(border(?:-[a-z]+)?\s*:[^;"]*?)(#[0-9a-f]{3,8})/gi,(m,a,c)=>isLight(c)?a+'#2A4470':m);
   if(yellowDepth===0)out=out.replace(/((?:^|[;"\s])color\s*:\s*)(#[0-9a-f]{3,8})/gi,(m,a,c)=>{const k=c.slice(1).toLowerCase();return TEXT_MAP[k]?a+TEXT_MAP[k]:m;});
  }
  if(lower==='img'&&/icons?(?:-v2)?%2F|icon-[a-z]+\.png/i.test(out)&&!/data-dark-chip/.test(out))out=out.replace(/style="/,'data-dark-chip="1" style="background:#FFFFFF;border-radius:8px;padding:3px;').replace(/<img(?![^>]*style=)/,'<img data-dark-chip="1" style="background:#FFFFFF;border-radius:8px;padding:3px"');
  if(['td','table','div','span','a','p','tr','th'].includes(lower)&&!tag.endsWith('/>')){stack.push(onYellow);if(onYellow)yellowDepth++;}
  return out;
 });
}
export function emailV2Frame(o:EmailFrameOptions){const es=o.lang==='es',t=(en:string,sp:string)=>es?sp:en,D=EMAIL_DARK;
 const intro=darkenEmailContent(o.introHtml),summary=o.summaryHtml?darkenEmailContent(o.summaryHtml):'',sections=darkenEmailContent(o.sectionsHtml??''),cta=darkenEmailContent(o.ctaHtml??''),footerCtx=o.footerContext?darkenEmailContent(o.footerContext):'';
 return `<!doctype html>
<html lang="${o.lang}" data-tidy-designed="reservation-v2" data-tidy-dark="20261210">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="dark only"><meta name="supported-color-schemes" content="dark only">
<title>${escapeEmail(o.heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,500;0,700;0,800;0,900;1,800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:dark only;supported-color-schemes:dark only}
body{margin:0;padding:0;background:${D.page}}
.f{font-family:'Montserrat',Arial,Helvetica,sans-serif}
.v2-content h1,.v2-content .h1{text-transform:uppercase;letter-spacing:-0.5px;font-weight:900!important}
.v2-content a{color:${D.yellow}}
@media (max-width:620px){
 .w{width:100%!important}
 .stack{display:block!important;width:100%!important;box-sizing:border-box}
 .pad{padding-left:20px!important;padding-right:20px!important}
 .h1{font-size:${o.fluidReservation?30:34}px!important}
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
<body style="margin:0;padding:0;background:${D.page}" bgcolor="${D.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeEmail(o.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${D.page}" style="background:${D.page}">
<tr><td align="center" style="padding:0">
<table class="w" role="presentation" width="${o.fluidReservation?'100%':'640'}" cellpadding="0" cellspacing="0" bgcolor="${D.card}" style="width:${o.fluidReservation?'100%;max-width:640px':'640px'};background:${D.card}${o.fluidReservation?';table-layout:fixed':''}">
<!-- Header: centered logo -->
<tr><td align="center" class="pad" style="padding:30px 28px 18px">
 <a href="https://jointidy.co"><img src="${o.logo}" width="84" alt="Tidy" style="display:block;width:84px;height:auto;border:0;margin:0 auto"></a>
 <div class="f" style="margin-top:10px;font:800 11px Montserrat,Arial,sans-serif;letter-spacing:3px;color:${D.yellow}">${t('HOME CONCIERGE','SERVICIOS PARA EL HOGAR')}</div>
</td></tr>
${o.minimal?'':`<!-- Hero: full-width photo + bold line -->
<tr><td style="padding:0;font-size:0;line-height:0"><img${o.hero.brandEdit ? ' data-brand-edit="true"' : ''} src="${o.hero.image}" width="640" alt="${o.hero.alt}" style="display:block;width:100%;height:auto;max-height:300px;object-fit:cover;border:0"></td></tr>
<tr><td class="pad" style="padding:16px 28px;border-bottom:4px solid ${D.yellow}"><span class="f" style="font:900 22px/1.1 Montserrat,Arial,sans-serif;color:${D.text};text-transform:uppercase">${t('More life.','Más vida.')}</span> <span class="f" style="font:900 22px/1.1 Montserrat,Arial,sans-serif;color:${D.yellow};text-transform:uppercase">${t('Less chores.','Menos tareas.')}</span></td></tr>
`}
${o.fluidReservation?`<tr><td class="pad v2-content" style="padding:28px 28px 8px;font:500 16px/1.6 Montserrat,Arial,sans-serif;color:${D.body}">${intro}</td></tr>${summary?`<tr><td class="pad" style="padding:18px 28px 0">${summary}</td></tr>`:''}`:`<tr><td class="pad" style="padding:28px 28px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="stack v2-content" ${summary?'width="58%"':''} valign="top" style="padding:6px 16px 0 8px;font:500 16px/1.6 Montserrat,Arial,sans-serif;color:${D.body}">${intro}</td>${summary?`<td class="stack" width="42%" valign="top" style="padding:0">${summary}</td>`:''}</tr></table></td></tr>`}
${sections}
${cta}
<!-- Footer -->
<tr><td class="pad" style="padding:22px 28px 28px;border-top:4px solid ${D.yellow}">
 <div class="f" style="font:800 14px Montserrat,Arial,sans-serif;color:${D.text}">Tidy Home Concierge LLC</div>
 <div class="f" style="margin-top:6px;font:500 13px/1.7 Montserrat,Arial,sans-serif;color:${D.muted}"><a href="tel:+17868291141" style="color:${D.yellow};text-decoration:none;font-weight:700">(786) 829-1141</a> &nbsp;·&nbsp; <a href="https://jointidy.co" style="color:${D.yellow};text-decoration:none;font-weight:700">jointidy.co</a><br>2121 Biscayne Blvd #1562, Miami, FL 33137</div>${footerCtx?`<div style="margin-top:6px;font:500 11px/1.6 Montserrat,Arial,sans-serif;color:${D.muted}">${footerCtx}</div>`:''}
 <div class="hide-m" style="margin-top:8px"><a href="${o.viewUrl}" class="f" style="font:500 11px Montserrat,Arial,sans-serif;color:${D.muted};text-decoration:underline">${t('View in browser','Ver en el navegador')}</a></div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;}
