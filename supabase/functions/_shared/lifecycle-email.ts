/**
 * Lifecycle email renderer: turns a stored lifecycle template into the Tidy shell.
 * - first <h1> becomes the styled heading (subject is never repeated as a second heading)
 * - the last link paragraph becomes the gold CTA button
 * - tokens the template mentions become icon fact tiles (date, plan, price, area...)
 * - hero photo is picked from the template key + subject
 */
import { tidyEmailV2, type TidyEmailFact, type TidyEmailIcon } from './email-brand.ts';

import { referralEmailShare } from './referral-email-share.ts';
import { renderV3, type V3Kind, type V3Data } from './email-v3-kinds.ts';

/** Lifecycle templates drawn exactly as the owner's V3 mockups (Dec 22 2026). Others keep their copy in the V3 card. */
const V3_BY_KEY: Record<string, V3Kind | ((tk: Tokens) => V3Kind)> = {
  reserved_email0: '01', welcome_email0: '01',
  price_seen_email0: '02a',
  res_started_email24h: '02b', checkout_email24h: '02b', converting_email72h: '02b', converting_email0: '02b',
  reserved_lawn_up_email: '04', reserved_lawn_down_email: '04',
  meet_pro_email: '06', visit_reminder_email: '07',
  visit_done_email: (tk) => (/lawn|grama/i.test(String(tk.service ?? '')) ? '08b' : /car|carro|wash|detail/i.test(String(tk.service ?? '')) ? '08c' : '08a'),
  receipt_email: '09', visit_rating_email: '10', review_request_email: '11a',
  referral_email: '12', referral_credit_email: '13', bundle_gift_email: '14',
  change_reschedule_email: '15a', customer_move_email: '15a', change_weather_email: '15b', change_access_email: '15c',
  change_cancel_email: '15d', change_noshow_email: '15e', change_scope_email: '15f',
  payment_failed_email0: '16a', payment_failed_email3: '16a', payment_failed_email7: '16a', payment_recovered_email: '16b', card_expiring_email: '16c',
  plan_paused_email: '17a', cancelled_email0: '17b',
  winback_email30: '17c', pause_60d_email: '17c', winback_email90: '17d', cold_email45d: '17d',
  popup_email21d: '17e', custom_quote_email7d: '17e', converting_email48h: '17e', price_seen_email21d: '17e', popup_email14d: '17e', price_seen_email10d: '17e', popup_email7d: '17e',
  popup_email0: '17f', cold_email90d: '17f', out_of_area_open_email: '17f',
  retention_3m_email: '18a', retention_6m_email: '18b',
};
const MON = { en: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], es: ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'] };
const MONTH_WORDS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_WORDS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** Month index + day from "Tuesday, January 12", "2027-01-12", "12 de enero" — null when the text holds no date. */
export function parseVisitDate(s: unknown): { m: number; d: number } | null {
  const t = String(s ?? '').toLowerCase();
  const iso = t.match(/(\d{4})-(\d{2})-(\d{2})/); if (iso) return { m: Number(iso[2]) - 1, d: Number(iso[3]) };
  for (let i = 0; i < 12; i++) {
    for (const w of [MONTH_WORDS[i], MONTH_WORDS_ES[i]]) {
      const re = new RegExp(`\\b${w}[a-z]*\\.?\\s+(\\d{1,2})\\b|\\b(\\d{1,2})\\s+(?:de\\s+)?${w}`);
      const m = t.match(re); if (m) return { m: i, d: Number(m[1] ?? m[2]) };
    }
  }
  return null;
}
const money = (v: unknown) => { const s = String(v ?? '').trim(); if (!s) return undefined; const n = s.replace(/\/mo.*$|\s*a month$/i, ''); return n.startsWith('$') ? n : `$${n}`; };
function v3Data(kind: V3Kind, tk: Tokens, lang: 'en' | 'es'): V3Data {
  const s = (k: string) => (tk[k] == null || tk[k] === '' ? undefined : String(tk[k]));
  const dt = parseVisitDate(tk.visit_date ?? tk.service_date);
  const short = dt ? (lang === 'es' ? `${dt.d} ${MONTH_WORDS_ES[dt.m]}` : `${MON.en[dt.m][0]}${MON.en[dt.m].slice(1).toLowerCase()} ${dt.d}`) : s('visit_date');
  const url = s(kind === '16a' || kind === '16c' || kind === '02b' ? 'pay_link' : kind === '11a' ? 'review_link' : kind === '12' ? 'referral_link' : kind === '18a' || kind === '10' ? 'rating_link' : 'link') ?? s('link') ?? s('pay_link');
  const rate = s('rating_link');
  return {
    first: s('first'), plan: s('plan'), price: money(tk.price_month), url, service: s('service'), pro_name: s('pro_name'),
    mon: dt ? MON[lang][dt.m] : undefined, day: dt ? String(dt.d) : undefined, window: s('time_window'),
    new_date: short, date: short, total: money(tk.amount ?? tk.price_month), amount: money(tk.amount), new_price: money(tk.price_month),
    new_size: tk.sqft ? `${tk.sqft} ${lang === 'es' ? 'pies²' : 'sq ft'}` : s('size'),
    rate_links: rate ? [1, 2, 3, 4, 5].map((n) => (rate.includes('/rate?') ? `${rate}${rate.includes('&s=') ? '' : `&s=${n}`}` : rate)).join('|') : undefined,
    month: String(new Date(Date.now() + 5 * 864e5).getUTCMonth()), gift: kind === '14' ? 'yes' : undefined,
  };
}

