/**
 * Trust and clarity copy for /founding, the home page and the service pages (EN + Miami Spanish, always "tú") and the small rules behind it.
 * Prices and visit counts come from the pricing canon; review text is always verbatim.
 */
import { SIZE_PRICES } from "@/lib/pricing-canon";
import { visitsPerMonth, visitsLabel } from "@/lib/priceDisplay";
import { shortName, type GoogleReview } from "@/lib/googleReviews";

type Lang = "en" | "es";
type Copy = Record<Lang, string>;

export const HERO_SUBLINE: Copy = {
  en: "Home cleaning and lawn care, handled — one membership, one bill.",
  es: "Limpieza del hogar y grama, resueltas — una membresía, una sola factura.",
};
export const HANGER_SUBLINE: Copy = {
  en: "You found our card on your door. Here's your founding price, in 60 seconds.",
  es: "Encontraste nuestra tarjeta en tu puerta. Aquí está tu precio fundador, en 60 segundos.",
};
/** Owner-set month (Dec 8 2026). Exact dates stay private until start dates are public. */
export const FIRST_VISITS_LINE: Copy = {
  en: "First visits begin January 2027.",
  es: "Las primeras visitas comienzan en enero de 2027.",
};
/** Door-hanger visitors get the hanger's own promise; everyone else the default line. */
export const heroSubline = (src: string, lang: Lang) => (/^hanger/i.test(src) ? HANGER_SUBLINE : HERO_SUBLINE)[lang];

/**
 * "Already have help? Meet the Tidy difference." — the one comparison, used on every page (Dec 8 2026,
 * owner-supplied rows; replaces all earlier versions). Never claims Tidy is cheaper, never knocks
 * individual workers, and never promises a backup Pro the same week: Customer Care handles the
 * reschedule. The bundle is a gift, not a discount, so no dollar saving is claimed.
 */
export const UPGRADE = {
  heading: { en: "Already have help? Meet the Tidy difference.", es: "¿Ya tienes ayuda? Conoce la diferencia Tidy." } as Copy,
  /** The heading split for the underlined phrase: [before, underlined, after]. Joined, it equals `heading`. */
  headingParts: { en: ["Already have help? Meet ", "the Tidy difference", "."], es: ["¿Ya tienes ayuda? Conoce ", "la diferencia Tidy", "."] } as Record<Lang, [string, string, string]>,
  typicalShort: { en: "Typical:", es: "Habitual:" } as Copy,
  sub: { en: "Same home. Less to manage. Better guaranteed.", es: "El mismo hogar. Menos que coordinar. Mejor garantía." } as Copy,
  typical: { en: "Typical arrangement", es: "Arreglo habitual" } as Copy,
  tidy: { en: "With Tidy", es: "Con Tidy" } as Copy,
  cta: { en: "See my price", es: "Ver mi precio" } as Copy,
  care: { en: "Tidy Customer Care · (786) 829-1141 · call or text", es: "Atención al Cliente Tidy · (786) 829-1141 · llama o escribe" } as Copy,
  rows: [
    { key: "price", label: { en: "Price", es: "Precio" }, typical: { en: "Goes up when they decide", es: "Sube cuando ellos deciden" }, tidy: { en: "Founding price locked for life", es: "Precio fundador fijo de por vida" } },
    { key: "guarantee", label: { en: "If it's not right", es: "Si algo no queda bien" }, typical: { en: "You ask, and hope", es: "Preguntas, y esperas" }, tidy: { en: "Written 48-hour Service Guarantee: we come back free", es: "Garantía de Servicio de 48 horas por escrito: regresamos gratis" } },
    { key: "proof", label: { en: "Proof", es: "Prueba" }, typical: { en: "You check the work yourself", es: "Revisas el trabajo tú mismo" }, tidy: { en: "Photo-verified Visit Report after every visit", es: "Reporte de Visita verificado con fotos después de cada visita" } },
    { key: "protection", label: { en: "Protection", es: "Protección" }, typical: { en: "Often uninsured; the liability can fall on you", es: "A menudo sin seguro; la responsabilidad puede recaer en ti" }, tidy: { en: "Background-checked Pros with $1M liability coverage", es: "Pros con antecedentes verificados y cobertura de responsabilidad de $1M" } },
    { key: "door", label: { en: "At your door", es: "En tu puerta" }, typical: { en: "Street clothes", es: "Ropa de calle" }, tidy: { en: "Tidy vest and photo ID badge", es: "Chaleco Tidy y credencial con foto" } },
    { key: "coverage", label: { en: "Coverage", es: "Cobertura" }, typical: { en: "Sick day means no visit", es: "Si se enferma, no hay visita" }, tidy: { en: "Tidy Customer Care handles the reschedule. You never chase anyone.", es: "Atención al Cliente Tidy se encarga de reprogramar. Nunca persigues a nadie." } },
    { key: "paying", label: { en: "Paying", es: "Pago" }, typical: { en: "Cash, Zelle and reminders", es: "Efectivo, Zelle y recordatorios" }, tidy: { en: "One membership, one monthly bill", es: "Una membresía, una factura mensual" } },
    { key: "bundle", label: { en: "Bundle", es: "Combo" }, typical: { en: "No reward", es: "Sin recompensa" }, tidy: { en: "A free premium add-on every month when you bundle cleaning + lawn", es: "Un extra premium gratis cada mes cuando combinas limpieza + grama" } },
  ] as { key: "price" | "guarantee" | "proof" | "protection" | "door" | "coverage" | "paying" | "bundle"; label: Copy; typical: Copy; tidy: Copy }[],
};
/** The locked founding price is only promised while founding homes remain in the visitor's ZIP. */
export const upgradeRows = (foundingOpen: boolean) => (foundingOpen ? UPGRADE.rows : UPGRADE.rows.filter(r => r.key !== "price"));

