import { emailV2Frame, emailLockup, emailRuleRow, emailImageButton, emailTaglineRow, emailFooterLinks, EMAIL_LOCKUP } from './email-v2-layout.ts';
import { extractEmailContent, templateMergeTokens } from './email-html.ts';
import { anyButtonArt, infoTable, raw, V3_STYLE, V3_TYPE, V3_MARK, type Icon as V3Icon } from './email-v3.ts';
import { V3_BUTTONS } from './email-v3-kinds.ts';
/**
 * Tidy's single email design system — dark-first (navy) since Dec 10 2026, so phone email apps don't recolor it.
 *
 * All code-generated email is normalized through ensureTidyEmailBranding() in
 * brevo-send.ts. Provider-hosted templates are lightened + given hero art by
 * brandHostedTemplate(). Markup is table-based and inline-styled for broad
 * email-client support. emailV2Frame recolors caller content for the dark frame.
 */

export const TIDY_SITE = 'https://jointidy.co';
/** Official full TIDY wordmark. The favicon/standalone "T" is not an email logo. */
export const TIDY_LOGO = 'https://vcdhpsfuilrrrqfhfsjt.supabase.co/storage/v1/object/public/social-images/brand%2Ftidy-logo-email.png';
export const TIDY_OWNER_EMAIL = 'hello@jointidy.co';
export const TIDY_EMAIL_MARKER = 'data-tidy-email="branded"';
export const TIDY_ART_MARKER = 'data-tidy-hero-photo="true"';
export const TIDY_EMAIL_VERSION = 'data-tidy-email-version="20261018-raster"';
const SURFACE_BASE = TIDY_LOGO.slice(0, TIDY_LOGO.indexOf('brand%2F')) + 'brand%2Femail%2F';
export const TIDY_EMAIL_WHITE = SURFACE_BASE + 'white-20261018.png';
export const TIDY_EMAIL_GOLD = SURFACE_BASE + 'gold-20261018.png';
/** Retired emoji-circle hero. Hosted templates carrying it are upgraded in place. */
const LEGACY_ART_ROW = /<tr data-tidy-hero-art="true">[\s\S]*?<\/p>\s*<\/td><\/tr>/gi;
const LEGACY_STRIP_ROW = /<tr data-tidy-service-strip="true">[\s\S]*?<\/table><\/td><\/tr>/i;

