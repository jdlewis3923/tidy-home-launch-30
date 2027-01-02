/**
 * Tidy email design V3 — owner-approved "Tidy Email Mockups V3" (Dec 22 2026), built 1:1 from the
 * owner's V3 reference renderer (render-reference.js): one 600px card, Midnight header, photo-led hero,
 * white body, 528×64 yellow pill, Midnight footer. Every coordinate below is the renderer's CSS-pixel
 * geometry. Headline art, header, pills, icons and taglines are 2× images made by that renderer from the
 * original photos and fonts; names, prices, dates and body copy are live text.
 */
export type Lang = 'en' | 'es';
export const V3_BASE = 'https://jointidy.co/email/v3/';
export const V3_MARK = 'data-tidy-email-v3="20261222"';

/** Colors and fonts from the V3 handoff. */
const C = {
  mid: '#122449', navy: '#1D3466', yellow: '#FFC800', blue: '#1B63D6', sky: '#E6EFFA', deep: '#C9DCF3',
  white: '#FFFFFF', slate: '#5B6B8C', line: '#E3E8F1', page: '#F2F4F7',
};
const FONT = "Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif";
const escText = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] ?? c));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));
type Txt = string | { raw: string };
const t = (s: Txt) => (typeof s === 'string' ? esc(s) : s.raw);
export const raw = (s: string) => ({ raw: s });
const plainOf = (s: Txt) => (typeof s === 'string' ? s : s.raw.replace(/<[^>]+>/g, ''));
const img = (src: string, w: number, h: number, alt = '', style = '') =>
  `<img src="${src.startsWith('http') ? src : V3_BASE + src}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;border:0;outline:none;width:${w}px;height:${h}px;${style}">`;
