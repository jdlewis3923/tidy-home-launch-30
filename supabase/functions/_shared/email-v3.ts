/**
 * Tidy email design V3 (owner mockups "Tidy Email Mockups V3", Dec 22 2026).
 * One 420px card: navy header, hero art, white body, yellow pill button, navy footer.
 * Static headline art, header, buttons and taglines are images (exact Montserrat everywhere);
 * names, prices, dates and body copy are live text.
 */
export type Lang = 'en' | 'es';
export const V3_BASE = 'https://jointidy.co/email/v3/';
export const V3_MARK = 'data-tidy-email-v3="20261222"';

const C = {
  page: '#F3F4F8', bar: '#12244A', navy: '#1B2D55', body: '#263048', label: '#606C80',
  blue: '#2162CF', panel: '#E7EFFA', line: '#C9D8EE', yellow: '#FFC800', white: '#FFFFFF',
};
const FONT = "Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif";
/** Text-node escape: quotes stay literal so merge tags like default:"neighbor" survive. */
const escText = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] ?? c));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));
/** Text that may carry merge tags ({{ }}) or already-built inline markup is passed with raw(). */
type Txt = string | { raw: string };
const t = (s: Txt) => (typeof s === 'string' ? esc(s) : s.raw);
export const raw = (s: string) => ({ raw: s });
const img = (src: string, w: number, h: number, alt = '', style = '') =>
  `<img src="${src.startsWith('http') ? src : V3_BASE + src}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;border:0;outline:none;width:${w}px;height:${h}px;${style}">`;

export type Icon = 'user' | 'house' | 'map-pin' | 'receipt-text' | 'circle-check' | 'shield-check' | 'calendar-check' | 'clock' | 'info' | 'credit-card' | 'lock' | 'gift' | 'heart' | 'users' | 'camera' | 'cloud-drizzle' | 'leaf' | 'car-front' | 'file-text' | 'calendar-days' | 'badge-check';
const ico = (n: Icon, size = 14, color: 'blue' | 'navy' = 'blue') => img(`i-${n}-${color === 'blue' ? '2162CF' : '1C315F'}.png`, size, size);

// ───────── blocks (each returns <tr> rows of the 420px card) ─────────
export const row = (inner: string, pad = '0 26px') => `<tr><td class="px" style="padding:${pad}">${inner}</td></tr>`;
const space = (h: number) => `<tr><td style="height:${h}px;line-height:${h}px;font-size:0">&nbsp;</td></tr>`;

export const eyebrow = (s: Txt) => row(`<div style="font:700 7.5px/10px ${FONT};letter-spacing:.15em;text-transform:uppercase;color:${C.blue}">${t(s)}</div>`, '20px 26px 0');
export const h1 = (s: Txt, size = 28, top = 6) => row(`<div style="font:800 ${size}px/${Math.round(size * 1.12)}px ${FONT};color:${C.navy};letter-spacing:-.01em">${t(s)}</div>`, `${top}px 26px 0`);
export const h2 = (s: Txt, top = 16) => row(`<div style="font:800 21.7px/26px ${FONT};color:${C.navy}">${t(s)}</div>`, `${Math.max(0, top - 5)}px 26px 0`);
export const p = (s: Txt, top = 8) => row(`<div style="font:500 15.5px/21px ${FONT};color:${C.body};letter-spacing:-.15px">${t(s)}</div>`, `${top}px 26px 0`);

