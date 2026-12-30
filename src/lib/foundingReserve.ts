/**
 * /founding reservation conversion pass (owner brief, Dec 9 2026): wording and small pure rules for the
 * price step, the short reserve form, human contact and the hold-my-price prompt. EN + Miami Spanish ("tú").
 * Presentation only: prices come from the wizard and priceDisplay, counts from founding_grants, reviews from Google.
 */
import { perVisitPrice, visitsPerMonth, type DisplayCadence } from "@/lib/priceDisplay";
import { FIRST_VISITS_LINE, foundingCounter } from "@/lib/foundingTrust";
import { WHO_COMES } from "@/lib/faq";

type Lang = "en" | "es";
type Copy = Record<Lang, string>;

/** The one primary button on the price step, the plan bar and the reserve form. */
export const RESERVE_CTA: Copy = { en: "Book my Tidy", es: "Contratar mi plan" };
export const ZERO_TODAY: Copy = {
  en: "Now booking in Pinecrest, Kendall and Kendall West. $0 today, no card.",
  es: "Ya estamos reservando en Pinecrest, Kendall y Kendall West. $0 hoy, sin tarjeta.",
};
export const BAR_TRUST: Copy = { en: "No card · Cancel anytime · 48-hr redo guarantee", es: "Sin tarjeta · Cancela cuando quieras · Garantía de 48 h" };
/** A factual dollar-value comparison between gifts; never "best". */
export const HIGHEST_VALUE: Copy = { en: "Highest value", es: "Mayor valor" };
/** The single add-on worth the most gets the badge; when the top value is shared, none does. */
export function highestValueKey(pool: readonly { key: string; price: number }[]): string | null {
  const top = Math.max(0, ...pool.map(a => a.price));
  const best = pool.filter(a => a.price === top);
  return top > 0 && best.length === 1 ? best[0].key : null;
}
export const INCLUDED_TITLE: Copy = { en: "What's included", es: "Qué incluye" };
/** How many included items the price step lists per service. */
export const INCLUDED_ITEMS = 6;

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
/** "About $161 per visit · about 2 visits a month" (exact, without "about", for once a month). */
export function perVisitLine(monthly: number, cadence: DisplayCadence, lang: Lang): string {
  const each = usd(perVisitPrice(monthly, cadence));
  const n = Math.max(1, Math.round(visitsPerMonth(cadence)));
  const exact = cadence === "monthly";
  if (lang === "es") return `${exact ? "" : "Aprox. "}${each} por visita · ${exact ? "" : "aprox. "}${n} ${n === 1 ? "visita" : "visitas"} al mes`;
  return `${exact ? "" : "About "}${each} per visit · ${exact ? "" : "about "}${n} ${n === 1 ? "visit" : "visits"} a month`;
}

/**
 * Founding count chip on the price step: real numbers only, nothing when the ZIP is full or the count is unknown.
 * The exact remaining count follows the owner's Dec 8 rule (shown once 10+ homes are reserved); before that the open-pricing line.
 */
export function scarcityLine(left: number | null, cap: number, zip: string, lang: Lang): string | null {
  if (left === null || left <= 0 || !/^\d{5}$/.test(zip)) return null;
  const line = foundingCounter(left, cap, lang);
  return cap - left >= 10 ? `${line} ${lang === "es" ? "en" : "in"} ${zip}` : line;
}

/** Three questions on the price step; the answers repeat the site FAQ and the confirmation wording, no new promises. */
export const PRICE_FAQ: { id: string; q: Copy; a: Copy }[] = [
  { id: "charged", q: { en: "When am I charged?", es: "¿Cuándo me cobran?" },
    a: { en: "Booking takes no card. Tidy Customer Care confirms your first visit day, and you confirm your plan 48 hours before it. Nothing is charged until after your first visit, then on the same date each month.",
      es: "Reservar no requiere tarjeta. Tidy Customer Care confirma el día de tu primera visita y tú confirmas tu plan 48 horas antes. No se cobra nada hasta después de tu primera visita, y luego en la misma fecha cada mes." } },
  { id: "cancel", q: { en: "Can I cancel?", es: "¿Puedo cancelar?" },
    a: { en: "Yes. No contract. Tidy is month to month: skip a visit with 48 hours' notice, pause your plan for up to 60 days, or cancel anytime.",
      es: "Sí. Sin contrato. Tidy es mes a mes: omite una visita avisando con 48 horas, pausa tu plan hasta 60 días o cancela cuando quieras." } },
  { id: "who", q: WHO_COMES.q, a: WHO_COMES.a },
];

