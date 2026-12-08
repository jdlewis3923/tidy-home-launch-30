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

/** Support row, shared by every comparison. States no hours: none are confirmed. */
const SUPPORT_ROW = { key: "support" as const, label: { en: "Support", es: "Soporte" }, typical: { en: "Text or call one person and hope they answer", es: "Le escribes o llamas a una sola persona y esperas que conteste" }, tidy: { en: "Tidy Customer Care: (786) 829-1141, call or text", es: "Atención al Cliente Tidy: (786) 829-1141, llama o escribe" } };

export const COMPARE = {
  heading: { en: "Already have help? Here's what changes.", es: "¿Ya tienes ayuda? Esto es lo que cambia." } as Copy,
  typical: { en: "Typical arrangement", es: "Arreglo habitual" } as Copy,
  tidy: { en: "With Tidy", es: "Con Tidy" } as Copy,
  rows: [
    { key: "cover", label: { en: "Sick days and vacations", es: "Enfermedad y vacaciones" }, typical: { en: "The visit just doesn't happen", es: "La visita simplemente no ocurre" }, tidy: { en: "A backup Pro comes the same week", es: "Un Pro de respaldo va esa misma semana" } },
    { key: "insurance", label: { en: "Insurance", es: "Seguro" }, typical: { en: "Usually uninsured — the liability is yours", es: "Por lo general sin seguro — la responsabilidad es tuya" }, tidy: { en: "Every Pro is insured and background-checked", es: "Cada Pro tiene seguro y verificación de antecedentes" } },
    { key: "manage", label: { en: "Managing it", es: "Coordinación" }, typical: { en: "Texts, cash, reminders, chasing", es: "Mensajes, efectivo, recordatorios, seguimiento" }, tidy: { en: "One bill, one app, a Visit Report with photos after every visit", es: "Una factura, una app y un Reporte de Visita con fotos después de cada visita" } },
    SUPPORT_ROW,
  ] as { key: "cover" | "insurance" | "manage" | "support"; label: Copy; typical: Copy; tidy: Copy }[],
};

/**
 * /founding "upgrade" comparison. Every Tidy cell is a standing promise elsewhere on the site
 * (price never rises for founding homes, bundle on one bill, 48-hour guarantee). The bundle is a
 * gift, not a discount, so no dollar saving is claimed.
 */
export const UPGRADE = {
  heading: { en: "Already have help? Here's the upgrade.", es: "¿Ya tienes ayuda? Esta es la mejora." } as Copy,
  sub: { en: "Same home. Less to manage. Better guaranteed.", es: "El mismo hogar. Menos que coordinar. Mejor garantía." } as Copy,
  typical: { en: "Typical arrangement", es: "Arreglo habitual" } as Copy,
  tidy: { en: "Tidy", es: "Tidy" } as Copy,
  cta: { en: "See my price", es: "Ver mi precio" } as Copy,
  rows: [
    { key: "price", label: { en: "Price", es: "Precio" }, typical: { en: "Changes when they decide", es: "Cambia cuando ellos deciden" }, tidy: { en: "Founding price, locked for life", es: "Precio fundador, fijo de por vida" } },
    { key: "bundling", label: { en: "Bundling", es: "Todo junto" }, typical: { en: "Separate people, separate payments", es: "Personas distintas, pagos distintos" }, tidy: { en: "Cleaning + lawn on one bill, with a free premium add-on every month", es: "Limpieza + grama en una sola factura, con un extra premium gratis cada mes" } },
    { key: "reliability", label: { en: "Reliability", es: "Confiabilidad" }, typical: { en: "Sick days mean no visit", es: "Si se enferman, no hay visita" }, tidy: { en: "Backup Pro the same week", es: "Un Pro de respaldo esa misma semana" } },
    { key: "protection", label: { en: "Protection", es: "Protección" }, typical: { en: "Usually uninsured — the liability is yours", es: "Por lo general sin seguro — la responsabilidad es tuya" }, tidy: { en: "Insured, background-checked Pros", es: "Pros con seguro y antecedentes verificados" } },
    { key: "proof", label: { en: "Proof", es: "Prueba" }, typical: { en: "You check the work yourself", es: "Revisas el trabajo tú mismo" }, tidy: { en: "Visit Report with photos after every visit", es: "Reporte de Visita con fotos después de cada visita" } },
    { key: "guarantee", label: { en: "Guarantee", es: "Garantía" }, typical: { en: "Hope it's done right", es: "Esperar que quede bien" }, tidy: { en: "48-Hour Service Guarantee: perfect, or we return", es: "Garantía de Servicio de 48 horas: perfecto, o regresamos" } },
    SUPPORT_ROW,
  ] as { key: "price" | "bundling" | "reliability" | "protection" | "proof" | "guarantee" | "support"; label: Copy; typical: Copy; tidy: Copy }[],
};
/** The locked founding price is only promised while founding homes remain in the visitor's ZIP. */
export const upgradeRows = (foundingOpen: boolean) => (foundingOpen ? UPGRADE.rows : UPGRADE.rows.filter(r => r.key !== "price"));

type CompareRow = (typeof COMPARE.rows)[number];
/** Lawn pages lead with lawn rows: missed mows, insurance, one bill. */
export const COMPARE_LAWN_ROWS: CompareRow[] = [
  { key: "cover", label: { en: "Rain and vacations", es: "Lluvia y vacaciones" }, typical: { en: "The mow gets missed", es: "El corte se pierde" }, tidy: { en: "A backup crew comes the same week", es: "Un equipo de respaldo va esa misma semana" } },
  { key: "insurance", label: { en: "Insurance", es: "Seguro" }, typical: { en: "Usually uninsured — the liability is yours", es: "Por lo general sin seguro — la responsabilidad es tuya" }, tidy: { en: "Every Pro is insured and background-checked", es: "Cada Pro tiene seguro y verificación de antecedentes" } },
  { key: "manage", label: { en: "Managing it", es: "Coordinación" }, typical: { en: "Cash, texts, chasing", es: "Efectivo, mensajes, seguimiento" }, tidy: { en: "One bill and a Visit Report with photos after every visit", es: "Una factura y un Reporte de Visita con fotos después de cada visita" } },
  SUPPORT_ROW,
];
export const compareRows = (lead: "cleaning" | "lawn" = "cleaning") => (lead === "lawn" ? COMPARE_LAWN_ROWS : COMPARE.rows);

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