export interface InfoRow { icon: Icon; label: Txt; value: Txt }
/** Light-blue panel (or white outlined card) of label/value rows with hairlines between. */
export function infoTable(rows: InfoRow[], o: { outline?: boolean } = {}) {
  const box = o.outline ? `background:${C.white};border:1px solid #DCE3EE` : `background:${C.panel}`;
  const r = rows.map((x, i) => `<tr>
<td width="22" valign="top" style="width:22px;padding:${i ? 10 : 13}px 0 ${i === rows.length - 1 ? 13 : 10}px 0">${ico(x.icon)}</td>
<td valign="top" style="padding:${i ? 10 : 13}px 8px ${i === rows.length - 1 ? 13 : 10}px 0;font:500 11px/15px ${FONT};color:${C.label};white-space:nowrap">${t(x.label)}</td>
<td valign="top" align="right" width="175" style="width:175px;padding:${i ? 10 : 13}px 0 ${i === rows.length - 1 ? 13 : 10}px 0;font:700 12px/15px ${FONT};color:${C.navy};text-align:right">${t(x.value)}</td></tr>${i < rows.length - 1 ? `<tr><td colspan="3" style="height:1px;line-height:1px;font-size:0;background:${o.outline ? '#E3E8F0' : C.line}">&nbsp;</td></tr>` : ''}`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${box};border-radius:12px"><tr><td style="padding:0 13px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${r}</table></td></tr></table>`;
}

export const infoRows = (rows: InfoRow[], o: { outline?: boolean; top?: number } = {}) => row(infoTable(rows, o), `${o.top ?? 20}px 26px 0`);

/** Big number card: yellow (price, $0) or light blue (receipt, payment). */
export function statCard(big: Txt, label: Txt, icon: Icon, o: { tone?: 'yellow' | 'blue'; size?: number; top?: number; height?: number } = {}) {
  const bg = o.tone === 'blue' ? C.panel : C.yellow;
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};border-radius:14px"><tr>
<td valign="top" style="padding:${o.size && o.size < 50 ? 18 : 14}px 0 0 12px;height:${(o.height ?? 112) - 14}px;font:900 ${o.size ?? 64}px/1 ${FONT};color:${C.navy};letter-spacing:-.02em;white-space:nowrap">${t(big)}</td>
<td valign="top" width="156" style="width:156px;padding:16px 14px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td align="right" style="padding:0 6px 6px 0">${ico(icon, 18, 'navy')}</td></tr><tr><td style="font:700 13px/16px ${FONT};color:${C.navy};padding-right:18px">${t(label)}</td></tr></table></td></tr></table>`, `${o.top ?? 20}px 26px 0`);
}

/** Three icon tiles in one light-blue panel with dividers. */
export function iconTriple(items: Array<{ icon: Icon; label: Txt }>, top = 18) {
  const td = items.map((x, i) => `<td width="33%" align="center" valign="top" style="width:33%;padding:12px 0 12px;${i ? `border-left:1px solid ${C.line};` : ''}"><table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td align="center">${ico(x.icon, 18, 'navy')}</td></tr></table><div style="margin-top:6px;font:500 10.5px/13px ${FONT};color:${C.navy};text-align:center;white-space:nowrap">${t(x.label)}</div></td>`).join('');
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.panel};border-radius:12px"><tr>${td}</tr></table>`, `${top}px 26px 0`);
}

/** Two-step timeline: round icon, bold title, grey line under. */
export function steps(items: Array<{ disc: string; title: Txt; sub: Txt }>, top = 12) {
  const r = items.map((x, i) => `<tr><td width="48" valign="top" style="width:48px;padding:0">${img(x.disc, 36, 36)}${i < items.length - 1 ? `<div style="width:1px;height:22px;background:#D6DEEA;margin:2px 0 0 18px;font-size:0;line-height:0">&nbsp;</div>` : ''}</td>
<td valign="top" style="padding:${i ? 0 : 0}px 0 ${i < items.length - 1 ? 14 : 0}px 0"><div style="font:800 14px/18px ${FONT};color:${C.navy}">${t(x.title)}</div><div style="font:500 11.5px/15px ${FONT};color:${C.label};margin-top:1px">${t(x.sub)}</div></td></tr>`).join('');
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${r}</table>`, `${top}px 26px 0`);
}

/** Light-blue callout with a white round icon, bold line and a sub line. */
export function callout(disc: string, title: Txt, sub: Txt, top = 20) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.panel};border-radius:12px"><tr>
<td width="44" valign="middle" style="width:44px;padding:12px 0 12px 12px">${img(disc, 32, 32)}</td>
<td valign="middle" style="padding:12px 12px 12px 10px"><div style="font:800 12.5px/16px ${FONT};color:${C.navy}">${t(title)}</div><div style="font:500 11.5px/15px ${FONT};color:${C.body};margin-top:2px">${t(sub)}</div></td></tr></table>`, `${top}px 26px 0`);
}