/** Last booking step (owner, Dec 21 2026): preferred first-visit day and arrival window. Still no card. */
export const BOOKING_STEP = {
  lead: { en: "Pick your preferred day and arrival window. Tidy Customer Care confirms your first visit by text.", es: "Elige tu día y horario preferido. Tidy Customer Care te confirma tu primera visita por texto." } as Copy,
  pending: { en: "Tidy Customer Care will confirm your day.", es: "Tidy Customer Care confirmará tu día." } as Copy,
  window: { en: "Arrival window", es: "Horario de llegada" } as Copy,
  /** Shown when the server recheck finds the chosen day is no longer covered. */
  dayGone: { en: "That day is no longer available. Pick another day, or leave it to Tidy Customer Care.", es: "Ese día ya no está disponible. Elige otro día, o déjalo en manos de Tidy Customer Care." } as Copy,
};
export const BOOKING_WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
/** Weekday numbers from the coverage lookup (1 = Monday … 6 = Saturday) as day names, in week order. Anything else is ignored. */
export function coveredDayNames(weekdays: readonly number[]): string[] {
  return BOOKING_WEEKDAYS.filter((_, i) => weekdays.includes(i + 1));
}
/** A saved choice survives only while that day is still offered. */
export const keepCoveredDay = (day: string, offered: readonly string[]) => (offered.includes(day) ? day : "");

/** Reserve form. */
export const RESERVE_FORM = {
  fullName: { en: "Full name", es: "Nombre completo" } as Copy,
  nameError: { en: "Enter your name.", es: "Escribe tu nombre." } as Copy,
  streetError: { en: "Enter your service address.", es: "Escribe la dirección del servicio." } as Copy,
  change: { en: "change", es: "cambiar" } as Copy,
  prefs: { en: "Preferences (optional)", es: "Preferencias (opcional)" } as Copy,
  view: { en: "view", es: "ver" } as Copy,
  hide: { en: "hide", es: "ocultar" } as Copy,
  nextTitle: { en: "What happens next", es: "Qué sigue" } as Copy,
  summary: { en: "No charge today · 48-hour Service Guarantee", es: "Sin cargo hoy · Garantía de Servicio de 48 horas" } as Copy,
};
/** At most three short lines above the Book button. */
export const nextSteps = (lang: Lang): string[] => lang === "es"
  ? ["Ya estás reservado. Gratis, sin tarjeta.", "Tú apruebas tu precio final. No se cobra nada hasta después de tu primera visita.", FIRST_VISITS_LINE.es]
  : ["You're booked. Free, no card.", "You approve your final price. Nothing is charged until after your first visit.", FIRST_VISITS_LINE.en];

/** Customer Care picks up Monday to Saturday, 8 AM to 6 PM Eastern (the hours shown across the site); outside those hours the Call button becomes a text button. */
export const CARE_OPEN_HOUR = 8, CARE_CLOSE_HOUR = 18;
const careClock = (now: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false, weekday: "short" }).formatToParts(now);
  return { day: parts.find(p => p.type === "weekday")?.value ?? "", hour: Number(parts.find(p => p.type === "hour")?.value) % 24 };
};
export function careOpen(now = new Date()): boolean {
  const { day, hour } = careClock(now);
  return day !== "Sun" && hour >= CARE_OPEN_HOUR && hour < CARE_CLOSE_HOUR;
}
/** The after-hours text button names the next open morning: Monday from Saturday evening through Sunday, tomorrow on other evenings, and just "by 8 AM" before opening the same day. */
export function afterHoursLine(lang: Lang, now = new Date()): string {
  const { day, hour } = careClock(now);
  const when = day === "Sun" || (day === "Sat" && hour >= CARE_CLOSE_HOUR) ? "monday" : hour >= CARE_CLOSE_HOUR ? "tomorrow" : "today";
  return CONTACT.afterHours[when][lang];
}
export const CONTACT = {
  call: { en: "Call", es: "Llamar" } as Copy,
  orText: { en: "or text us", es: "o escríbenos" } as Copy,
  afterHours: {
    today: { en: "Text us — we reply by 8 AM", es: "Escríbenos — respondemos antes de las 8 AM" } as Copy,
    tomorrow: { en: "Text us — we reply tomorrow by 8 AM", es: "Escríbenos — respondemos mañana antes de las 8 AM" } as Copy,
    monday: { en: "Text us — we reply Monday by 8 AM", es: "Escríbenos — respondemos el lunes antes de las 8 AM" } as Copy,
  },
  textShort: { en: "Text us", es: "Escríbenos" } as Copy,
  questions: { en: "Questions before you book?", es: "¿Preguntas antes de reservar?" } as Copy,
};

/** "Hold my price for 7 days": mobile number only, one tap, consent wording beside the button. */
export const HOLD = {
  title: { en: "Hold my price for 7 days", es: "Guardar mi precio por 7 días" } as Copy,
  lead: { en: "We'll text you your price and a link back to it.", es: "Te enviamos tu precio por texto con un enlace para volver." } as Copy,
  mobile: { en: "Mobile number", es: "Número de celular" } as Copy,
  consent: {
    en: "By tapping, you agree to get your price by text from Tidy. Msg & data rates may apply. Reply STOP to opt out.",
    es: "Al tocar, aceptas recibir tu precio por texto de Tidy. Pueden aplicar tarifas de mensajes y datos. Responde STOP para cancelar.",
  } as Copy,
  done: { en: "Held. Your price is on its way by text (or at 8 AM if it's late).", es: "Guardado. Te enviamos tu precio por texto (o a las 8 AM si es tarde)." } as Copy,
  error: { en: "Couldn't save that. Try again or text us.", es: "No se pudo guardar. Inténtalo de nuevo o escríbenos." } as Copy,
};

