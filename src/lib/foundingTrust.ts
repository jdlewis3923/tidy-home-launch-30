/**
 * /founding trust and clarity copy (EN + Miami Spanish) and the small rules behind it.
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
  es: "Encontró nuestra tarjeta en su puerta. Aquí está su precio fundador, en 60 segundos.",
};
/** Owner-set month (Dec 8 2026). Exact dates stay private until start dates are public. */
export const FIRST_VISITS_LINE: Copy = {
  en: "First visits begin January 2027.",
  es: "Las primeras visitas comienzan en enero de 2027.",
};
/** Door-hanger visitors get the hanger's own promise; everyone else the default line. */
export const heroSubline = (src: string, lang: Lang) => (/^hanger/i.test(src) ? HANGER_SUBLINE : HERO_SUBLINE)[lang];

export const COMPARE = {
  heading: { en: "Already have help? Here's what changes.", es: "¿Ya tiene ayuda? Esto es lo que cambia." } as Copy,
  typical: { en: "Typical arrangement", es: "Arreglo habitual" } as Copy,
  tidy: { en: "With Tidy", es: "Con Tidy" } as Copy,
  rows: [
    { key: "cover", label: { en: "Sick days and vacations", es: "Enfermedad y vacaciones" }, typical: { en: "The visit just doesn't happen", es: "La visita simplemente no ocurre" }, tidy: { en: "A backup Pro comes the same week", es: "Un Pro de respaldo va esa misma semana" } },
    { key: "insurance", label: { en: "Insurance", es: "Seguro" }, typical: { en: "Usually uninsured — the liability is yours", es: "Por lo general sin seguro — la responsabilidad es suya" }, tidy: { en: "Every Pro is insured and background-checked", es: "Cada Pro tiene seguro y verificación de antecedentes" } },
    { key: "manage", label: { en: "Managing it", es: "Coordinación" }, typical: { en: "Texts, cash, reminders, chasing", es: "Mensajes, efectivo, recordatorios, seguimiento" }, tidy: { en: "One bill, one app, a photo report after every visit", es: "Una factura, una app y un reporte con fotos después de cada visita" } },
  ] as { key: "cover" | "insurance" | "manage"; label: Copy; typical: Copy; tidy: Copy }[],
};

/** The real flow: no card to reserve, size confirmed, price approved, first visit perfect or free. */
export const AFTER_RESERVE = {
  eyebrow: { en: "Four steps", es: "Cuatro pasos" } as Copy,
  heading: { en: "What happens after you reserve", es: "Qué pasa después de reservar" } as Copy,
  steps: [
    { h: { en: "Reserve your spot", es: "Reserve su lugar" }, d: { en: "Free. No card.", es: "Gratis. Sin tarjeta." } },
    { h: { en: "We confirm your home size", es: "Confirmamos el tamaño de su hogar" }, d: { en: "By text, within 24 hours.", es: "Por mensaje de texto, en 24 horas." } },
    { h: { en: "You approve your final price", es: "Usted aprueba su precio final" }, d: { en: "Nothing is charged before you confirm.", es: "No se cobra nada antes de que confirme." } },
    { h: { en: "First visit in January", es: "Primera visita en enero" }, d: { en: "Perfect, or it's free.", es: "Perfecta, o es gratis." } },
  ] as { h: Copy; d: Copy }[],
};

export const FOUNDER = {
  note: {
    en: "I'm Justin Lewis. I live in Miami-Dade, and I built Tidy so your home is handled by people you can trust, every single visit, without you managing anything. If you have a question, call or text me:",
    es: "Soy Justin Lewis. Vivo en Miami-Dade y creé Tidy para que su hogar esté en manos de personas de confianza, en cada visita, sin que usted tenga que coordinar nada. Si tiene preguntas, llámeme o escríbame:",
  } as Copy,
  role: { en: "Founder, Tidy", es: "Fundador de Tidy" } as Copy,
};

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