/** Date card (visit tomorrow / confirm your day): yellow date block + window. */
export function dateCard(mon: Txt, day: Txt, windowLabel: Txt, window: Txt, service: Txt, top = 20) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.panel};border-radius:12px"><tr>
<td width="88" valign="top" style="width:88px;padding:8px 0 8px 8px"><table role="presentation" width="88" cellpadding="0" cellspacing="0" style="background:${C.yellow};border-radius:6px;width:88px"><tr><td align="center" style="padding:12px 0 0;font:700 11px/12px ${FONT};color:${C.navy};text-transform:uppercase">${t(mon)}</td></tr><tr><td align="center" style="padding:2px 0 14px;font:800 40px/46px ${FONT};color:${C.navy}">${t(day)}</td></tr></table></td>
<td valign="middle" style="padding:12px 12px 12px 16px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="middle" style="padding:0 6px 0 0">${ico('clock', 12)}</td><td style="font:700 7.5px/10px ${FONT};letter-spacing:.08em;text-transform:uppercase;color:${C.blue}">${t(windowLabel)}</td></tr></table>
<div style="font:800 22px/28px ${FONT};color:${C.navy};margin-top:4px;white-space:nowrap">${t(window)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:4px"><tr><td valign="middle" style="padding:0 6px 0 0">${ico('house', 12)}</td><td style="font:600 11.5px/15px ${FONT};color:${C.navy}">${t(service)}</td></tr></table></td></tr></table>`, `${top}px 26px 0`);
}

/** Dark card with two amounts and a round arrow between (price change, give/get). */
export function pairCard(a: { label: Txt; value: Txt }, b: { label: Txt; value: Txt }, top = 20, upper = false) {
  const lab = (s: Txt) => `<div style="font:600 ${upper ? '9px' : '11px'}/14px ${FONT};color:${C.white};${upper ? 'letter-spacing:.06em;text-transform:uppercase' : ''}">${t(s)}</div>`;
  const num = (s: Txt, c: string) => `<div style="font:900 56px/62px ${FONT};color:${c};letter-spacing:-.03em;white-space:nowrap">${t(s)}</div>`;
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bar};border-radius:14px"><tr>
<td width="50%" valign="top" style="width:50%;padding:14px 0 18px 16px">${lab(a.label)}${num(a.value, C.white)}</td>
<td valign="top" style="padding:14px 0 18px 0;border-left:1px solid rgba(255,255,255,.22)"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td colspan="2" style="padding:0 0 0 16px">${lab(b.label)}</td></tr><tr><td valign="middle" width="20" style="width:20px;padding:0 0 0 0">${img('arrow-disc.png', 20, 20, '', 'margin-left:-10px')}</td><td valign="middle" style="padding:0 0 0 0">${num(b.value, C.yellow)}</td></tr></table></td></tr></table>`, `${top}px 26px 0`);
}

/** Service tile: rounded photo left, icon + caps title + line right (membership scope). */
export function serviceTile(photo: string, icon: Icon, title: Txt, sub: Txt, top = 10) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.panel};border-radius:12px"><tr>
<td width="148" valign="middle" style="width:148px;padding:6px 0 6px 6px">${img(photo, 136, 89, '', 'border-radius:8px')}</td>
<td valign="top" style="padding:12px 12px 10px 10px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="middle" style="padding:0 6px 0 0">${ico(icon, 14)}</td><td style="font:800 20px/24px ${FONT};color:${C.navy}">${t(title)}</td></tr></table>
<div style="font:500 11.5px/15px ${FONT};color:${C.body};margin-top:8px">${t(sub)}</div></td></tr></table>`, `${top}px 26px 0`);
}

