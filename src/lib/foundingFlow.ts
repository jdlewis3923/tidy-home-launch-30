/**
 * /founding Services → Size → Price flow (owner brief, Dec 9 2026): pre-filled choices, the rule for
 * skipping the size step, the wording of the service cards and size step, and the repeated-tap detector.
 * Presentation and defaults only: every price still comes from the wizard's one quote path.
 */
import { cleaningBand, cleaningSizeFromRange, type CanonCadence, type CleaningSize, type SizeSelection } from "./pricing-canon";

type Lang = "en" | "es";
type Copy = Record<Lang, string>;

/** Pre-filled at the smallest size so the first price shown matches the advertised "from" price (owner, Dec 20 2026); still editable, still confirmed before any charge. */
export const DEFAULT_SIZE = { cleaning: 1, lawn: 1 } as const;
/** Once a month, so the first price sits close to the "From" price on the card; every 2 weeks and weekly are one tap away with their prices. */
export const DEFAULT_CADENCE: CanonCadence = "monthly";

/** One service with complete (pre-filled) choices goes straight from Services to Price. */
export const canSkipSizes = (serviceCount: number, sizesDone: boolean) => serviceCount === 1 && sizesDone;

export const FLOW = {
  seePrice: { en: "See my price", es: "Ver mi precio" } as Copy,
  hint: { en: "Tap a service above", es: "Toca un servicio arriba" } as Copy,
  add: { en: "Add", es: "Agregar" } as Copy,
  added: { en: "Added", es: "Agregado" } as Copy,
  /** Service cards carry a value line, never a price: the price is revealed once, on the Price step. */
  cardLine: {
    cleaning: { en: "Every room, top to bottom", es: "Cada habitación, de arriba abajo" } as Copy,
    lawn: { en: "Mow, edge, trim, blow", es: "Corte, bordes, orillas y soplado" } as Copy,
    detailing: { en: "Washed and detailed at home", es: "Lavado y detallado en casa" } as Copy,
  },
  moreBaths: { en: "More bathrooms than usual?", es: "¿Más baños de lo normal?" } as Copy,
  recommended: { en: "Recommended", es: "Recomendado" } as Copy,
  from: { en: "From", es: "Desde" } as Copy,
  totalFrom: { en: "Monthly total from", es: "Total mensual desde" } as Copy,
  walkthrough: { en: "Free walkthrough to confirm your exact price", es: "Visita gratis para confirmar tu precio exacto" } as Copy,
  lawnMeasure: { en: "Free measurement to confirm your exact price", es: "Medición gratis para confirmar tu precio exacto" } as Copy,
  overHome: { en: "Free walkthrough", es: "Visita gratis" } as Copy,
  carSoon: { en: "coming soon", es: "próximamente" } as Copy,
  carNotify: { en: "Get notified", es: "Avísame" } as Copy,
  included: { en: "See everything included", es: "Ver todo lo que incluye" } as Copy,
  includedLead: { en: "Exactly what each visit includes and doesn't.", es: "Exactamente lo que incluye y no incluye cada visita." } as Copy,
  addressTitle: { en: "Use my address to size my home", es: "Usa mi dirección para medir mi casa" } as Copy,
  addressPlaceholder: { en: "Street address", es: "Tu dirección" } as Copy,
  addressButton: { en: "Size my home", es: "Medir mi casa" } as Copy,
  confirm: { en: "We confirm your size from county records before anything is charged.", es: "Confirmamos tu tamaño con los registros del condado antes de cualquier cobro." } as Copy,
  orPick: { en: "Or pick the closest", es: "O elige el más cercano" } as Copy,
  total: { en: "Your plan so far", es: "Tu plan hasta ahora" } as Copy,
  zero: { en: "$0 today", es: "$0 hoy" } as Copy,
  quote: { en: "Custom quote", es: "Cotización personalizada" } as Copy,
};

const CADENCE: Record<CanonCadence, Copy> = {
  monthly: { en: "once a month", es: "una vez al mes" },
  biweekly: { en: "every 2 weeks", es: "cada 2 semanas" },
  weekly: { en: "weekly", es: "cada semana" },
};
/** Legend under the size options: which frequency the prices shown are for. */
export const pricesAt = (cadence: CanonCadence, lang: Lang) =>
  lang === "es" ? `Precio mensual · ${CADENCE[cadence].es}` : `Monthly price · ${CADENCE[cadence].en}`;

const bandName = (size: CleaningSize, lang: Lang) => {
  const name = cleaningBand(size)?.name ?? "";
  return lang === "es" ? name.replace("Size", "Tamaño").replace("Estate", "Residencia") : name;
};

/** How the bathroom count changes the size, in one plain line under the stepper. Never a silent change. */
export function bathNote(range: SizeSelection | null, baths: string, lang: Lang): string {
  if (typeof range !== "number" || !baths) return "";
  const band = cleaningBand(range);
  if (!band) return "";
  const priced = cleaningSizeFromRange(range, Number(baths));
  if (priced === range) return lang === "es" ? `Hasta ${band.baths} baños entran en ${bandName(range, lang)}.` : `Up to ${band.baths} bathrooms fit ${bandName(range, lang)}.`;
  if (priced === "quote") return lang === "es" ? `Con ${baths} baños, confirmamos tu precio exacto en una visita gratis.` : `With ${baths} baths, a free walkthrough confirms your exact price.`;
  return lang === "es" ? `Con ${baths} baños lo cotizamos como ${bandName(priced as CleaningSize, lang)}.` : `With ${baths} baths we'll price this as ${bandName(priced as CleaningSize, lang)}.`;
}

/** "Usually 3 bed · 2–2.5 bath": how a visitor recognizes their home on each size card. Bathrooms run from the size's typical count to the most it allows. */
export function typicalLine(size: CleaningSize, lang: Lang): string {
  const band = cleaningBand(size);
  if (!band) return "";
  const low = Math.min(band.size, band.baths);
  const baths = low === band.baths ? String(low) : `${low}–${band.baths}`;
  const beds = band.hint.replace("Usually ", "").replace(" bedrooms", "");
  if (lang === "es") return `Generalmente ${beds ? `${beds} hab. · ` : ""}${baths} baños`;
  return `Usually ${beds ? `${beds} bed · ` : ""}${baths} bath`;
}

/** Homes and lawns above the listed sizes are shown "From" the largest listed size, then confirmed in person; billing and verification are unchanged. */
export const QUOTE_FROM_SIZE = { cleaning: 5, lawn: 3 } as const;

/** Counts real changes of one service's size; true once, at the second change. */
export function reselectCounter() {
  const counts: Record<string, number> = {};
  return (service: string): boolean => (counts[service] = (counts[service] ?? 0) + 1) === 2;
}

/** Reports once when the same target is tapped `threshold` times inside `windowMs`. */
export function repeatedTapDetector(threshold = 3, windowMs = 5000) {
  let key = "";
  let times: number[] = [];
  return (target: string, now: number): number | null => {
    if (target !== key) { key = target; times = []; }
    times = times.filter(t => now - t <= windowMs);
    times.push(now);
    return times.length === threshold ? threshold : null;
  };
}