export const PHOTO_BASE = 'https://vcdhpsfuilrrrqfhfsjt.supabase.co/storage/v1/object/public/social-images/brand%2Femail%2Freal%2F'; // Licensed real photographs; reviewed brand edits have versioned filenames.
/** Icons are brand artwork beside real/, not inside the photograph folder. */
export const EMAIL_ICON_BASE = PHOTO_BASE.replace(/real%2F$/, '') + 'icons-v3%2F';
/** Fixed yellow callouts are images so no mail app can recolor them; other text gets a solid cell. */
const PILLS: Record<string, [string, number]> = { 'No charge today.': ['pill-no-charge-en', 290], 'Sin cargo hoy.': ['pill-no-charge-es', 244], 'Action needed': ['pill-action-en', 251], 'Acción necesaria': ['pill-action-es', 290] };
export function emailPill(text: string): string {
  const p = PILLS[text];
  if (p) return `<img data-tidy-pill="1" src="${PHOTO_BASE.replace(/real%2F$/, '')}${p[0]}-20261211.png" width="${p[1]}" height="49" alt="${text}" style="display:block;width:${p[1]}px;max-width:100%;height:auto;border:0">`;
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#F5C518" style="background-color:#F5C518;border-radius:10px;padding:6px 16px 8px"><span class="f pill" style="font:italic 800 28px Montserrat,Arial,sans-serif;color:#0B1F3A">${text}</span></td></tr></table>`;
}
const OLD_PILL = /<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#FBD24A" style="background:#FBD24A;border-radius:10px;padding:6px 16px 8px"><span[^>]*>([^<]*)<\/span><\/td><\/tr><\/table>/g;
const OLD_HEADER = /<a href="https:\/\/jointidy\.co"><img src="[^"]*tidy-logo-email\.png" width="84"[^>]*><\/a>\s*<div class="f" style="margin-top:10px;font:800 11px[^"]*">[^<]*<\/div>/;
const OLD_HERO_RULE = /(<td class="pad" style="padding:16px 28px);border-bottom:4px solid #F5C400(">[\s\S]*?<\/td><\/tr>)/;
const OLD_FOOT_RULE = '<tr><td class="pad" style="padding:22px 28px 28px;border-top:4px solid #F5C400">';
/** Owner-selected, credited living-room photo for every visit email hero. */
export const visitEmailArt = (lang: 'en' | 'es' = 'en'): TidyEmailArt => ({
  image: PHOTO_BASE + 'cleaning.jpg', label: 'Your visit',
  alt: lang === 'es' ? 'Una sala limpia y luminosa' : 'A bright, clean living room',
});
const OLD_TAGLINE = /<tr><td class="pad" style="padding:16px 28px"><span class="f" style="font:900 22px\/1\.1 Montserrat,Arial,sans-serif;color:#FFFFFF;text-transform:uppercase">(More life\.|Más vida\.)<\/span> <span class="f" style="font:900 22px\/1\.1 Montserrat,Arial,sans-serif;color:#F5C400;text-transform:uppercase">[^<]*<\/span><\/td><\/tr>/;
const OLD_FOOT_LINKS = /<a href="(tel:[^"]+)" style="color:#F5C400;text-decoration:none;font-weight:700">\(786\) 829-1141<\/a> &nbsp;·&nbsp; <a href="https:\/\/jointidy\.co" style="color:#F5C400;text-decoration:none;font-weight:700">jointidy\.co<\/a>/;
/** Any earlier yellow table button: the shell's own, or the lighter ones older hosted templates carry. */
const OLD_BUTTON = /<table role="presentation"(?: width="100%")? cellpadding="0" cellspacing="0" style="margin:22px 0 0"><tr><td(?: align="center")? bgcolor="#(?:F5C400|F5C518|FFCC00|FCCC00)" style="[^"]*"><a href="([^"]*)" style="[^"]*">([^<]*)<\/a><\/td><\/tr><\/table>/gi;
const OLD_ICONS: Record<string, string> = { shield: 'shield', headset: 'headset', coins: 'coins', payouts: 'wallet', rates: 'tag', areas: 'map', work: 'briefcase' };
const LEGACY_REPO = /https:\/\/raw\.githubusercontent\.com\/jdlewis3923\/tidy-home-launch-30\/main\//;
/** Earlier light-framed emails are rebuilt in the dark frame; their message, links and merge fields are carried over untouched. */
function reframeLegacyV2(html: string): string {
  const start = html.indexOf('<tr><td class="pad" style="padding:28px 28px 8px">'), end = html.lastIndexOf('<!-- Footer -->');
  if (start < 0 || end < start) return html;
  const lang = /<html\b[^>]*lang=["']es["']/i.test(html) ? 'es' : 'en';
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? 'Tidy Home Concierge';
  const preview = html.match(/<div style="display:none;max-height:0;overflow:hidden;opacity:0">([\s\S]*?)<\/div>/)?.[1] ?? title;
  const middle = html.slice(start, end)
    .replace(new RegExp(LEGACY_REPO.source + 'icon-(\\w+)\\.png', 'g'), (m, n: string) => OLD_ICONS[n] ? `${EMAIL_ICON_BASE}${OLD_ICONS[n]}.png` : m)
    .replace(new RegExp(LEGACY_REPO.source + 'hero-home\\.jpg', 'g'), PHOTO_BASE + 'home-brand-v1.jpg')
    .replace(OLD_BUTTON, (_m, url: string, label: string) => emailButton(url, label.replace(/\s*&rarr;\s*$/, '').trim()))
    // Fixed desktop widths from the old frame would push a phone screen sideways.
    .replace(/\bwidth="(\d{3,})"/g, (m, n: string) => Number(n) >= 300 ? 'width="100%"' : m)
    .replace(/([;"])\s*width\s*:\s*(\d{3,})px/g, (m, q: string, n: string) => Number(n) >= 300 ? `${q}width:100%;max-width:${n}px` : m);
  const picked = pickEmailArt(`${title} ${preview}`.replace(/\{\{[\s\S]*?\}\}/g, ' '));
  const hero = picked.image === visitEmailArt().image ? visitEmailArt(lang) : lang === 'es' && picked.altEs ? { ...picked, alt: picked.altEs } : picked;
  const banner = emailServiceBanner(`${title} ${middle.replace(/\{\{[\s\S]*?\}\}/g, ' ')}`, hero.image, lang === 'es');
  const out = emailV2Frame({ lang, logo: TIDY_LOGO, viewUrl: TIDY_SITE, preview, heading: title, hero, introHtml: '', member: true, middleHtml: banner + middle });
  const kept = templateMergeTokens(out);
  return templateMergeTokens(html).every((t) => kept.includes(t)) ? out : html;
}

/** Dark V2 email (Dec 10–21 2026) → V3 card: keeps the message rows, merge fields and links; reverses the dark recolor. */
const LIGHT_BACK:Record<string,string>={'ffffff':'#1B2D55','e6edf7':'#263048','a9b8d0':'#606C80','7fb0ff':'#2162CF'};
export function v2ToV3(html:string):string{
 if(html.includes(V3_MARK)||!html.includes('data-tidy-designed="reservation-v2"'))return html;
 if(!html.includes('data-tidy-dark='))return reframeLegacyV2(html);
 const end=html.lastIndexOf('<!-- Footer -->');if(end<0)return html;
 let start=-1;const tag=html.indexOf('data-tidy-tagline="1"');
 if(tag>=0){const rule=html.indexOf('data-tidy-rule="1"',tag);if(rule>=0)start=html.indexOf('</tr>',rule)+5;}
 if(start<0){const h=html.indexOf('<!-- Header: brand lockup image -->');if(h>=0)start=html.indexOf('</tr>',h)+5;}
 if(start<5||start>end)return html;
 const lang=/<html\b[^>]*lang=["']es["']/i.test(html)?'es':'en';
 const title=html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]??'Tidy Home Concierge';
 const preview=html.match(/<div style="display:none;max-height:0;overflow:hidden;opacity:0">([\s\S]*?)<\/div>/)?.[1]??title;
 const minimal=html.indexOf('data-tidy-tagline="1"')<0;
 let yellow=0;
 const middle=html.slice(start,end).replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g,(t:string)=>{
  if(t.startsWith('</'))return t;
  const onYellow=/#(?:F5C518|F5C400|FFCC00|FCCC00|FFC800)\b/i.test(t);
  let o=t.replace(/(bgcolor="|background(?:-color)?\s*:\s*)#(?:132B4F|0B1F3A|06122A)\b/gi,(_m,a)=>a+(/0B1F3A|06122A/i.test(_m)?'#FFFFFF':'#E7EFFA'))
   .replace(/(border(?:-[a-z]+)?\s*:[^;"]*?)#2A4470/gi,'$1#DCE3EE');
  if(!onYellow)o=o.replace(/((?:^|[;"\s])color\s*:\s*)#([0-9a-f]{6})\b/gi,(m,a,c)=>LIGHT_BACK[c.toLowerCase()]?a+LIGHT_BACK[c.toLowerCase()]:m);
  return o.replace(/class="pad"/g,'class="px"');
 });
 const out=emailV2Frame({lang,logo:TIDY_LOGO,viewUrl:TIDY_SITE,preview,heading:title,hero:{image:'',alt:''},minimal,introHtml:'',middleHtml:middle});
 const kept=templateMergeTokens(out);
 return templateMergeTokens(html).every(t=>kept.includes(t))?out:html;
}
/** Bring previously rendered emails up to the current brand pieces; keep the message and merge fields intact. */
export function refreshEmailAssets(input: string): string {
  if (input.includes('data-tidy-paperwork="true"')) return input;
  if (input.includes(V3_MARK)) return input;
  if (input.includes('data-tidy-designed="reservation-v2"')) return v2ToV3(input);
  const html = input.includes('data-tidy-designed="reservation-v2"') && !input.includes('data-tidy-dark=') ? reframeLegacyV2(input) : input;
  const es = /<html\b[^>]*lang=["']es["']/i.test(html);
  const art = visitEmailArt(es ? 'es' : 'en');
  const byTitle = matchEmailArt((html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\{\{[\s\S]*?\}\}|&[a-z#0-9]+;/gi, ' '));
  const own = byTitle && byTitle.image !== art.image ? (es && byTitle.altEs ? { ...byTitle, alt: byTitle.altEs } : byTitle) : null;
  let heroSeen = false;
  return html.replace(/<img\b[^>]*>/gi, tag => {
    const src = tag.match(/\bsrc="([^"]*)"/i)?.[1];
    if (!src || !src.startsWith(PHOTO_BASE) || /%2F(?:includes|plan)-/.test(src)) return tag;
    const hero = !heroSeen; heroSeen = true;
    const swap = (to: { image: string; alt: string }) => tag.replace(src, to.image).replace(/\balt="[^"]*"/i, `alt="${to.alt}"`);
    // Stored emails shared a few heroes; each now gets the photo its own title names. Freshly rendered heroes are left alone.
    if (hero && own && !tag.includes('data-tidy-hero="picked"')) return swap(own);
    if (src === PHOTO_BASE + 'billing.jpg' || src === PHOTO_BASE + 'billing-brand-v1.jpg') return swap({ image: PHOTO_BASE + 'home-brand-v1.jpg', alt: 'A white home with palm trees under a blue sky' });
    if (src === PHOTO_BASE + 'visit.jpg' || src === PHOTO_BASE + 'visit-brand-v1.jpg') return swap(art);
    return tag;
  }).split('SERVICIOS PARA EL HOGAR').join('HOME CONCIERGE')
    .split(PHOTO_BASE + 'icons-v2%2F').join(EMAIL_ICON_BASE).split('icons-v2%2F').join('icons-v3%2F')
    .replace(/ data-dark-chip="1"/g, '').split('background:#FFFFFF;border-radius:8px;padding:3px;').join('').split(' style="background:#FFFFFF;border-radius:8px;padding:3px"').join('')
    .replace(OLD_HEADER, emailLockup())
    .replace(OLD_HERO_RULE, (_m, a: string, b: string) => `${a}${b}\n${emailRuleRow()}`)
    .split(OLD_FOOT_RULE).join(`${emailRuleRow()}\n<tr><td class="pad" style="padding:22px 28px 28px">`)
    .replace(OLD_PILL, (_m, text: string) => emailPill(text))
    .replace(OLD_TAGLINE, () => emailTaglineRow(es))
    .replace(OLD_FOOT_LINKS, (_m, tel: string) => emailFooterLinks(tel))
    .replace(OLD_BUTTON, (_m, url: string, label: string) => emailButton(url, label.replace(/\s*&rarr;\s*$/, '').trim()))
    .split('.v2-content a{color:#F5C400}').join('.v2-content a{color:#FFFFFF}');
}
export const isReservationDesigned = (html: string): boolean => html.includes('data-tidy-designed="reservation-v2"') && (html.includes(EMAIL_LOCKUP) || html.includes(TIDY_LOGO));

export interface TidyEmailArt {
  /** Photographic banner (1200x500, light, Miami). */
  image: string;
  label: string;
  alt: string;
  /** Spanish alt text, used when the email is in Spanish. */
  altEs?: string;
  brandEdit?: boolean;
}

const photo = (name: string, label: string, alt: string): TidyEmailArt => ({ image: `${PHOTO_BASE}${name}-brand-v1.jpg`, label, alt, brandEdit: true });

// Payment emails show the home: the former card photo carried a card network's logo, and no third-party brand may appear.
const HOME_ALT = 'A white home with palm trees under a blue sky';
const BILLING_ART: TidyEmailArt = photo('home', 'Billing', HOME_ALT);
const real = (file: string, label: string, alt: string, altEs: string): TidyEmailArt => ({ image: PHOTO_BASE + file, label, alt, altEs });
/** Credited real photos (PHOTO-CREDITS.md), one subject each, so emails in one member journey never share a hero. */
export const EMAIL_PHOTOS = {
  frontDoor: { ...photo('welcome', 'Your visit', 'The front entrance of a modern home'), altEs: 'La entrada de una casa moderna' },
  entry: real('welcome-20261208.jpg', 'Welcome to Tidy', 'A Florida home with an arched front entrance', 'Una casa de Florida con entrada en arco'),
  sofa: real('cleaning-sofa-20261212.jpg', 'Visit complete', 'A tidy living room with a sofa and coffee table', 'Una sala ordenada con sofá y mesa de centro'),
  bright: real('cleaning-bright-20261212.jpg', 'Your rating', 'A bright living room with a white sofa', 'Una sala luminosa con un sofá blanco'),
  kitchen: real('includes-cleaning-20261211.jpg', 'Cleaning', 'A bright, clean kitchen', 'Una cocina limpia y luminosa'),
  lawn: { ...photo('lawn', 'Lawn', 'A freshly cut green lawn'), altEs: 'Grama verde recién cortada' },
  lawnFront: real('lawn-front-20261212.jpg', 'Lawn', 'A freshly cut lawn in front of a white home', 'Grama recién cortada frente a una casa blanca'),
  lawnBackyard: real('lawn-backyard-20261212.jpg', 'Lawn visit complete', 'A freshly cut backyard lawn beside a fence', 'Grama recién cortada en un patio junto a una cerca'),
  lawnPool: real('lawn-pool-20261212.jpg', 'Your rating', 'A backyard lawn with lounge chairs by a pool', 'Un patio con grama y sillas junto a la piscina'),
  street: real('street-20261212.jpg', 'Your neighbors', 'A quiet street of homes with palm trees', 'Una calle tranquila de casas con palmeras'),
  palms: real('community-20261208.jpg', 'Your neighbors', 'A palm-lined neighborhood street', 'Una calle de vecindario con palmeras'),
} satisfies Record<string, TidyEmailArt>;
const E = EMAIL_PHOTOS;
const LAWN_TOPIC = /\b(?:lawn|yard|mow\w*|turf|grama)\b/i;
// Order matters: the first match wins. `lawn` is used instead when the topic names lawn care.
const ART: Array<{ match: RegExp; art: TidyEmailArt; lawn?: TidyEmailArt }> = [
  { match: /(needs help|still open|support|urgent|alert|redo|damage|safety|no access|necesita ayuda|ayuda|problema)/i, art: photo('support-20261018', 'Tidy support', 'A phone and keyboard on a wooden desk') },
  // Member journey: rating, visit complete, visit reminder each get their own photo.
  // The Google review request follows the rating email in the same journey, so it never borrows the rating photo.
  { match: /(quick ask|google review|reseña (?:rápida )?en google)/i, art: E.palms },
  { match: /(how was|how did (?:we|it|your)|rate (?:your|it)|\brating\b|califica|cómo (?:te fue|estuvo|nos fue))/i, art: E.bright, lawn: E.lawnPool },
  { match: /(visit (?:is )?complete|visita completa|all done|todo listo|is complete|is done|está (?:lista|completa)|just finished|terminó)/i, art: E.sofa, lawn: E.lawnBackyard },
  { match: /(reminder|tomorrow|mañana|almost here|se acerca|what to expect|qué esperar|getting ready|preparándote|on (?:the|my) way|arriv|recordatorio)/i, art: E.frontDoor, lawn: E.lawn },
  { match: /(meet (?:the|your) team|meet (?:the|your) pro|your pro|team|equipo|conoce|pro.changed)/i, art: photo('team-20261018', 'Meet Tidy', 'Hands cleaning a counter with a navy microfiber towel') },
  { match: /(equipment|proof|loaded vehicle|work photos|herramientas|equipamiento)/i, art: photo('equipment-20261018', 'Equipment readiness', 'Cleaning spray bottles in a caddy') },
  { match: /(lawn size|turf|sqft|sq ft|grama|cesped)/i, art: E.lawnFront },
  { match: /(referral|refer a|neighbor|vecino|recomienda|nextdoor)/i, art: E.street },
  { match: /(payment|invoice|receipt|billing|payout|deposit|card exp|credit.card|price|quote|rate|\bbill\b|precio|cotización|pago|factura|tarjeta)/i, art: BILLING_ART },
  { match: /(founding.full|waitlist|founding (?:spot|perks)|bundle|gift|regalo|lista de espera)/i, art: photo('community', 'Your Tidy community', 'Two neighbors sitting together in a backyard') },
  { match: /(digest|report|summary|kpi|metrics|snapshot|resumen)/i, art: photo('report', 'Your snapshot', 'A laptop on a desk') },
  { match: /(review|feedback|reseña|enjoying|disfrutas)/i, art: E.palms },
  { match: /(contract|agreement|signed|signature|\bfirma\b)/i, art: photo('contract', 'Contractor agreement', 'A hand signing a document') },
  { match: /(badge photo|badge_photo|photo retake|photo_retake|retake|foto de (?:perfil|identificación))/i, art: photo('photo', 'Badge photo', 'A camera tripod in a photo studio') },
  { match: /(background check|checkr|screening)/i, art: photo('verify', 'Background check', 'A checklist on a clipboard beside a laptop') },
  { match: /(insurance|coi|certificate|liability)/i, art: photo('verify', 'Insurance', 'A checklist on a clipboard beside a laptop') },
  { match: /(kit|vest|badge|magnet|chaleco)/i, art: photo('kit', 'Your Tidy kit', 'Cleaning supplies in a caddy with a small Tidy mark') },
  { match: /(all set|you're set|ready to start|welcome|onboard|getting started|next step|bienvenid)/i, art: E.entry },
  { match: /(visit|appointment|schedule|booking|reschedul)/i, art: visitEmailArt() },
  { match: /(lawn|yard|mow)/i, art: E.lawn },
  { match: /(car care|shine|detail)/i, art: photo('car', 'Car Care', 'A freshly polished car') },
  { match: /(clean)/i, art: E.kitchen },
  { match: /(payment|invoice|receipt|billing|payout|deposit|card)/i, art: BILLING_ART },
  { match: /(\bstar\b|friend|credit)/i, art: E.street },
  { match: /(applicant|apply|hiring|interview|offer|candidate)/i, art: photo('team-20261018', 'Hiring', 'Hands cleaning a counter with a navy microfiber towel') },
  { match: /(digest|report|summary|kpi|weekly|metrics|alert|urgent|failed|attention|issue|action required)/i, art: photo('report', 'Your snapshot', 'A laptop on a desk') },
  { match: /(password|sign in|log in|verify|confirm your email|account|contraseña|cuenta)/i, art: photo('verify', 'Your account', 'A checklist on a clipboard beside a laptop') },
];

const DEFAULT_ART: TidyEmailArt = photo('home', 'Tidy Home Concierge', 'A white home with palm trees under a blue sky');

/** Pick a relevant photographic banner for an email based on its subject/heading. */
export function pickEmailArt(topic?: string): TidyEmailArt {
  return matchEmailArt(topic) ?? DEFAULT_ART;
}
/** The photo a topic names, or null when it names none. */
export function matchEmailArt(topic?: string): TidyEmailArt | null {
  if (!topic) return null;
  for (const entry of ART) if (entry.match.test(topic)) return entry.lawn && LAWN_TOPIC.test(topic) ? entry.lawn : entry.art;
  return null;
}

export function emailHeroArt(art: TidyEmailArt): string {
  return `<tr ${TIDY_ART_MARKER}><td class="ts" style="padding:0;${SOFT};font-size:0;line-height:0"><img${art.brandEdit ? ' data-brand-edit="true"' : ''} src="${art.image}" alt="${art.alt}" width="600" height="250" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>`;
}

const ICON_BASE = 'https://vcdhpsfuilrrrqfhfsjt.supabase.co/storage/v1/object/public/social-images/brand%2Femail%2Ficons%2F';
export type TidyEmailIcon = 'calendar-days' | 'car' | 'clock' | 'credit-card' | 'gift' | 'hash' | 'house' | 'leaf' | 'map-pin' | 'ruler' | 'sparkles' | 'spray-can' | 'star' | 'tag';
export interface TidyEmailFact { icon: TidyEmailIcon; label: string; value: string }

/** Solid white that dark-mode clients (Outlook app, Gmail) don't invert: a gradient background image. */
const W = 'background-color:#ffffff;background-image:linear-gradient(#ffffff,#ffffff)';
const PAGE = 'background-color:#ffffff;background-image:linear-gradient(#ffffff,#ffffff)';
const SOFT = W;

/** Dark-mode lock for clients that honour <style> (Apple Mail, Outlook.com/iOS via data-ogsc/ogsb). */
const DARK_LOCK = `<style>:root{color-scheme:light only;supported-color-schemes:light only}
body,.tw{background:#ffffff!important}
[data-ogsb] .tw,[data-ogsb] body{background-color:#ffffff!important}
[data-ogsb] .ts{background-color:#ffffff!important}
[data-ogsc] .tn,[data-ogsc] .tn *{color:#0f172a!important}
[data-ogsc] .tb,[data-ogsc] .tb *{color:#475569!important}
[data-ogsc] .tg{color:#b48a00!important}
@media (prefers-color-scheme:dark){body,.tw{background:#ffffff!important}.ts{background:#ffffff!important}.tn,.tn *{color:#0f172a!important}.tb,.tb *{color:#475569!important}}
.tn,.tn *{-webkit-text-fill-color:#0f172a!important}.tb,.tb *{-webkit-text-fill-color:#475569!important}
.tgold,[data-ogsb] .tgold{background-color:#f5c518!important;background-image:url('${TIDY_EMAIL_GOLD}')!important;color:#0f172a!important;-webkit-text-fill-color:#0f172a!important}
</style>`;

/** Two-column icon tiles: the useful, at-a-glance facts of this email. */
export function emailFactsCard(facts: TidyEmailFact[]): string {
  const items = facts.filter((f) => f.value && !/\{\w+\}/.test(f.value)).slice(0, 4);
  if (!items.length) return '';
  const cell = (f: TidyEmailFact) => `<td class="ts" width="50%" valign="top" style="${SOFT};border:1px solid #e3ecf7;border-radius:12px;padding:14px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="middle" style="${W};border-radius:10px;width:40px;height:40px;text-align:center"><img src="${ICON_BASE}${f.icon}.png" width="22" height="22" alt="" style="display:block;margin:9px auto;border:0"></td><td valign="middle" style="padding-left:12px"><p class="tb" style="margin:0;font:700 10px Arial,sans-serif;letter-spacing:1.2px;text-transform:uppercase;color:#64748b">${f.label}</p><p class="tn" style="margin:2px 0 0;font:800 15px/1.3 Arial,sans-serif;color:#0f172a">${f.value}</p></td></tr></table></td>`;
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += 2) {
    const b = items[i + 1];
    rows.push(`<tr>${cell(items[i])}<td width="10" style="font-size:0">&nbsp;</td>${b ? cell(b) : '<td width="50%">&nbsp;</td>'}</tr><tr><td colspan="3" style="height:10px;font-size:0;line-height:0">&nbsp;</td></tr>`);
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px">${rows.join('')}</table>`;
}

export interface TidyEmailShellOptions {
  /** Member/customer email: adds a credited service photo where the copy names a service, and draws lists as a checklist. */
  member?: boolean;
  /** Drops the "Do you have Tidy?" line (card and visit confirmations). */
  noAsk?: boolean;
  lang?: 'en' | 'es';
  /** Icon tiles shown above the body copy. */
  facts?: TidyEmailFact[];
  heading?: string;
  eyebrow?: string;
  previewText?: string;
  bodyHtml: string;
  ctaUrl?: string;
  ctaLabel?: string;
  recipientContext?: string;
  /** Overrides the keyword-derived hero art. */
  art?: TidyEmailArt;
  artTopic?: string;
}

export function emailButton(url:string,label:string):string {
 const clean=label.replace(/&rarr;|&#8594;|→/g,'').replace(/&amp;/g,'&').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
 const lang=V3_BUTTONS.es.includes(clean)&&!V3_BUTTONS.en.includes(clean)?'es':'en';
 return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0"><tr><td>${anyButtonArt(url,clean,lang,V3_BUTTONS[lang])}</td></tr></table>`;
}

/** Image fills also work when a phone client strips CSS gradients.
 * No sender can control the surrounding email application's dark chrome. */
export function protectEmailAppearance(html: string): string {
  if (isReservationDesigned(html)) return html;
  if (html.includes(TIDY_EMAIL_VERSION)) return html;
  let next = html.replace(/data-tidy-email-version="[^"]*"/g, '').replace(/<html\b/i, `<html ${TIDY_EMAIL_VERSION}`);
  next = next.replace(/<(body|table|td|div|a)\b[^>]*>/gi, (tag, name: string) => {
    const style = tag.match(/\bstyle="([^"]*)"/i)?.[1] ?? '';
    const gold = /(?:background(?:-color)?\s*:\s*#(?:fccc00|f5c518)|bgcolor="#(?:fccc00|f5c518)|class="[^"]*tgold)/i.test(tag);
    if (name.toLowerCase() === 'a' && !gold) return tag;
    const color = gold ? '#f5c518' : '#ffffff';
    const image = gold ? TIDY_EMAIL_GOLD : TIDY_EMAIL_WHITE;
    const cleaned = style.replace(/background(?:-color|-image)?\s*:[^;]*(?:;|$)/gi, '').replace(/;+$/g, '');
    let result = tag.replace(/\s(?:style|bgcolor|background)="[^"]*"/gi, '');
    if (gold && !/class="[^"]*tgold/.test(result)) {
      result = /class="/.test(result) ? result.replace(/class="/, 'class="tgold ') : result.replace(/>$/, ' class="tgold">');
    }
    return result.replace(/>$/, ` bgcolor="${color}" background="${image}" style="${cleaned}${cleaned ? ';' : ''}background-color:${color};background-image:url('${image}');">`);
  });
  if (!next.includes('-webkit-text-fill-color')) {
    next = next.includes('</head>') ? next.replace('</head>', `${DARK_LOCK}</head>`) : `${DARK_LOCK}${next}`;
  }
  return next;
}

export function emailServiceStrip(): string {
  const dot = '<span style="color:#FCCC00;padding:0 10px">&#9679;</span>';
  return `<tr data-tidy-service-strip="true"><td class="tw tb" align="center" bgcolor="#ffffff" style="${W};border-bottom:1px solid #eef2f7;padding:12px 20px;font:700 10px Arial,sans-serif;letter-spacing:2px;text-transform:uppercase;color:#475569">Cleaning${dot}Lawn${dot}Car Care</td></tr>`;
}

export interface TidyEmailV2Options extends Omit<TidyEmailShellOptions,'bodyHtml'> {
 lang?:'en'|'es'; highlight?:string; summaryTitle?:string; sectionsHtml?:string;
 included?:string[]; notIncluded?:string[]; needs?:Array<{icon:string;text:string}>;
 rawIntroHtml?:string; rawSummaryHtml?:string; minimal?:boolean; viewUrl?:string;
 bodyHtml?:string; fluidReservation?:boolean;
}
const v2Icon:Record<TidyEmailIcon,string>={'calendar-days':'cal',car:'car',clock:'cal','credit-card':'lock',gift:'sparkles',hash:'clear',house:'bed',leaf:'grass','map-pin':'pin',ruler:'clear',sparkles:'sparkles','spray-can':'spray',star:'sparkles',tag:'clear'};
const safeText=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]??c));
const V3_ICON:Record<TidyEmailIcon,V3Icon>={'calendar-days':'calendar-check',car:'car-front',clock:'clock','credit-card':'credit-card',gift:'gift',hash:'receipt-text',house:'house',leaf:'leaf','map-pin':'map-pin',ruler:'circle-check',sparkles:'badge-check','spray-can':'badge-check',star:'badge-check',tag:'receipt-text'};
export function emailV2Summary(_title:string,facts:TidyEmailFact[]):string {
 return infoTable(facts.map(f=>({icon:V3_ICON[f.icon]??'circle-check',label:f.label,value:raw(f.value)})));
}
export function emailV2SummaryDark(title:string,facts:TidyEmailFact[]):string {
 return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#132B4F" style="background:#132B4F;border-radius:14px"><tr><td bgcolor="#1E6BF0" style="background:#1E6BF0;border-radius:14px 14px 0 0;padding:14px 20px;font:900 14px Montserrat,Arial,sans-serif;letter-spacing:2.5px;color:#FFFFFF">${title}</td></tr>${facts.map(f=>`<tr><td style="padding:14px 20px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="40" valign="top"><img src="${EMAIL_ICON_BASE}${v2Icon[f.icon]}.png" width="28" height="28" alt="" style="display:block;border:0"></td><td style="padding-left:6px;font:700 14px/1.35 Montserrat,Arial,sans-serif;color:#0B1F3A">${f.label}<br><span style="font-weight:500;color:#334155">${f.value}</span></td></tr></table></td></tr>`).join('')}</table>`;
}
export function emailV2Scope(opts:Pick<TidyEmailV2Options,'included'|'notIncluded'|'needs'|'lang'>):string {
 const es=opts.lang==='es',ic=(n:string,z:number)=>`<img src="${EMAIL_ICON_BASE}${n}.png" width="${z}" height="${z}" alt="" style="display:block;border:0">`;
 const card=(title:string,items:string[]|undefined,ok:boolean)=>items?.length?`<tr><td class="pad" style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="100%" valign="top" bgcolor="#F1F5FB" style="background:#F1F5FB;border-radius:12px;padding:18px 20px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td>${ic(ok?'checkcircle':'ban',26)}</td><td style="padding-left:10px;font:800 17px Montserrat,Arial,sans-serif;letter-spacing:2px;color:#0B1F3A">${title}</td></tr></table><table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:10px">${items.map(t=>ok?`<tr><td width="26" valign="top" style="padding:4px 0">${ic('check',20)}</td><td style="padding:4px 0;font:500 14px/1.4 Montserrat,Arial,sans-serif;color:#1F2937">${t}</td></tr>`:`<tr><td width="18" valign="top" style="padding:3px 0;font:500 14px Montserrat,Arial,sans-serif;color:#1F2937">&bull;</td><td style="padding:3px 0;font:500 14px/1.4 Montserrat,Arial,sans-serif;color:#1F2937">${t}</td></tr>`).join('')}</table></td></tr></table></td></tr>`:'';
 const needs=opts.needs?.length?`<tr><td class="pad" style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FEF7D9" style="background:#FEF7D9;border-radius:12px"><tr><td width="100%" style="padding:20px 14px 8px 24px;font:italic 800 21px Montserrat,Arial,sans-serif;color:#0B1F3A">${es?'DEBES':'YOU NEED TO'}</td></tr>${opts.needs.map(n=>`<tr><td width="100%" style="padding:8px 24px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="32" valign="top" style="width:32px">${ic(n.icon,32)}</td><td valign="middle" style="padding-left:12px;font:500 14px/1.4 Montserrat,Arial,sans-serif;color:#1F2937">${n.text}</td></tr></table></td></tr>`).join('')}<tr><td height="14" style="font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>`:'';
 return card(es?'INCLUIDO':'INCLUDED',opts.included,true)+card(es?'NO INCLUIDO':'NOT INCLUDED',opts.notIncluded,false)+needs;
}
/** Credited real service photo (PHOTO-CREDITS.md) for member emails whose copy names a service the hero does not already show. */
const SERVICE_BANNERS:Array<[RegExp,string,string,string]>=[
 [/\b(?:lawn|mow(?:ing|ed)?|turf|yard|grama)\b/i,'lawn','A freshly cut lawn in front of a white home','Grama recién cortada frente a una casa blanca'],
 [/\b(?:clean(?:ing|ed|s)?|limpieza)\b/i,'cleaning','A bright, clean kitchen','Una cocina limpia y luminosa'],
];
export function emailServiceBanner(copy:string,heroImage:string,es:boolean):string {
 const text=copy.replace(/<[^>]+>/g,' ');
 for(const [re,key,en,sp] of SERVICE_BANNERS){
  if(!re.test(text))continue;
  if(heroImage.includes(`/${key}`)||heroImage.includes(`%2F${key}`)||heroImage.includes(`%2Fincludes-${key}`))return '';
  return `<tr data-tidy-service-photo="${key}"><td class="pad" style="padding:22px 28px 0;font-size:0;line-height:0"><img data-tidy-photo="1" data-brand-edit="true" src="${PHOTO_BASE}includes-${key}-20261211.jpg" width="584" alt="${es?sp:en}" style="display:block;width:100%;height:auto;border:0;border-radius:14px"></td></tr>`;
 }
 return '';
}
export function tidyEmailV2(opts:TidyEmailV2Options):string {
  const lang=opts.lang??'en',es=lang==='es',topic=opts.artTopic??`${opts.heading??''} ${opts.eyebrow??''} ${opts.previewText??''}`;
 const selectedArt=opts.art??pickEmailArt(topic);
 const art=!opts.art&&selectedArt.image===visitEmailArt().image?visitEmailArt(lang):es&&selectedArt.altEs?{...selectedArt,alt:selectedArt.altEs}:selectedArt;
 const highlight=opts.highlight?emailPill(opts.highlight):'';
 const F=V3_STYLE.FONT;
 const intro=opts.rawIntroHtml??`${opts.eyebrow?`<div style="${V3_TYPE.tag};padding-bottom:15px">${opts.eyebrow}</div>`:''}${opts.heading?`<div style="${V3_TYPE.sub};padding-bottom:17px">${opts.heading}</div>`:''}${highlight}<div style="${V3_TYPE.body}">${opts.bodyHtml??''}</div>`;
 const facts=opts.facts??[];const summary=opts.rawSummaryHtml??(facts.length?emailV2Summary(opts.summaryTitle??(es?'RESUMEN':'SUMMARY'),facts):'');
 const banner=opts.member&&!opts.minimal&&!opts.fluidReservation?emailServiceBanner(`${opts.heading??''} ${opts.eyebrow??''} ${opts.bodyHtml??''} ${opts.rawIntroHtml??''}`,art.image,es):'';
 const cta=opts.ctaUrl?`<tr><td class="px" style="padding:0 36px 32px">${(()=>{const l=(opts.ctaLabel??(es?'Abrir Tidy':'Open Tidy')).replace(/&rarr;|&#8594;|→/g,'').replace(/&amp;/g,'&').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();const g=V3_BUTTONS.es.includes(l)&&!V3_BUTTONS.en.includes(l)?'es':lang;return anyButtonArt(opts.ctaUrl!,l,g,V3_BUTTONS[g]);})()}</td></tr>`:'';
 return emailV2Frame({lang,logo:TIDY_LOGO,viewUrl:opts.viewUrl??TIDY_SITE,preview:opts.previewText??opts.heading??'Tidy Home Concierge',heading:opts.heading??'Tidy Home Concierge',hero:art,heroPicked:true,minimal:opts.minimal,introHtml:intro,summaryHtml:summary,sectionsHtml:banner+(opts.sectionsHtml??'')+emailV2Scope(opts),ctaHtml:cta,member:opts.member,noAsk:opts.noAsk,footerContext:opts.recipientContext,fluidReservation:opts.fluidReservation});
}
/** Compatibility entry point: all existing callers now render V2, without changing delivery logic. */
export function tidyEmailShell(opts:TidyEmailShellOptions):string {
 const es=opts.lang ? opts.lang==='es' : /[áéíóúñ¿¡]|\b(?:tu visita|tu plan|bienvenid[oa]s?|confirma|reserva)\b/i.test(`${opts.heading??''} ${opts.eyebrow??''}`);
 return tidyEmailV2({...opts,lang:es?'es':'en',bodyHtml:opts.bodyHtml,minimal:/password|magic link|reset|sign.in link|contraseña|enlace de acceso/i.test(opts.heading??'')});
}
export function ensureTidyEmailBranding(html:string,subject?:string):string {
 if (html.includes(V3_MARK)) return html;
 if (isReservationDesigned(html) || html.includes('data-tidy-paperwork="true"')) return refreshEmailAssets(html);
 return brandHostedTemplate(html,subject??'Tidy').html;
}
/** The 70 approved member expansion designs (Dec 31 2026): sent exactly as imported, never reframed. */
export const isExpansionDesigned=(html:string)=>/\{\{\s*params\.asset_base_url\s*\}\}/.test(html)&&/\{\{\s*params\.unsubscribe_url\s*\}\}/.test(html);
export function isTidyEmailCompliant(html:string):boolean {
 if(html.includes(V3_MARK)||isExpansionDesigned(html))return true;
 if(isReservationDesigned(html))return true;
 if(html.includes('data-tidy-paperwork="true"'))return html.includes(TIDY_EMAIL_MARKER)&&html.includes(TIDY_LOGO)&&html.includes(TIDY_EMAIL_VERSION)&&html.includes('hello@jointidy.co');
 return false;
}
/** Historical API retained for callers; appearance is never recolored in V2. */
export function lightenEmailHtml(html:string):string {return html;}
export function brandHostedTemplate(html:string,heading:string):{html:string;changed:boolean;mode:'updated'|'wrapped'|'unchanged'} {
 if(html.includes(V3_MARK)||isExpansionDesigned(html))return {html,changed:false,mode:'unchanged'};
 if(isReservationDesigned(html)||html.includes('data-tidy-paperwork="true"')){const refreshed=refreshEmailAssets(html);return {html:refreshed,changed:refreshed!==html,mode:refreshed===html?'unchanged':'updated'};}
 const content=extractEmailContent(html);
 const minimal=/password|magic link|reset|sign.in link|contraseña|enlace de acceso/i.test(heading);
 const facts:TidyEmailFact[]=[];
 const fields:Array<[string,TidyEmailIcon,string,string]>=[['service_date','calendar-days','Day','Día'],['time_window','clock','Window','Horario'],['pro_name','house','Your Pro','Tu Pro'],['service_type','sparkles','Service','Servicio'],['amount_charged','credit-card','Amount paid','Importe pagado'],['next_billing_date','calendar-days','Next billing date','Próximo cobro']];
 const tokens=templateMergeTokens(html);
 for(const [token,icon,en,es] of fields){const match=tokens.find(t=>t.replace(/\s/g,'').startsWith('{{params.'+token+'}')||t.replace(/\s/g,'').startsWith('{{params.'+token+'|'));if(match)facts.push({icon,label:content.lang==='es'?' '+es:en,value:match});}
 const topic=facts.some(f=>f.label==='Day'||f.label==='Window')?'visit reminder':heading;
 const summaryTitle=/visit|visita|showing up/i.test(heading)?(content.lang==='es'?'TU VISITA':'YOUR VISIT'):(content.lang==='es'?'RESUMEN':'SUMMARY');
 const result=tidyEmailV2({heading:content.heading??heading,bodyHtml:(facts.length?emailV2Summary(summaryTitle,facts):'')+content.bodyHtml,lang:content.lang,previewText:heading,ctaUrl:content.ctaUrl,ctaLabel:content.ctaLabel,highlight:/payment.*(?:failed|issue)|action needed|pago.*(?:fall|problema)/i.test(heading)?(content.lang==='es'?'Acción necesaria':'Action needed'):undefined,minimal,artTopic:topic});
 const before=templateMergeTokens(html),after=templateMergeTokens(result);
 const missing=before.filter(t=>!after.includes(t));
 if(missing.length)throw new Error(`Email migration would drop merge fields: ${missing.join(', ')}`);
 return {html:result,changed:true,mode:'updated'};
}
