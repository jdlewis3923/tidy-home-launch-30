/**
 * Trust and clarity copy for /founding, the home page and the service pages (EN + Miami Spanish, always "tú") and the small rules behind it.
 * Prices and visit counts come from the pricing canon; review text is always verbatim.
 */
import { BILLED_MONTHLY, SIZE_PRICES } from "@/lib/pricing-canon";
import { perVisitPrice, visitsPerMonth, visitsLabel } from "@/lib/priceDisplay";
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
 * "Already have help? See the Tidy difference." — the one comparison, used on every page (Dec 8 2026,
 * owner-supplied rows; replaces all earlier versions). Never claims Tidy is cheaper, never knocks
 * individual workers, and never promises a backup Pro the same week: Customer Care handles the
 * reschedule. The bundle is a gift, not a discount, so no dollar saving is claimed.
 */
export const UPGRADE = {
  heading: { en: "Already have help? See the Tidy difference.", es: "¿Ya tienes ayuda? Mira la diferencia Tidy." } as Copy,
  /** The heading split for the underlined phrase: [before, underlined, after]. Joined, it equals `heading`. */
  headingParts: { en: ["Already have help? See ", "the Tidy difference", "."], es: ["¿Ya tienes ayuda? Mira ", "la diferencia Tidy", "."] } as Record<Lang, [string, string, string]>,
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
/**
 * /founding presentation of the same eight rows: the three promises that decide a switch lead, each with one
 * supporting fact; the other five follow as the everyday list; the close removes the risk of switching.
 */
export const UPGRADE_LEAD = {
  keys: ["price", "guarantee", "protection"] as const,
  proof: {
    price: { en: "Limited to 25 founding homes per ZIP.", es: "Limitado a 25 hogares fundadores por ZIP." },
    guarantee: { en: "Tell us within 48 hours. We return at no charge.", es: "Avísanos en 48 horas. Regresamos sin costo." },
    protection: { en: "Every Pro carries general liability coverage before the first paid visit.", es: "Cada Pro cuenta con cobertura de responsabilidad general antes de la primera visita pagada." },
  } as Record<"price" | "guarantee" | "protection", Copy>,
  restLabel: { en: "And on every visit", es: "Y en cada visita" } as Copy,
  closeHeading: { en: "Nothing to cancel today.", es: "No tienes que cancelar nada hoy." } as Copy,
  close: { en: "Reserve free, with no card. Keep your current help until your first Tidy visit.", es: "Reserva gratis, sin tarjeta. Conserva tu ayuda actual hasta tu primera visita de Tidy." } as Copy,
  closeFounding: { en: "If that visit is not perfect, it is free.", es: "Si esa visita no es perfecta, es gratis." } as Copy,
};
const isLead = (key: string) => (UPGRADE_LEAD.keys as readonly string[]).includes(key);
export const upgradeLead = (foundingOpen: boolean) => upgradeRows(foundingOpen).filter(r => isLead(r.key));
export const upgradeRest = (foundingOpen: boolean) => upgradeRows(foundingOpen).filter(r => !isLead(r.key));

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
/** The one contact line: "Tidy Customer Care · (786) 829-1141 · call or text". Hours are not shown until confirmed. */
export const CONCIERGE = {
  lead: { en: "Tidy Customer Care", es: "Atención al Cliente Tidy" } as Copy,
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

/** ── /founding step 2: service cards, counter and bundle bar (Dec 8 2026 conversion pass) ── */
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
/** "From $139/mo" plus the every-2-weeks line, both from the pricing canon's smallest size. */
export function servicePriceLines(service: "cleaning" | "lawn", lang: Lang): { from: string; detail: string } {
  const mo = lang === "es" ? "/mes" : "/mo";
  const biweekly = BILLED_MONTHLY[service][1].biweekly;
  const each = usd(perVisitPrice(biweekly, "biweekly"));
  const from = `${lang === "es" ? "Desde" : "From"} ${usd(SIZE_PRICES[service][1])}${mo}`;
  if (service === "cleaning") return { from, detail: lang === "es" ? `Cada 2 semanas: aprox. ${each} por visita` : `Every 2 weeks: about ${each} a visit` };
  return { from, detail: lang === "es" ? `Cada 2 semanas: ${usd(biweekly)}${mo}, aprox. ${each} por visita` : `Every 2 weeks: ${usd(biweekly)}${mo}, about ${each} a visit` };
}
export const SERVICE_CARD = {
  bullets: {
    cleaning: [
      { en: "Kitchen, baths, floors and dusting, top to bottom", es: "Cocina, baños, pisos y polvo, de arriba abajo" },
      { en: "Same Pro, same written checklist", es: "El mismo Pro, la misma lista escrita" },
      { en: "Photo report after every visit", es: "Reporte con fotos después de cada visita" },
    ],
    lawn: [
      { en: "Mowed, edged and line-trimmed", es: "Cortada, con bordes y orillas recortadas" },
      { en: "Every hard surface blown clean", es: "Toda superficie dura soplada y limpia" },
      { en: "Priced by your grass, not your lot", es: "Precio según tu grama, no tu terreno" },
    ],
  } as Record<"cleaning" | "lawn", Copy[]>,
  more: { en: "See everything included", es: "Ver todo lo que incluye" } as Copy,
  trust: { en: "Insured Pro · 48-hr Service Guarantee · Cancel anytime", es: "Pro asegurado · Garantía de Servicio de 48 h · Cancela cuando quieras" } as Copy,
};
/** A remaining count is only shown once this many homes are reserved in the ZIP; before that it reads as "nobody joined". */
export const COUNTER_SHOW_AT = 10;
export const showsRemaining = (left: number, cap: number) => left > 0 && cap - left >= COUNTER_SHOW_AT;
export function foundingCounter(left: number, cap: number, lang: Lang): string {
  if (left <= 0) return lang === "es" ? "Los hogares fundadores están completos" : "Founding homes are fully reserved";
  if (showsRemaining(left, cap)) return lang === "es" ? `Quedan ${left} de ${cap} hogares fundadores` : `${left} of ${cap} founding homes left`;
  return lang === "es" ? `El precio fundador está abierto · ${cap} hogares por código postal` : `Founding pricing is open · ${cap} homes per ZIP`;
}
const SERVICE_NAME: Record<"cleaning" | "lawn", Copy> = { cleaning: { en: "House Cleaning", es: "Limpieza del Hogar" }, lawn: { en: "Lawn Care", es: "Cuidado de la Grama" } };
/** Bundle bar: none → the offer; exactly one → name the other service with a one-tap add; both → unlocked. */
export function bundleNudge(selected: readonly string[], lang: Lang): { state: "offer" | "add" | "unlocked"; text: string; add?: "cleaning" | "lawn"; cta?: string } {
  const core = selected.filter(x => x === "cleaning" || x === "lawn");
  if (selected.length >= 2) return { state: "unlocked", text: lang === "es" ? "Combo desbloqueado: extra premium gratis cada mes" : "Bundle unlocked: free premium add-on every month" };
  if (selected.length === 1) {
    const add = core[0] === "cleaning" ? "lawn" : "cleaning";
    return { state: "add", add, cta: lang === "es" ? "Agregar" : "Add it", text: lang === "es" ? `Agrega ${SERVICE_NAME[add].es} y recibe un extra gratis cada mes` : `Add ${SERVICE_NAME[add].en} and get a free add-on every month` };
  }
  return { state: "offer", text: lang === "es" ? "Agrega un 2º servicio → extra premium gratis cada mes (valor hasta $55)" : "Add a 2nd service → free premium add-on every month (up to $55 value)" };
}
export const STEP_BAR = {
  count: (n: number, lang: Lang) => lang === "es" ? `${n} ${n === 1 ? "servicio seleccionado" : "servicios seleccionados"}` : `${n} ${n === 1 ? "service" : "services"} selected`,
  next: { en: "Next: your price", es: "Siguiente: tu precio" } as Copy,
  hint: { en: "Choose at least one service", es: "Elige al menos un servicio" } as Copy,
  autosize: { en: "Auto-size my home (optional)", es: "Medir mi casa automáticamente (opcional)" } as Copy,
};