type Tokens = Record<string, unknown>;

const FACTS: Array<{ token: string; icon: TidyEmailIcon; en: string; es: string; fmt?: (v: string) => string }> = [
  { token: 'launch', icon: 'calendar-days', en: 'First visits', es: 'Primeras visitas' },
  { token: 'convert_date', icon: 'credit-card', en: 'Payment opens', es: 'Pago disponible' },
  { token: 'deadline', icon: 'clock', en: 'Respond by', es: 'Responde antes del' },
  { token: 'founding_number', icon: 'hash', en: 'Founding Home', es: 'Hogar Fundador', fmt: (v) => `#${v}` },
  { token: 'plan', icon: 'sparkles', en: 'Your plan', es: 'Tu plan' },
  { token: 'price_month', icon: 'tag', en: 'Monthly', es: 'Mensual', fmt: (v) => `${v}${/mo/.test(v) ? '' : '/mo'}` },
  { token: 'size', icon: 'ruler', en: 'Lawn size', es: 'Tamaño de la grama' },
  { token: 'sqft', icon: 'leaf', en: 'Turf area', es: 'Área de grama', fmt: (v) => `${v} sq ft` },
  { token: 'zip_name', icon: 'map-pin', en: 'Neighborhood', es: 'Vecindario' },
  { token: 'wait_position', icon: 'hash', en: 'Waitlist spot', es: 'Lugar en lista', fmt: (v) => `#${v}` },
  { token: 'spots_left', icon: 'house', en: 'Spots left', es: 'Lugares libres' },
];

const fill = (t: string, tk: Tokens) => t.replace(/\{(\w+)\}/g, (m, k) => (tk[k] != null && tk[k] !== '' ? String(tk[k]) : m));

export function renderLifecycleEmail(opts: {
  rawBody: string; rawSubject: string; tokens: Tokens; templateKey: string; lang?: 'en' | 'es'; footerHtml?: string;
}): { html: string; subject: string } {
  const lang = opts.lang ?? 'en';
  const subject = fill(opts.rawSubject || 'Tidy', opts.tokens);
  const pick = V3_BY_KEY[opts.templateKey];
  if (pick) {
    const kind = typeof pick === 'function' ? pick(opts.tokens) : pick;
    const r = renderV3(kind, lang, { ...v3Data(kind, opts.tokens, lang), subject: subject.replace(/^\[TEST\]\s*/, ''), extra_html: opts.footerHtml });
    return { html: r.html, subject };
  }
  let body = fill(opts.rawBody, opts.tokens);

  let heading: string | undefined;
  body = body.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/i, (_m, h) => { heading = h.trim(); return ''; });

  let ctaUrl: string | undefined; let ctaLabel: string | undefined;
  const ctaRe = /<p[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/p>(?![\s\S]*<p[^>]*>\s*<a)/i;
  body = body.replace(ctaRe, (_m, u, l) => { ctaUrl = u; ctaLabel = l.replace(/<[^>]+>/g, '').replace(/\s*(→|&rarr;)\s*$/, '').trim(); return ''; });

  // Style bare paragraphs and links so every client renders them the same.
  body = body
    .replace(/<p>/gi, '<p style="margin:0 0 14px">')
    .replace(/<a (?![^>]*style=)/gi, '<a style="color:#2563eb;font-weight:700" ')
    .replace(/<strong>/gi, '<strong class="tn" style="color:#0f172a">');

  const mentioned = `${opts.rawBody} ${opts.rawSubject}`;
  const facts: TidyEmailFact[] = [];
  for (const f of FACTS) {
    const v = opts.tokens[f.token];
    if (v == null || v === '' || !mentioned.includes(`{${f.token}}`)) continue;
    facts.push({ icon: f.icon, label: lang === 'es' ? f.es : f.en, value: f.fmt ? f.fmt(String(v)) : String(v) });
  }

  if (/^referral_(?:email|credit_email|friend_email)$/.test(opts.templateKey)) body += referralEmailShare(String(opts.tokens.referral_code ?? ''), lang);
  const html = tidyEmailV2({ member: true,
    lang,
    heading: heading ?? subject.replace(/^\[TEST\]\s*/, ''),
    previewText: subject.replace(/^\[TEST\]\s*/, ''),
    bodyHtml: body + (opts.footerHtml ?? ''),
    ctaUrl, ctaLabel,
    facts,
    artTopic: `${opts.templateKey.replace(/_/g, ' ')} ${subject} ${heading ?? ''}`,
  });
  return { html, subject };
}