const tbl = (inner: string, style = '', attrs = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${attrs} style="border-collapse:separate;${style}">${inner}</table>`;
const f = (w: number, size: number, lh: number, color: string, extra = '') => `font-family:${FONT};font-weight:${w};font-size:${size}px;line-height:${lh}px;color:${color};${extra}`;

/** Icon names kept from earlier builders, mapped onto the V3 line-icon family. */
export type Icon = 'user' | 'house' | 'map-pin' | 'receipt-text' | 'circle-check' | 'shield-check' | 'calendar-check' | 'clock' | 'info' | 'credit-card' | 'lock' | 'gift' | 'heart' | 'users' | 'camera' | 'cloud-drizzle' | 'leaf' | 'car-front' | 'file-text' | 'calendar-days' | 'badge-check' | 'arrow';
const ICON: Record<Icon, string> = {
  user: 'user', house: 'home', 'map-pin': 'pin', 'receipt-text': 'receipt', 'circle-check': 'check', 'shield-check': 'shield', 'calendar-check': 'calendar',
  'calendar-days': 'calendar', clock: 'clock', info: 'info', 'credit-card': 'card', lock: 'lock', gift: 'gift', heart: 'heart', users: 'people', camera: 'camera',
  'cloud-drizzle': 'weather', leaf: 'leaf', 'car-front': 'car', 'file-text': 'receipt', 'badge-check': 'check', arrow: 'arrow',
};
const ico = (n: Icon, size: number, color: 'blue' | 'navy' = 'blue') => img(`i-${ICON[n]}-${color}.png`, size, size);
/** The renderer's iconFor(): a pair row picks its icon from its label. */
export function iconFor(label: string): Icon {
  const s = label.toLowerCase();
  return /zip|ubicaci/.test(s) ? 'map-pin' : /arrival|horario|window/.test(s) ? 'clock' : /date|visit|visita|fecha|próxima/.test(s) ? 'calendar-check'
    : /card|tarjeta|payment method|método/.test(s) ? 'credit-card' : /paid|pago|price|precio|amount|saldo|credit|crédito|total|membership|membresía/.test(s) ? 'receipt-text'
    : /customer|cliente|pro asignado|assigned/.test(s) ? 'user' : /service|servicio|plan/.test(s) ? 'house' : /status|estado/.test(s) ? 'info' : 'circle-check';
}

/** Estimated Montserrat 800 width (em) for fit-to-width display numbers. */
const em = (s: string) => [...s].reduce((a, ch) => a + (/[0-9$]/.test(ch) ? 0.69 : /[.,]/.test(ch) ? 0.3 : /\s/.test(ch) ? 0.28 : /[−–-]/.test(ch) ? 0.45 : /[A-Z]/.test(ch) ? 0.75 : 0.62), 0);
const fit = (s: string, width: number, max: number) => Math.max(10, Math.min(max, Math.floor(width / Math.max(em(s), 0.1))));
/** Rough line count for wrapped text (used only to size decorative connectors and panel heights). */
const lines = (s: Txt, width: number, size: number, k = 0.56) => Math.max(1, Math.ceil(plainOf(s).length * size * k / width));

// ───────── blocks: each returns one <tr> of the 600px card, with the renderer's trailing gap below ─────────
/** Content row on the 36px side margins; `bottom` is the space before the next block. */
export const row = (inner: string, bottom = 0, top = 0) => `<tr><td class="px" style="padding:${top}px 36px ${bottom}px 36px">${inner}</td></tr>`;
export const gap = (h: number) => (h > 0 ? `<tr><td style="height:${h}px;line-height:${h}px;font-size:0">&nbsp;</td></tr>` : '');

/** Tracked caps label (11px 700 Blue, +1.4px). */
export const label = (s: Txt, bottom = 0) => row(`<div style="${f(700, 11, 14, C.blue, 'letter-spacing:1.4px;text-transform:uppercase')}">${t(s)}</div>`, bottom);
/** Section headline (31px 800, line 1.12), 17px after. */
export const sub = (s: Txt, bottom = 17) => row(`<div style="${f(800, 31, 35, C.navy)}">${t(s)}</div>`, bottom);
/** Body copy (22px 500 Navy, line 1.36), 26px after. */
export const text = (s: Txt, bottom = 26) => row(`<div style="${f(500, 22, 30, C.navy)}">${t(s)}</div>`, bottom);
/** Plain title page (receipt, alert, membership notice): tag 29px above a 40–43px 800 title, 20px after. */
export function plain(title: Txt, tag: Txt, size = 40) {
  return row(`<div style="${f(700, 11, 14, C.blue, 'letter-spacing:1.4px;text-transform:uppercase')}">${t(tag)}</div><div style="padding-top:15px;${f(800, size, Math.round(size * 1.1), C.navy)}">${t(title)}</div>`, 20);
}

/** Big amount card (yellow or sky, 160 high): fitted number left, icon top right, bold line right. */
export function amount(big: string, caption: Txt, icon: Icon, bg: 'yellow' | 'sky' = 'yellow') {
  const size = fit(big, 263, 93);
  return row(tbl(`<tr>
<td valign="top" width="290" style="width:290px;height:136px;padding:${24 + Math.max(0, Math.round((93 - size) * 0.35))}px 0 0 15px;${f(800, size, size, C.navy, 'white-space:nowrap')}">${esc(big)}</td>
<td valign="top" style="padding:17px 0 0 15px">${tbl(`<tr><td align="right" style="padding:0 30px 10px 0">${ico(icon, 32, 'navy')}</td></tr><tr><td style="padding:0 20px 0 0;${f(700, 19, 23, C.navy)}">${t(caption)}</td></tr>`)}</td>
</tr>`, `background:${bg === 'yellow' ? C.yellow : C.sky};border-radius:24px`, ` bgcolor="${bg === 'yellow' ? C.yellow : C.sky}"`), 26);
}

/** Two amounts on Midnight (price change, give/get) with the round arrow between. */
export function money2(a: string, b: string, labels: [Txt, Txt]) {
  const half = (lab: Txt, v: string, color: string) => `<td valign="top" width="245" style="width:245px;padding:19px 0 0 22px;height:145px">
<div style="${f(700, 15, 19, C.sky)}">${t(lab)}</div><div style="padding-top:15px;${f(800, fit(v, 220, 76), fit(v, 220, 76), color, 'white-space:nowrap')}">${esc(v)}</div></td>`;
  return row(tbl(`<tr>${half(labels[0], a, C.white)}
<td width="38" valign="top" style="width:38px;padding:30px 0 0"><div style="margin:0 auto;width:1px;height:39px;background:${C.deep};font-size:0;line-height:0">&nbsp;</div>${img('b19w-arrow.png', 38, 38, '→')}<div style="margin:0 auto;width:1px;height:29px;background:${C.deep};font-size:0;line-height:0">&nbsp;</div></td>
${half(labels[1], b, C.yellow)}</tr>`, `background:${C.mid};border-radius:25px`, ` bgcolor="${C.mid}"`), 26);
}

export interface InfoRow { icon?: Icon; label: Txt; value: Txt }
/** Label/value rows on Sky (or white with a hairline), icon per row, Deep dividers. */
export function infoTable(rowsIn: InfoRow[], o: { white?: boolean } = {}) {
  const r = rowsIn.map((x, i) => `<tr>
<td width="34" valign="top" style="width:34px;padding:${i ? 12 : 12}px 0 0 18px">${ico(x.icon ?? iconFor(plainOf(x.label)), 24)}</td>
<td valign="top" style="padding:11px 10px 13px 10px;${f(600, 16, 22, C.slate)}">${t(x.label)}</td>
<td valign="top" align="right" width="246" style="width:246px;padding:11px 18px 13px 0;text-align:right;${f(700, 17, 23, C.navy)}">${t(x.value)}</td></tr>${i < rowsIn.length - 1 ? `<tr><td colspan="3" style="padding:0 18px"><div style="height:1px;background:${C.deep};font-size:0;line-height:0">&nbsp;</div></td></tr>` : ''}`).join('');
  return tbl(`<tr><td style="padding:10px 0">${tbl(r)}</td></tr>`, o.white ? `background:${C.white};border:1.2px solid ${C.line};border-radius:20px` : `background:${C.sky};border-radius:20px`, ` bgcolor="${o.white ? C.white : C.sky}"`);
}
export const pairs = (rowsIn: InfoRow[], o: { white?: boolean } = {}) => row(infoTable(rowsIn, o), 26);

/** Three (or n) icon columns on Sky with Deep dividers (trust strip). */
export function strip(items: Array<[Icon, Txt]>) {
  const w = Math.floor(528 / items.length);
  const td = items.map(([i, s], k) => `<td width="${w}" align="center" valign="top" style="width:${w}px;padding:14px 10px 16px;${k ? `border-left:1px solid ${C.deep};` : ''}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td>${ico(i, 30, 'navy')}</td></tr></table>
<div style="padding-top:10px;text-align:center;${f(600, 15, 20, C.navy)}">${t(s)}</div></td>`).join('');
  return row(tbl(`<tr>${td}</tr>`, `background:${C.sky};border-radius:22px`, ` bgcolor="${C.sky}"`), 25);
}

/** Timeline: round icon (first yellow, rest Sky), bold title, slate line, connector. */
export function steps(items: Array<[Icon, Txt, Txt]>) {
  const r = items.map(([i, title, body], k) => {
    const h = 51 + lines(body, 438, 18) * 24;
    return `<tr><td width="68" valign="top" style="width:68px;padding:5px 0 0">${img(`b26${k === 0 ? 'y' : 's'}-${ICON[i]}.png`, 52, 52)}${k < items.length - 1 ? `<div style="margin:2px 0 0 25px;width:2px;height:${Math.max(5, h - 58)}px;background:${C.deep};font-size:0;line-height:0">&nbsp;</div>` : ''}</td>
<td valign="top" style="padding:3px 0 ${k < items.length - 1 ? 11 : 0}px 0"><div style="${f(800, 21, 26, C.navy)}">${t(title)}</div><div style="padding-top:2px;${f(500, 18, 24, C.slate)}">${t(body)}</div></td></tr>`;
  }).join('');
  return row(tbl(r), 19);
}

/** Sky notice line: white round icon, bold title, body. */
export function notice(i: Icon, title: Txt, body: Txt) {
  return row(tbl(`<tr><td width="76" valign="top" style="width:76px;padding:11px 0 0 12px">${img(`b25w-${ICON[i]}.png`, 50, 50)}</td>
<td valign="top" style="padding:15px 29px 17px 0"><div style="${f(800, 19, 24, C.navy)}">${t(title)}</div><div style="padding-top:4px;${f(500, 18, 23, C.navy)}">${t(body)}</div></td></tr>`, `background:${C.sky};border-radius:18px`, ` bgcolor="${C.sky}"`), 24);
}

/** Service / payment notice title: Sky round icon beside a 40px 800 title. */
export function status(i: Icon, title: Txt) {
  const n = lines(title, 449, 40, 0.62);
  return row(tbl(`<tr><td width="75" valign="top" style="width:75px;padding:2px 0 0">${img(`b31s-${ICON[i]}.png`, 62, 62)}</td>
<td valign="top" style="padding:4px 0 0;${f(800, 40, 42, C.navy)}">${t(title)}</td></tr>`), n > 1 ? 22 : Math.max(0, 79 - 4 - 42));
}

/** Date panel: yellow month/day block, arrival window, service. */
export function datePanel(mon: Txt, day: Txt, winLabel: Txt, win: Txt, service: Txt) {
  const w = plainOf(win), size = fit(w || 'x', 351, 33);
  return row(tbl(`<tr>
<td width="137" valign="top" style="width:137px;padding:12px 0 12px 12px">${tbl(`<tr><td align="center" style="height:128px;padding:0;vertical-align:top"><div style="padding-top:11px;text-align:center;${f(800, 16, 20, C.navy, 'text-transform:uppercase')}">${t(mon)}</div><div style="padding-top:3px;text-align:center;${f(800, 65, 70, C.navy)}">${t(day)}</div></td></tr>`, `width:125px;background:${C.yellow};border-radius:17px`, ` bgcolor="${C.yellow}" width="125"`)}</td>
<td valign="top" style="padding:22px 12px 0 23px">
${tbl(`<tr><td width="29" valign="top" style="width:29px">${ico('clock', 22)}</td><td valign="middle" style="${f(800, 12, 22, C.blue, 'text-transform:uppercase')}">${t(winLabel)}</td></tr>`, '', '')}
<div style="padding-top:9px;${f(800, size, size + 4, C.navy, 'white-space:nowrap')}">${t(win)}</div>
${tbl(`<tr><td width="30" valign="top" style="width:30px;padding-top:${Math.max(4, 48 - size - 4)}px">${ico('house', 22)}</td><td valign="top" style="padding-top:${Math.max(4, 48 - size - 4) + 2}px;${f(600, 17, 21, C.navy)}">${t(service)}</td></tr>`)}
</td></tr>`, `background:${C.sky};border-radius:24px`, ` bgcolor="${C.sky}"`), 28);
}

/** 05 service row: rounded photo, icon + caps title, line. */
export function serviceRow(photo: string, i: Icon, head: Txt, line: Txt) {
  return row(tbl(`<tr><td width="203" valign="top" style="width:203px;padding:8px 0 8px 8px">${img(photo, 195, 127)}</td>
<td valign="top" style="padding:12px 20px 0 15px">${tbl(`<tr><td width="34" valign="top" style="width:34px;padding-top:3px">${ico(i, 25)}</td><td valign="top" style="${f(800, 32, 38, C.navy)}">${t(head)}</td></tr>`)}<div style="padding-top:13px;${f(500, 18, 22, C.navy)}">${t(line)}</div></td></tr>`, `background:${C.sky};border-radius:21px`, ` bgcolor="${C.sky}"`), 12);
}

/** 08 photo report card. */
export function photoReport(photo: string, tag: Txt, title: Txt) {
  return row(tbl(`<tr><td width="178" valign="top" style="width:178px;padding:10px 0 10px 10px">${img(photo, 160, 126, '', 'border-radius:16px;object-fit:cover')}</td>
<td valign="top" style="padding:18px 25px 0 8px">${tbl(`<tr><td width="35" valign="top" style="width:35px">${ico('camera', 25)}</td><td valign="middle" style="${f(800, 12, 25, C.blue, 'text-transform:uppercase')}">${t(tag)}</td></tr>`)}<div style="padding-top:12px;${f(800, 28, 31, C.navy)}">${t(title)}</div></td></tr>`, `background:${C.sky};border-radius:22px`, ` bgcolor="${C.sky}"`), 26);
}

/** 10 five stars on Sky, each a one-tap link, with end labels. */
export function stars(links: string[], low: Txt, high: Txt) {
  const td = [1, 2, 3, 4, 5].map((n) => `<td width="103" align="center" valign="top" style="width:103px;padding:16px 0 0"><a href="${links[n - 1] ?? links[0]}" style="text-decoration:none">${img('star.png', 64, 64, `${n}`)}</a><div style="padding-top:7px;${f(800, 19, 22, C.navy)}">${n}</div></td>`).join('');
  return row(tbl(`<tr><td style="padding:0 21px">${tbl(`<tr>${td}</tr>`)}</td></tr><tr><td style="padding:14px 15px 15px">${tbl(`<tr><td style="${f(600, 14, 18, C.slate)}">${t(low)}</td><td align="right" style="text-align:right;${f(600, 14, 18, C.slate)}">${t(high)}</td></tr>`)}</td></tr>`, `background:${C.sky};border-radius:24px`, ` bgcolor="${C.sky}"`), 25);
}

/** 14 schedule line: white day badge, icon, service. */
export function scheduleRow(day: Txt, i: Icon, s: Txt) {
  return row(tbl(`<tr><td width="84" valign="top" style="width:84px;padding:9px 0 9px 11px">${tbl(`<tr><td align="center" style="height:61px;text-align:center;${f(800, 36, 61, C.navy)}">${t(day)}</td></tr>`, `width:73px;background:${C.white};border-radius:13px`, ` bgcolor="${C.white}" width="73"`)}</td>
<td width="42" valign="middle" style="width:42px;padding:0 0 0 21px">${ico(i, 28)}</td><td valign="middle" style="padding:0 16px 0 14px;${f(700, 22, 27, C.navy)}">${t(s)}</td></tr>`, `background:${C.sky};border-radius:18px`, ` bgcolor="${C.sky}"`), 11);
}

/** Display headline art (05) placed on the body. */
export const headArt = (file: string, w: number, h: number, alt: string, bottom = 30) => row(img(file, w, h, alt, 'width:100%;max-width:528px;height:auto'), bottom);

/** Yellow pill (528×64). Label art is an image (exact type); alt carries the label. */
export const buttonSlug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const buttonArt = (url: string, s: string, lang: Lang) => `<a href="${url}" style="display:block;text-decoration:none">${img(`btn-${lang}-${buttonSlug(s)}.png`, 528, 64, s, 'width:100%;max-width:528px;height:auto')}</a>`;
export const button = (url: string, s: string, lang: Lang) => row(buttonArt(url, s, lang), 32);

/** Full-width hero art (header excluded) and the renderer's gap below it. */
export const hero = (file: string, h: number, alt: string, after: number) => `<tr><td style="padding:0;font-size:0;line-height:0">${img(file, 600, h, alt, 'width:100%;height:auto')}</td></tr>${gap(after)}`;

// ───────── frame ─────────
export interface FrameOpts {
  lang: Lang; title: string; preview: string; hero?: string; body: string;
  /** Owner mail: footer reads "New Tidy reservation / Tidy Operations". */
  owner?: boolean; viewUrl?: string; prefsUrl?: string;
  /** Space between the header and the first body block when there is no hero. */
  top?: number;
}
const TAG_W: Record<string, number> = { 'tag-en': 273, 'tag-es': 293, 'tag-owner-en': 263, 'tag-owner-es': 236 };
export function frame(o: FrameOpts) {
  const es = o.lang === 'es';
  const tag = `tag-${o.owner ? 'owner-' : ''}${o.lang}`;
  const tagAlt = o.owner ? (es ? 'Nueva reserva Tidy' : 'New Tidy reservation') : (es ? 'Más vida. Menos tareas.' : 'More life. Less chores.');
  const team = o.owner ? (es ? 'Operaciones Tidy' : 'Tidy Operations') : (es ? 'Atención al Cliente de Tidy Home Concierge' : 'Tidy Home Concierge Customer Service');
  const link = (h: string, s: string) => `<a href="${h}" style="color:${C.sky};text-decoration:none">${s}</a>`;
  return `<!doctype html>
<html lang="${o.lang}" ${V3_MARK}>
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${escText(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light only}
body{margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;text-size-adjust:100%}
a{text-decoration:none}
@media (max-width:620px){.card{width:100%!important}.px{padding-left:6%!important;padding-right:6%!important}}
</style>
</head>
<body style="margin:0;padding:0;background:${C.page}" bgcolor="${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escText(o.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page}"><tr><td align="center" style="padding:0">
<table class="card" role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.white}" style="width:600px;max-width:600px;background:${C.white}">
<tr><td bgcolor="${C.mid}" style="padding:0;font-size:0;line-height:0;background:${C.mid}"><a href="https://jointidy.co">${img('header.png', 600, 96, 'Tidy Home Concierge', 'width:100%;height:auto')}</a></td></tr>
${o.hero ? o.hero : gap(o.top ?? 26)}
${o.body}
<tr><td class="px" bgcolor="${C.mid}" style="background:${C.mid};padding:22px 36px 23px">
${img(`${tag}.png`, TAG_W[tag], 30, tagAlt, `width:${TAG_W[tag]}px;height:30px`)}
<div style="padding-top:6px;${f(600, 12, 16, C.white)}">${team}</div>
<div style="padding-top:8px;${f(600, 12, 16, C.sky)}">${link('https://jointidy.co', 'jointidy.co')}&nbsp; · &nbsp;${link('https://jointidy.co/login', es ? 'Acceso de miembros' : 'Member login')}&nbsp; · &nbsp;${link('https://jointidy.co/help', es ? 'Ayuda' : 'Help')}&nbsp; · &nbsp;${link('https://jointidy.co/privacy', es ? 'Privacidad' : 'Privacy')}</div>
<div style="padding-top:14px;${f(500, 10, 13, C.sky)}">© 2026 Tidy Home Concierge LLC · ${link(o.prefsUrl ?? 'https://jointidy.co/account', es ? 'Preferencias de correo' : 'Email preferences')}</div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

// ───────── generic V3 page for emails without their own mockup ─────────
/** HTML pill for a label without art: same 528×64 yellow pill, live label, arrow art. */
export const pillArt = (url: string, s: string) => tbl(`<tr>
<td align="center" style="height:64px;padding:0 0 0 52px"><a href="${url}" style="display:block;text-decoration:none;${f(800, 20, 64, C.navy)}">${esc(s)}</a></td>
<td width="52" valign="middle" style="width:52px;padding:0 27px 0 0"><a href="${url}">${img('i-arrow-navy.png', 25, 25)}</a></td></tr>`, `background:${C.yellow};border-radius:32px`, ` bgcolor="${C.yellow}"`);
export const pillButton = (url: string, s: string) => row(pillArt(url, s), 32);
/** Button markup for content cells: label art when the label has art, else the live pill. */
export function anyButtonArt(url: string, s: string, lang: Lang, known: string[]) {
  const clean = s.replace(/&rarr;|&#8594;|→/g, '').replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return known.includes(clean) ? buttonArt(url, clean, lang) : pillArt(url, clean);
}
export type StripPhoto = 'house' | 'door' | 'aerial';
/** Pick the notice photo strip from the email's topic. */
export function stripFor(topic: string): StripPhoto {
  if (/pay|card|bill|receipt|charge|plan|member|pago|tarjeta|recibo|membres|cancel|pause|pausa/i.test(topic)) return 'aerial';
  if (/access|door|key|gate|home|clean|acceso|puerta|limpieza|hogar/i.test(topic)) return 'door';
  return 'house';
}
/** 600×150 photo strip (the renderer's service-notice composition), 28px before the body. */
export const stripRow = (s: StripPhoto) => hero(`strip-${s}.jpg`, 150, '', 28);
export const V3_STYLE = { ...C, FONT, body: C.navy, label: C.slate, panel: C.sky, bar: C.mid };
/** Generic body typography at V3 sizes, for builders that pass raw HTML. */
export const V3_TYPE = {
  tag: f(700, 11, 14, C.blue, 'letter-spacing:1.4px;text-transform:uppercase'),
  sub: f(800, 31, 35, C.navy),
  body: f(500, 22, 30, C.navy),
  small: f(500, 16, 22, C.slate),
};
