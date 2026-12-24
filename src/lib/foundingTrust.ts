/**
 * Trust and clarity copy for /founding, the home page and the service pages (EN + Miami Spanish, always "tú") and the small rules behind it.
 * Prices and visit counts come from the pricing canon; review text is always verbatim.
 */
import { BILLED_MONTHLY, SIZE_PRICES, CLEANING_MONTHLY, CLEANING_BANDS, SHINE_MONTHLY, CAR_DETAIL_ONCE_PRICES } from "@/lib/pricing-canon";
import { perVisitPrice } from "@/lib/priceDisplay";
import { perVisitPrice, visitsPerMonth, visitsLabel } from "@/lib/priceDisplay";
import { shortName, type GoogleReview } from "@/lib/googleReviews";
import { FIRST_VISITS_LINE as LAUNCH_FIRST_VISITS } from "@/lib/launch";

type Lang = "en" | "es";
type Copy = Record<Lang, string>;

export const HERO_SUBLINE: Copy = {
  en: "Tidy is your home's own team: the people who take care of your house, your lawn and your car, so you don't have to.",
  es: "Tidy es el equipo propio de tu hogar: las personas que cuidan tu casa, tu grama y tu carro, para que tú no tengas que hacerlo.",
};
export const HANGER_SUBLINE: Copy = {
  en: "You found our card on your door. Here's your founding price, in 60 seconds.",
  es: "Encontraste nuestra tarjeta en tu puerta. Aquí está tu precio fundador, en 60 segundos.",
};
/** Book-now line (Dec 21 2026), from the launch canon. */
export const FIRST_VISITS_LINE: Copy = LAUNCH_FIRST_VISITS;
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
  sub: { en: "Same home. Less to manage. Better guaranteed.", es: "El mismo hogar. Menos que coordinar. Mejor garantía." } as Copy,
  typical: { en: "Separate providers", es: "Proveedores separados" } as Copy,
  tidy: { en: "Tidy membership", es: "Membresía Tidy" } as Copy,
  cta: { en: "See my price", es: "Ver mi precio" } as Copy,
  care: { en: "Tidy Customer Care · (786) 829-1141 · call or text", es: "Atención al Cliente Tidy · (786) 829-1141 · llama o escribe" } as Copy,
  /** Owner-supplied Dec 8 2026 (final; supersedes every earlier row list). Compares arrangements, never people. */
  rows: [
    { key: "provider", label: { en: "One provider", es: "Un solo proveedor" }, typical: { en: "A different company or person for each service", es: "Una empresa o persona distinta para cada servicio" }, tidy: { en: "House, lawn and car: one company, one membership", es: "Casa, grama y carro: una empresa, una membresía" } },
    { key: "guarantee", label: { en: "Service Guarantee", es: "Garantía de Servicio" }, typical: { en: "No written guarantee", es: "Sin garantía por escrito" }, tidy: { en: "48-Hour Service Guarantee: if it's not right, we return and make it right at no charge", es: "Garantía de Servicio de 48 horas: si algo no queda bien, regresamos y lo corregimos sin costo" } },
    { key: "care", label: { en: "Customer Care", es: "Atención al Cliente" }, typical: { en: "One person's cell phone", es: "El celular de una sola persona" }, tidy: { en: "Tidy Customer Care: (786) 829-1141, call or text, Mon–Sat 8–6", es: "Atención al Cliente Tidy: (786) 829-1141, llama o escribe, lun–sáb 8–6" } },
    { key: "accountability", label: { en: "Accountability", es: "Responsabilidad" }, typical: { en: "Quality depends on who shows up", es: "La calidad depende de quién llegue" }, tidy: { en: "The Tidy team, trained and uniformed, with Tidy accountable for every visit", es: "El equipo de Tidy, entrenado y uniformado, con Tidy responsable de cada visita" } },
    { key: "billing", label: { en: "Billing", es: "Facturación" }, typical: { en: "Separate payments to each provider", es: "Pagos separados a cada proveedor" }, tidy: { en: "One monthly bill, managed in one place", es: "Una sola factura mensual, todo en un solo lugar" } },
    { key: "bundle", label: { en: "Bundle value", es: "Valor del paquete" }, typical: { en: "Nothing extra for combining services", es: "Nada extra por combinar servicios" }, tidy: { en: "A premium add-on every month at no charge when you bundle", es: "Un adicional premium cada mes sin costo al combinar servicios" } },
    { key: "price", label: { en: "Price protection", es: "Protección de precio" }, typical: { en: "Rates change without notice", es: "Las tarifas cambian sin aviso" }, tidy: { en: "Founding rate locked for the life of your membership", es: "Tarifa fundadora congelada mientras seas miembro" } },
    { key: "flexibility", label: { en: "Flexibility", es: "Flexibilidad" }, typical: { en: "Informal, case by case", es: "Informal, según el caso" }, tidy: { en: "Month to month: skip, pause or cancel anytime", es: "Mes a mes: salta, pausa o cancela cuando quieras" } },
  ] as { key: "provider" | "guarantee" | "care" | "accountability" | "billing" | "bundle" | "price" | "flexibility"; label: Copy; typical: Copy; tidy: Copy }[],
};
/** /founding close under the comparison: removes the risk of switching. */
export const UPGRADE_CLOSE = {
  reserve: { en: "Free to book. No card.", es: "Reservar es gratis. Sin tarjeta." } as Copy,
  heading: { en: "Nothing to cancel today.", es: "No tienes que cancelar nada hoy." } as Copy,
  body: { en: "Keep your current help until your first Tidy visit.", es: "Conserva tu ayuda actual hasta tu primera visita de Tidy." } as Copy,
  founding: { en: "If that visit is not perfect, it is free.", es: "Si esa visita no es perfecta, es gratis." } as Copy,
};

