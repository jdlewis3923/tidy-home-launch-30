import { EMAIL_BUTTON_SLUGS } from './email-buttons.ts';
import { frame as v3Frame, stripRow, stripFor, V3_STYLE } from './email-v3.ts';
export interface EmailFrameOptions {member?:boolean;/** Drops the "Do you have Tidy?" line: card and visit confirmations carry no referral ask. */noAsk?:boolean;middleHtml?:string;lang:'en'|'es';logo:string;viewUrl:string;preview:string;heading:string;hero:{image:string;alt:string;brandEdit?:boolean};heroPicked?:boolean;minimal?:boolean;introHtml:string;summaryHtml?:string;sectionsHtml?:string;ctaHtml?:string;footerContext?:string;fluidReservation?:boolean}
const escapeEmail=(s:string)=>s.split(/(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\})/g).map(part=>/^\{[{%]/.test(part)?part:part.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]??c))).join('');
/** Raster brand pieces (Dec 11 2026): phone mail apps recolor text and CSS fills in dark mode, never images. */
export const EMAIL_ASSET_BASE='https://vcdhpsfuilrrrqfhfsjt.supabase.co/storage/v1/object/public/social-images/brand%2Femail%2F';
/** Logo + ® + HOME CONCIERGE (Montserrat SemiBold, white) as one image; the same file in English and Spanish. */
export const EMAIL_LOCKUP=EMAIL_ASSET_BASE+'lockup-20261211.png';
export const EMAIL_YELLOW=EMAIL_ASSET_BASE+'yellow-f5c518.png';
export const emailLockup=()=>`<a href="https://jointidy.co"><img data-tidy-lockup="1" src="${EMAIL_LOCKUP}" width="200" height="137" alt="Tidy Home Concierge" style="display:block;width:200px;height:auto;border:0;margin:0 auto"></a>`;
/** Solid #F5C518 rule drawn as an image so it cannot turn olive. */
export const emailRule=(h=4,w?:number)=>`<img data-tidy-rule="1" src="${EMAIL_YELLOW}" width="${w??640}" height="${h}" alt="" style="display:block;width:${w?w+'px':'100%'};height:${h}px;border:0">`;
export const emailRuleRow=(h=4)=>`<tr><td style="padding:0;font-size:0;line-height:0">${emailRule(h)}</td></tr>`;
/** The usual yellow buttons as images; any other label keeps the table button. */
const BUTTONS:Record<string,[string,number]>={'Visit Tidy':['btn-visit-en',60],'Visitar Tidy':['btn-visit-es',60],'Open Tidy':['btn-open-en',60],'Abrir Tidy':['btn-open-es',60],'Confirm & add card':['btn-confirm-en',60],'Confirmar y añadir tarjeta':['btn-confirm-es',60],'Share on Nextdoor':['btn-nextdoor-en',48],'Compartir en Nextdoor':['btn-nextdoor-es',48]};
export const buttonSlug=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const cleanLabel=(s:string)=>s.replace(/&rarr;|&#8594;|→/g,'').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
export function emailImageButton(url:string,label:string):string|null{
 const l=cleanLabel(label),b=BUTTONS[l],x=!b&&EMAIL_BUTTON_SLUGS.has(buttonSlug(l));if(!b&&!x)return null;
 const src=b?`${EMAIL_ASSET_BASE}${b[0]}-20261211.png`:`${EMAIL_ASSET_BASE}btn-x-${buttonSlug(l)}.png`;
 return `<a href="${url}" style="display:block;text-decoration:none"><img data-tidy-button="1" src="${src}" width="350" height="${b?b[1]:60}" alt="${escapeEmail(l)}" style="display:block;width:100%;max-width:350px;height:auto;border:0;margin:0 auto"></a>`;
}
/** "More life. Less chores." as one image: yellow text is the first thing phone dark mode recolors. */
export const emailTagline=(es:boolean)=>`<img data-tidy-tagline="1" src="${EMAIL_ASSET_BASE}tagline-${es?'es':'en'}-20261211.png" width="${es?333:314}" height="${es?22:18}" alt="${es?'Más vida. Menos tareas.':'More life. Less chores.'}" style="display:block;width:${es?333:314}px;max-width:100%;height:auto;border:0">`;
export const emailTaglineRow=(es:boolean)=>`<tr><td class="pad" style="padding:16px 28px;font-size:0;line-height:0">${emailTagline(es)}</td></tr>`;
/** Footer phone and site links as images, each still a tappable link. */
export const emailFooterLinks=(tel:string)=>`<a href="${tel}" style="text-decoration:none"><img data-tidy-footlink="1" src="${EMAIL_ASSET_BASE}footer-phone-20261211.png" width="102" height="14" alt="(786) 829-1141" style="display:inline-block;vertical-align:middle;border:0"></a> &nbsp;·&nbsp; <a href="https://jointidy.co" style="text-decoration:none"><img data-tidy-footlink="1" src="${EMAIL_ASSET_BASE}footer-site-20261211.png" width="80" height="15" alt="jointidy.co" style="display:inline-block;vertical-align:middle;border:0"></a>`;
/** Lists become one line per item: the blue check tile, or a plain bullet when the list is marked as anything other than "included". */
export function emailChecklist(html:string):string{
 return html.replace(/<ul\b([^>]*)>([\s\S]*?)<\/ul>/gi,(_m,attrs:string,inner:string)=>{
  const items=[...inner.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/gi)];if(!items.length)return _m;
  const kind=attrs.match(/data-list="([^"]*)"/)?.[1],check=!kind||kind==='included';
  const text='font:500 15px/1.45 Montserrat,Arial,sans-serif;color:#1F2937';
  return `<table data-tidy-checklist="1" role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0 14px">${items.map(([,a,t])=>/list-style:\s*none/.test(a)?`<tr><td colspan="2" style="padding:8px 0 2px;font:700 14px/1.4 Montserrat,Arial,sans-serif;color:#0B1F3A">${t.trim()}</td></tr>`:`<tr><td width="28" valign="top" style="width:28px;padding:5px 0;${check?'':text}">${check?`<img src="${EMAIL_ASSET_BASE}icons-v3%2Fcheck.png" width="20" height="20" alt="" style="display:block;border:0">`:'&bull;'}</td><td valign="top" style="padding:5px 0;${text}">${t.trim()}</td></tr>`).join('')}</table>`;
 });
}
/** Dark-first palette (Dec 10 2026): email apps leave a dark email alone instead of recoloring a light one. */
export const EMAIL_DARK = { page:'#06122A', card:'#0B1F3A', panel:'#132B4F', blue:'#1E6BF0', yellow:'#F5C400', text:'#FFFFFF', body:'#E6EDF7', muted:'#A9B8D0' };
const YELLOW_BG=/#(?:F5C518|F5C400|FFCC00|FCCC00|FBD24A|FFD54A|FACC15)\b/i;
const TEXT_MAP:Record<string,string>={'0b1f3a':'#FFFFFF','0f172a':'#FFFFFF','111827':'#FFFFFF','1f2937':'#E6EDF7','1e293b':'#E6EDF7','334155':'#E6EDF7','374151':'#E6EDF7','475569':'#A9B8D0','4b5563':'#A9B8D0','64748b':'#A9B8D0','6b7280':'#A9B8D0','94a3b8':'#A9B8D0','1e6fe8':'#7FB0FF','2563eb':'#7FB0FF','1d4ed8':'#7FB0FF','1e6bf0':'#7FB0FF','b48a00':'#FFFFFF','000000':'#FFFFFF','000':'#FFFFFF','333333':'#E6EDF7','333':'#E6EDF7','666666':'#A9B8D0','666':'#A9B8D0'};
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
    .replace(/(border(?:-[a-z]+)?\s*:[^;"]*?)(#[0-9a-f]{3,8})/gi,(m,a,c)=>isLight(c)?a+'#2A4470':/^#(?:0f172a|0b1f3a|111827|000000|000)$/i.test(c)?a+'#A9B8D0':m);
   if(yellowDepth===0)out=out.replace(/((?:^|[;"\s])color\s*:\s*)(#[0-9a-f]{3,8})/gi,(m,a,c)=>{const k=c.slice(1).toLowerCase();return TEXT_MAP[k]?a+TEXT_MAP[k]:m;});
  }
  // Icons are finished blue tiles (icons-v3); no CSS chip behind them, which phone dark mode turned black.
  if(lower==='img')out=out.split('icons-v2%2F').join('icons-v3%2F');
  if(['td','table','div','span','a','p','tr','th'].includes(lower)&&!tag.endsWith('/>')){stack.push(onYellow);if(onYellow)yellowDepth++;}
  return out;
 });
}
/** Every framed email now renders in the V3 card (owner mockups, Dec 22 2026): light body, no dark recolor. */
export function emailV2Frame(o:EmailFrameOptions){const es=o.lang==='es';
 const list=(h:string)=>o.member?emailChecklist(h):h;
 const intro=list(o.introHtml),summary=o.summaryHtml?list(o.summaryHtml):'',sections=list(o.sectionsHtml??''),cta=o.ctaHtml??'';
 const rows=o.middleHtml!=null?list(o.middleHtml):`${intro?`<tr><td class="px" style="padding:22px 26px 0;font:500 15.5px/21px ${V3_STYLE.FONT};color:${V3_STYLE.body}">${intro}</td></tr>`:''}${summary?`<tr><td class="px" style="padding:18px 26px 0">${summary}</td></tr>`:''}${sections}${cta}`;
 const ctx=o.footerContext?`<tr><td class="px" style="padding:14px 26px 0;font:500 10px/14px ${V3_STYLE.FONT};color:${V3_STYLE.label}">${o.footerContext}</td></tr>`:'';
 return v3Frame({lang:o.lang,title:o.heading,preview:o.preview,hero:o.minimal?'':stripRow(stripFor(`${o.heading} ${o.hero?.image??''}`)),body:rows+ctx});
}