/** Photo report tile (visit complete). */
export function photoReport(photo: string, label: Txt, title: Txt, top = 20) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.panel};border-radius:12px"><tr>
<td width="126" valign="middle" style="width:126px;padding:6px 0 6px 6px">${img(photo, 113, 88, '', 'border-radius:8px')}</td>
<td valign="middle" style="padding:10px 12px 10px 12px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="middle" style="padding:0 6px 0 0">${ico('camera', 13)}</td><td style="font:700 7.5px/10px ${FONT};letter-spacing:.08em;text-transform:uppercase;color:${C.blue}">${t(label)}</td></tr></table>
<div style="font:800 19px/22px ${FONT};color:${C.navy};margin-top:8px;padding-right:30px">${t(title)}</div></td></tr></table>`, `${top}px 26px 0`);
}

/** Schedule line: white day badge + icon + service (your month). */
export function scheduleRow(day: Txt, icon: Icon, label: Txt, top = 8) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.panel};border-radius:10px"><tr>
<td width="56" valign="middle" style="width:56px;padding:6px 0 6px 8px"><table role="presentation" width="46" cellpadding="0" cellspacing="0" style="background:${C.white};border-radius:7px;width:46px"><tr><td align="center" style="height:42px;font:800 22px/42px ${FONT};color:${C.navy}">${t(day)}</td></tr></table></td>
<td valign="middle" style="padding:0 12px 0 8px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="middle" style="padding:0 10px 0 0">${ico(icon, 16)}</td><td style="font:700 14.5px/18px ${FONT};color:${C.navy}">${t(label)}</td></tr></table></td></tr></table>`, `${top}px 26px 0`);
}

/** Five outlined stars 1–5 with ends labels (rate your visit). Each star links to its score. */
export function stars(links: string[], low: Txt, high: Txt, top = 20) {
  const td = [1, 2, 3, 4, 5].map((n) => `<td width="20%" align="center" style="width:20%;padding:12px 0 0"><a href="${links[n - 1] ?? links[0]}" style="text-decoration:none">${img('star.png', 42, 42, `${n}`)}</a><div style="font:700 11px/14px ${FONT};color:${C.navy};margin-top:6px">${n}</div></td>`).join('');
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.panel};border-radius:12px"><tr>${td}</tr>
<tr><td colspan="5" style="padding:10px 12px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font:500 9.5px/12px ${FONT};color:${C.label}">${t(low)}</td><td align="right" style="font:500 9.5px/12px ${FONT};color:${C.label};text-align:right">${t(high)}</td></tr></table></td></tr></table>`, `${top}px 26px 0`);
}

/** Notice title: round light-blue icon tile beside a big two-line heading. */
export function noticeTitle(tile: string, title: Txt, top = 22) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="54" valign="top" style="width:54px;padding:4px 0 0">${img(tile, 44, 44)}</td>
<td valign="top" style="font:800 28px/30px ${FONT};color:${C.navy}">${t(title)}</td></tr></table>`, `${top}px 26px 0`);
}

/** Yellow pill button. Label art is an image (exact type); alt carries the label. */
export const buttonSlug = (label: string) => label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const buttonArt = (url: string, label: string, lang: Lang) => `<a href="${url}" style="display:block;text-decoration:none">${img(`btn-${lang}-${buttonSlug(label)}.png`, 370, 44, label, 'width:100%;max-width:370px;height:auto')}</a>`;
export function button(url: string, label: string, lang: Lang, top = 20) {
  return row(buttonArt(url, label, lang), `${top}px 26px 0`);
}

export const photo = (src: string, w: number, h: number, alt = '') => `<tr><td style="padding:0;font-size:0;line-height:0">${img(src, w, h, alt, 'width:100%;height:auto')}</td></tr>`;