/** The locked founding price is only promised while founding homes remain in the visitor's ZIP. */
export const upgradeRows = (foundingOpen: boolean) => (foundingOpen ? UPGRADE.rows : UPGRADE.rows.filter(r => r.key !== "price"));

/** The real flow: no card to reserve, price approved, first visit perfect or free. */
export const AFTER_RESERVE = {
  eyebrow: { en: "Three steps", es: "Tres pasos" } as Copy,
  heading: { en: "What happens after you book", es: "Qué pasa después de reservar" } as Copy,
  steps: [
    { h: { en: "Book my Tidy", es: "Reserva mi Tidy" }, d: { en: "Free. No card.", es: "Gratis. Sin tarjeta." } },
    { h: { en: "You approve your final price", es: "Tú apruebas tu precio final" }, d: { en: "Nothing is charged until after your first visit.", es: "No se cobra nada hasta después de tu primera visita." } },
    { h: { en: "Tidy Customer Care confirms your first visit day", es: "Tidy Customer Care confirma el día de tu primera visita" }, d: { en: "Perfect, or it's free.", es: "Perfecta, o es gratis." } },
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

/** Owner, Dec 19 2026: the steps reassure; no home or lawn size check is shown. Same steps on every page. */
export function afterReserveSteps(_lead: "cleaning" | "lawn" = "cleaning") {
  return AFTER_RESERVE.steps;
}

export const CAR_CHIP: Copy = { en: "Priority list", es: "Lista prioritaria" };
/** Owner, Dec 13 2026: the car card shows its price, not "coming soon" (matches the blue pricing ad); the Priority list chip stays until car booking opens. */
export const CAR_LATER: Copy = { en: `From $${SHINE_MONTHLY[1]} a month`, es: `Desde $${SHINE_MONTHLY[1]} al mes` };
/** The car card on every plan grid (owner, Dec 21 2026): one plan, Shine Wash, plus the one-time Full Detail. */
export const CAR_CARD = {
  plan: { en: `Shine Wash — 2 washes a month, inside and out — from $${SHINE_MONTHLY[1]}/mo`, es: `Lavado Shine — 2 lavados al mes, por dentro y por fuera — desde $${SHINE_MONTHLY[1]}/mes` } as Copy,
  short: { en: "Shine Wash — 2 washes a month, inside and out", es: "Lavado Shine — 2 lavados al mes, por dentro y por fuera" } as Copy,
  detail: { en: `Need a full detail? Add one anytime from $${CAR_DETAIL_ONCE_PRICES[1]}.`, es: `¿Necesitas un detallado completo? Agrégalo cuando quieras desde $${CAR_DETAIL_ONCE_PRICES[1]}.` } as Copy,
  detailTitle: { en: "Full detail — anytime, one-time", es: "Detallado completo — cuando quieras, pago único" } as Copy,
};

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
      { en: "Kitchen, baths, floors, dusting, baseboards and blinds", es: "Cocina, baños, pisos, polvo, zócalos y persianas" },
      { en: "Same Tidy Pro, same written checklist", es: "El mismo Pro de Tidy, la misma lista escrita" },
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
export function foundingCounter(left: number, cap: number, lang: Lang, showDeadline = false): string {
  if (left <= 0) return lang === "es" ? "Los hogares fundadores están completos" : "Founding homes are fully reserved";
  if (showsRemaining(left, cap)) return lang === "es" ? `Quedan ${left} de ${cap} hogares fundadores` : `${left} of ${cap} founding homes left`;
  if (showDeadline) return lang === "es" ? `Las tarifas fundadoras terminan el 10 de enero · ${cap} hogares por código postal` : `Founding pricing ends Jan 10 · ${cap} homes per ZIP`;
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
  return { state: "offer", text: lang === "es" ? "Agrega un 2º servicio → extra premium gratis cada mes" : "Add a 2nd service → free premium add-on every month" };
}
export const STEP_BAR = {
  count: (n: number, lang: Lang) => lang === "es" ? `${n} ${n === 1 ? "servicio seleccionado" : "servicios seleccionados"}` : `${n} ${n === 1 ? "service" : "services"} selected`,
  next: { en: "Next: your price", es: "Siguiente: tu precio" } as Copy,
  hint: { en: "Choose at least one service", es: "Elige al menos un servicio" } as Copy,
};

/** ── /founding steps 3–5 (Dec 8 2026 friction pass) ── */
/** Real per-visit saving of a cadence against once a month, for the chosen size (size 1 until one is picked). */
// Owner policy (Dec 23-24 2026): every 2 weeks = 26 scheduled visits a year, weekly = 52, at the flat monthly price,
// so the per-visit saving is measured per scheduled visit (monthly x 12 / visits a year), not monthly / 2 or 4.
export function cadenceSavingPct(service: "cleaning" | "lawn", size: number | null, cadence: "monthly" | "biweekly" | "weekly"): number {
  const table = (service === "cleaning" ? CLEANING_MONTHLY : BILLED_MONTHLY.lawn) as Record<number, Record<string, number>>;
  const row = table[size ?? 1] ?? table[1];
  return Math.round((1 - perVisitPrice(row[cadence], cadence) / row.monthly) * 100);
}
const CADENCE_NAME = { monthly: { en: "Once a month", es: "Una vez al mes" }, biweekly: { en: "Every 2 weeks", es: "Cada 2 semanas" }, weekly: { en: "Weekly", es: "Cada semana" } };
/** "Every 2 weeks · save 8% a visit" */
export function frequencyLabel(service: "cleaning" | "lawn", size: number | null, cadence: "monthly" | "biweekly" | "weekly", lang: Lang): string {
  const pct = cadenceSavingPct(service, size, cadence);
  const name = CADENCE_NAME[cadence][lang];
  return pct > 0 ? `${name} · ${lang === "es" ? `ahorra ${pct}% por visita` : `save ${pct}% a visit`}` : name;
}
/** Bathroom stepper: 1 to 7 ("7+") in half steps. */
export const BATHS_MIN = 1, BATHS_MAX = 7;
export function stepBaths(value: string, dir: 1 | -1): string {
  const n = Number(value) || BATHS_MIN;
  return String(Math.min(BATHS_MAX, Math.max(BATHS_MIN, Math.round((n + dir * 0.5) * 2) / 2)));
}
export const bathsLabel = (value: string) => (Number(value) >= BATHS_MAX ? "7+" : value);
/** Typical bathroom count for a home size: one per size step, never above what the size allows, so the default never moves the price. */
export function typicalBaths(size: number): string {
  const band = CLEANING_BANDS.find(b => b.size === size);
  return String(band ? Math.min(band.size, band.baths) : BATHS_MIN);
}
/** "About 4" visits a month on the price step; exact visits stay in each service line. */
export const aboutVisits = (n: number, lang: Lang) => `${lang === "es" ? "Aprox." : "About"} ${Math.max(1, Math.round(n))}`;
/** The card header: "1 visit a month" when the count is exact, "About 4 visits a month" when it is rounded. */
export const visitsHeadline = (n: number, lang: Lang) => {
  const shown = Math.max(1, Math.round(n));
  const noun = lang === "es" ? `${shown === 1 ? "visita" : "visitas"} al mes` : `${shown === 1 ? "visit" : "visits"} a month`;
  return Number.isInteger(n) ? `${shown} ${noun}` : `${aboutVisits(n, lang)} ${noun}`;
};
export const STEPS_COPY = {
  autosize: { en: "Auto-size from my address", es: "Medir con mi dirección" } as Copy,
  seePrice: { en: "See my price", es: "Ver mi precio" } as Copy,
  /** One agreement for every selected service (replaces one checkbox per service). */
  scopeAgree: { en: "I've reviewed what's included for my services, and I understand my Pros use my home's water and electricity during visits.", es: "Revisé lo que incluyen mis servicios y entiendo que mis Pros usan el agua y la electricidad de mi casa durante las visitas." } as Copy,
  time: { en: "Preferred time (optional)", es: "Horario preferido (opcional)" } as Copy,
  noCharge: { en: "No charge today", es: "Sin cargo hoy" } as Copy,
  guarantee: { en: "48-hour Service Guarantee: if it's not right, we return and make it right at no charge.", es: "Garantía de Servicio de 48 horas: si algo no queda bien, regresamos y lo corregimos sin costo." } as Copy,
  planTotal: { en: "Plan total", es: "Total del plan" } as Copy,
};