/** The real flow: no card to reserve, size confirmed, price approved, first visit perfect or free. */
export const AFTER_RESERVE = {
  eyebrow: { en: "Four steps", es: "Cuatro pasos" } as Copy,
  heading: { en: "What happens after you reserve", es: "Qué pasa después de reservar" } as Copy,
  steps: [
    { h: { en: "Reserve your spot", es: "Reserva tu lugar" }, d: { en: "Free. No card.", es: "Gratis. Sin tarjeta." } },
    { h: { en: "We confirm your home size", es: "Confirmamos el tamaño de tu hogar" }, d: { en: "By text or email, within 24 hours.", es: "Por mensaje de texto o correo, en 24 horas." } },
    { h: { en: "You approve your final price", es: "Tú apruebas tu precio final" }, d: { en: "Nothing is charged before you confirm.", es: "No se cobra nada antes de que confirmes." } },
    { h: { en: "First visit in January", es: "Primera visita en enero" }, d: { en: "Perfect, or it's free.", es: "Perfecta, o es gratis." } },
  ] as { h: Copy; d: Copy }[],
};

/**
 * Corporate concierge contact line (Dec 8 2026). No owner name, photo, initials or personal
 * story anywhere customer-facing. Says nothing about days answered: that is not verified.
 */
export const CONCIERGE = {
  lead: { en: "Questions? Tidy Customer Care:", es: "¿Preguntas? Atención al Cliente Tidy:" } as Copy,
  tail: { en: "call or text", es: "llama o escribe" } as Copy,
};

/** Step 2 names what is measured: the lawn on lawn pages, the home everywhere else. */
export function afterReserveSteps(lead: "cleaning" | "lawn" = "cleaning") {
  if (lead !== "lawn") return AFTER_RESERVE.steps;
  return AFTER_RESERVE.steps.map((step, i) => i === 1 ? { ...step, h: { en: "We confirm your lawn size", es: "Confirmamos el tamaño de tu grama" } } : step);
}

export const CAR_CHIP: Copy = { en: "Priority list", es: "Lista prioritaria" };
export const CAR_LATER: Copy = { en: "Opening soon", es: "Próximamente" };

/** What the "from" price buys: the smallest size at the once-a-month cadence it is quoted at. */
export function fromPriceDetail(service: "cleaning" | "lawn", lang: Lang): string {
  const n = visitsLabel(visitsPerMonth("monthly"));
  if (service === "cleaning") return lang === "es" ? `${n} limpieza completa del hogar cada mes` : `${n} full home clean every month`;
  return lang === "es" ? `${n} corte de grama cada mes` : `${n} mow every month`;
}
export const fromPrice = (service: "cleaning" | "lawn") => SIZE_PRICES[service][1];

export type ReviewExcerpt = { id: string; text: string; name: string };
/**
 * Up to three real five-star reviews shown whole (never reworded or trimmed): complete text of
 * 160 characters or fewer, a first and last name, and not about Car Care while it is paused.
 * Fewer than two → none, and the stars simply link to the Google profile.
 */
export function reviewExcerpts(reviews: GoogleReview[], max = 3): ReviewExcerpt[] {
  const picked = reviews
    .filter(r => r.rating === 5 && r.service !== "car_care")
    .map(r => ({ r, text: r.text.trim().replace(/\s+/g, " ") }))
    .filter(({ r, text }) => text.length >= 20 && text.length <= 160 && !/(?:…|\.\.\.)$/.test(text) && (r.author ?? "").trim().split(/\s+/).length > 1)
    .sort((a, b) => a.text.length - b.text.length)
    .slice(0, max)
    .map(({ r, text }, i) => ({ id: r.id ?? String(i), text, name: shortName(r.author) }));
  return picked.length >= 2 ? picked : [];
}