// ───────── frame ─────────
export interface FrameOpts {
  lang: Lang; title: string; preview: string; hero?: string; body: string;
  /** Owner mail: footer reads "New Tidy reservation / Tidy Operations". */
  owner?: boolean; viewUrl?: string; prefsUrl?: string;
}
export function frame(o: FrameOpts) {
  const es = o.lang === 'es';
  const tag = o.owner ? (es ? 'tag-owner-es.png' : 'tag-owner-en.png') : (es ? 'tag-es.png' : 'tag-en.png');
  const tagW = o.owner ? (es ? 164 : 183) : (es ? 204 : 189);
  const tagAlt = o.owner ? (es ? 'Nueva reserva Tidy' : 'New Tidy reservation') : (es ? 'Más vida. Menos tareas.' : 'More life. Less chores.');
  const team = o.owner ? (es ? 'Operaciones Tidy' : 'Tidy Operations') : (es ? 'Atención al Cliente de Tidy Home Concierge' : 'Tidy Home Concierge Customer Service');
  const link = (h: string, s: string) => `<a href="${h}" style="color:${C.white};text-decoration:none">${s}</a>`;
  return `<!doctype html>
<html lang="${o.lang}" ${V3_MARK}>
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${escText(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800;900&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light only}
body{margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;text-size-adjust:100%}
a{text-decoration:none}
@media (max-width:440px){.card{width:100%!important}}
</style>
</head>
<body style="margin:0;padding:0;background:${C.page}" bgcolor="${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escText(o.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.page}" style="background:${C.page}"><tr><td align="center" style="padding:0">
<table class="card" role="presentation" width="420" cellpadding="0" cellspacing="0" bgcolor="${C.white}" style="width:420px;max-width:420px;background:${C.white}">
<tr><td style="padding:0;font-size:0;line-height:0;background:${C.bar}"><a href="https://jointidy.co">${img('header.png', 420, 67, 'Tidy Home Concierge', 'width:100%;height:auto')}</a></td></tr>
${o.hero ?? ''}
${o.body}
${space(22)}
<tr><td class="px" style="background:${C.bar};padding:16px 26px 20px">
${img(tag, tagW, 22, tagAlt, `width:${tagW}px;height:auto`)}
<div style="margin-top:7px;font:600 8.5px/12px ${FONT};color:${C.white}">${team}</div>
<div style="margin-top:5px;font:700 8.5px/12px ${FONT};color:${C.white}">${link('https://jointidy.co', 'jointidy.co')} &nbsp;·&nbsp; ${link('https://jointidy.co/help', es ? 'Ayuda' : 'Help')} &nbsp;·&nbsp; ${link('https://jointidy.co/privacy', es ? 'Privacidad' : 'Privacy')}</div>
<div style="margin-top:8px;font:500 6.5px/9px ${FONT};color:${C.white}">© 2026 Tidy Home Concierge LLC · ${link(o.prefsUrl ?? 'https://jointidy.co/account', es ? 'Preferencias de correo' : 'Email preferences')}</div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

// ───────── generic V3 page for emails without their own mockup ─────────
/** HTML pill for a label that has no button art: same yellow pill, live Montserrat label, arrow art. */
export const pillArt = (url: string, label: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.yellow};border-radius:22px"><tr>
<td align="center" style="height:44px;padding:0 0 0 40px"><a href="${url}" style="display:block;font:800 14px/44px ${FONT};color:${C.navy};text-decoration:none">${esc(label)}</a></td>
<td width="40" valign="middle" style="width:40px;padding:0 14px 0 0"><a href="${url}">${img('arrow-navy.png', 14, 14)}</a></td></tr></table>`;
export const pillButton = (url: string, label: string, top = 20) => row(pillArt(url, label), `${top}px 26px 0`);
/** Button markup for content cells: label art when the label has art, else the live pill. */
export function anyButtonArt(url: string, label: string, lang: Lang, known: string[]) {
  const clean = label.replace(/&rarr;|&#8594;|→/g, '').replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return known.includes(clean) ? buttonArt(url, clean, lang) : pillArt(url, clean);
}
export type StripPhoto = 'house' | 'door' | 'aerial';
/** Pick the notice photo strip from the email's topic. */
export function stripFor(topic: string): StripPhoto {
  if (/pay|card|bill|receipt|charge|plan|member|pago|tarjeta|recibo|membres|cancel|pause|pausa/i.test(topic)) return 'aerial';
  if (/access|door|key|gate|home|clean|acceso|puerta|limpieza|hogar/i.test(topic)) return 'door';
  return 'house';
}
export const stripRow = (f: StripPhoto) => `<tr><td style="padding:0;font-size:0;line-height:0">${img(`strip-${f}.jpg`, 420, f === 'aerial' ? 169 : f === 'door' ? 105 : 106, '', 'width:100%;height:auto')}</td></tr>`;
/** Wraps existing builder markup (intro, facts, sections) in the V3 card. */
export function genericV3(o: { lang: Lang; title: string; preview: string; strip?: StripPhoto | null; contentHtml: string; owner?: boolean }) {
  const body = `<tr><td class="px" style="padding:22px 26px 0;font:500 15.5px/21px ${FONT};color:${C.body}">${o.contentHtml}</td></tr>`;
  return frame({ lang: o.lang, title: o.title, preview: o.preview, hero: o.strip ? stripRow(o.strip) : '', body, owner: o.owner });
}
export const V3_STYLE = { ...C, FONT };