/** Paid social visitors get proof and the 60-second promise on the first screen. */
export const isMetaSrc = (src: string) => /^(meta|fb-|ig-|facebook|instagram)/i.test(src);
export const META_LINE: Copy = { en: "See your exact price in 60 seconds. No card.", es: "Mira tu precio exacto en 60 segundos. Sin tarjeta." };

/** Eyebrow and heading of each photo-led block on the price step. */
export const SECTION = {
  included: { eyebrow: { en: "What's included", es: "Qué incluye" } as Copy, title: { en: "In every visit", es: "En cada visita" } as Copy },
  pros: { eyebrow: { en: "The Tidy standard", es: "El estándar Tidy" } as Copy, title: { en: "Who comes to your home", es: "Quién llega a tu hogar" } as Copy },
  reviews: { eyebrow: { en: "Google reviews", es: "Reseñas de Google" } as Copy, title: { en: "In their words", es: "En sus palabras" } as Copy },
  faq: { eyebrow: { en: "Questions", es: "Preguntas" } as Copy, title: { en: "Before you book", es: "Antes de reservar" } as Copy },
};

/** Giveaway visitors (src starts "giveaway"): slim banner on every step until they reserve, and the entry line on the confirmation. */
export const isGiveawaySrc = (src?: string | null) => /^giveaway/i.test((src ?? "").trim());
export const GIVEAWAY = {
  banner: { en: "You're one step from entering the giveaway. Booking your founding spot is free and is your entry.", es: "Estás a un paso de participar en el sorteo. Reservar tu lugar de fundador es gratis y es tu entrada." } as Copy,
  rules: { en: "Rules", es: "Reglas" } as Copy,
  rulesHref: "/giveaway/index.html",
  entered: { en: "You're entered. Winner drawn January 5.", es: "Ya estás participando. El ganador se anuncia el 5 de enero." } as Copy,
};

/** Price step, under the monthly price: the real remaining count (cap minus founding homes), or nothing when unknown or full. */
export function spotsLeftLine(left: number | null, zip: string, lang: Lang): string | null {
  if (left === null || !Number.isInteger(left) || left <= 0 || !/^\d{5}$/.test(zip)) return null;
  if (lang === "es") return left === 1 ? `Queda solo 1 lugar de fundador en ${zip}` : `Quedan solo ${left} lugares de fundador en ${zip}`;
  return left === 1 ? `Only 1 founding spot left in ${zip}` : `Only ${left} founding spots left in ${zip}`;
}

/** "Founding spots open" line (owner brief, Dec 11): shipped behind this switch; off keeps the count line at any number. */
export const SCARCITY_SWITCH = "founding_scarcity_line";
export const SPOTS_COUNT_AT = 10;
/** Only while fewer than SPOTS_COUNT_AT founding homes are claimed in the ZIP (founding_grants); null from then on. */
export function foundingOpenLine(claimed: number | null, zip: string, lang: Lang): string | null {
  if (claimed === null || !Number.isInteger(claimed) || claimed < 0 || claimed >= SPOTS_COUNT_AT || !/^\d{5}$/.test(zip)) return null;
  return lang === "es" ? `Cupos fundadores abiertos en ${zip} · tu tarifa queda fija` : `Founding spots open in ${zip} · your rate is locked`;
}
/** The line under the price. Switch off: the real count at any number. Switch on: "open" under 10 claimed, the real count from 10 on. */
export function priceScarcityLine(a: { on: boolean; claimed: number | null; cap: number; zip: string; lang: Lang }): string | null {
  const left = a.claimed === null ? null : Math.max(0, a.cap - a.claimed);
  if (left === 0) return null;
  return (a.on ? foundingOpenLine(a.claimed, a.zip, a.lang) : null) ?? spotsLeftLine(left, a.zip, a.lang);
}
export const RATE_LOCK: Copy = { en: "Your founding rate never goes up. No card to book.", es: "Tu tarifa de fundador nunca sube. No necesitas tarjeta para reservar." };

/**
 * Paid giveaway-ad visitors (src starts "giveaway-ad" or "meta") enter the giveaway until the draw closes (Jan 5, Eastern).
 * Their first screen itself lives in lib/adFirstScreen.
 */
export const isAdZipFirstSrc = (src?: string | null) => /^(giveaway-ad|meta)/i.test((src ?? "").trim());
export const GIVEAWAY_CLOSES = Date.parse("2027-01-05T05:00:00Z");
export const adZipFirst = (src?: string | null, now = Date.now()) => isAdZipFirstSrc(src) && now < GIVEAWAY_CLOSES;
/** Who sees the giveaway banner and the entry line: giveaway links, and ad visitors shown the entry headline. */
/** Owner decision Dec 19 2026: stop promoting the giveaway (one offer only: the founding $50 credit). Existing entrants are still honored and drawn Jan 5. */
export const GIVEAWAY_PROMO = false;
export const entersGiveaway = (src?: string | null, now = Date.now()) => GIVEAWAY_PROMO && (isGiveawaySrc(src) || adZipFirst(src, now));
