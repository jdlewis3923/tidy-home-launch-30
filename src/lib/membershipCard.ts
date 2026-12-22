/**
 * /founding "Building your membership" (owner concept, 8 Dec 2026): copy and pure rules for the
 * live Founding Member card and the story steps. Presentation only: prices, sizes and the founding
 * number come from the wizard and the reservation response, never from here.
 */
export type Lang = "en" | "es";
type Copy = Record<Lang, string>;
export type CardStep = "services" | "sizes" | "price" | "reserve" | "done";
export type Cadence = "monthly" | "biweekly" | "weekly";

/** Weeks (0-based, of the next 8) that get a visit dot: monthly 2, every 2 weeks 4, weekly 8. */
export function visitWeeks(cadence: Cadence): number[] {
  const every = cadence === "monthly" ? 4 : cadence === "biweekly" ? 2 : 1;
  return Array.from({ length: 8 }, (_, i) => i).filter(i => i % every === 0);
}

/** "07": founding numbers are always two digits on the card. */
export const memberNumber = (n: number) => String(n).padStart(2, "0");

/** "Nº 07 of 25 · 33156"; the number stays blank until the reservation returns one. */
export function cardNumberLine(number: number | null, cap: number, zip: string, lang: Lang): string {
  return `Nº ${number ? memberNumber(number) : "__"} ${lang === "es" ? "de" : "of"} ${cap}${zip ? ` · ${zip}` : ""}`;
}

/** "Welcome to Tidy, Ana. Founding Member Nº 07 of 25." A reservation without a founding number gets the welcome only. */
export function welcomeLine(first: string, number: number | null, cap: number, lang: Lang): string {
  const name = first.trim();
  const hello = lang === "es" ? `Bienvenido a Tidy${name ? `, ${name}` : ""}.` : `Welcome to Tidy${name ? `, ${name}` : ""}.`;
  if (!number) return hello;
  return `${hello} ${lang === "es" ? `Miembro Fundador Nº ${memberNumber(number)} de ${cap}.` : `Founding Member Nº ${memberNumber(number)} of ${cap}.`}`;
}

/** Step titles as [before, key word, after]; the key word carries the yellow swash. */
export function stepTitle(step: Exclude<CardStep, "done">, lang: Lang, lawnOnly = false, carOnly = false): [string, string, string] {
  const es = lang === "es";
  if (step === "services") return es ? ["Lo que ", "atendemos", ""] : ["What we'll ", "handle", ""];
  if (step === "sizes" && carOnly) return es ? ["Tu ", "carro", ""] : ["Your ", "car", ""];
  if (step === "sizes") return lawnOnly ? (es ? ["Tu grama, ", "a escala", ""] : ["Your lawn, ", "to scale", ""]) : (es ? ["Tu hogar, ", "a escala", ""] : ["Your home, ", "to scale", ""]);
  if (step === "price") return es ? ["Tu ", "membresía", ""] : ["Your ", "membership", ""];
  return es ? ["", "Asegura", " tu lugar"] : ["", "Claim", " your spot"];
}

export const CARD = {
  founding: { en: "Founding Member", es: "Miembro Fundador" } as Copy,
  member: { en: "Member", es: "Miembro" } as Copy,
  brand: { en: "Home Concierge", es: "Home Concierge" } as Copy,
  empty: { en: "Your services appear here", es: "Tus servicios aparecen aquí" } as Copy,
  total: { en: "Monthly total", es: "Total mensual" } as Copy,
  yourName: { en: "Your name", es: "Tu nombre" } as Copy,
  statement: { en: "Membership statement", es: "Estado de tu membresía" } as Copy,
  addon: { en: "Free premium add-on", es: "Adicional premium gratis" } as Copy,
  addonPick: { en: "Choose below", es: "Elige abajo" } as Copy,
  included: { en: "Included", es: "Incluido" } as Copy,
  seal: { en: "Founding rate locked for life", es: "Tarifa fundadora fija de por vida" } as Copy,
  deadline: { en: "Founding pricing ends Jan 10.", es: "Las tarifas fundadoras terminan el 10 de enero." } as Copy,
  guarantee: { en: "48-Hour Service Guarantee", es: "Garantía de Servicio de 48 horas" } as Copy,
  open: { en: "Show my membership card", es: "Ver mi tarjeta de membresía" } as Copy,
  close: { en: "Hide my membership card", es: "Ocultar mi tarjeta de membresía" } as Copy,
  quote: { en: "Custom quote", es: "Cotización personalizada" } as Copy,
};

export const STORY = {
  step: { en: "Step", es: "Paso" } as Copy,
  of: { en: "of", es: "de" } as Copy,
  atHome: (hood: string | null | undefined, lang: Lang) => hood ? (lang === "es" ? `En tu hogar de ${hood}. Elige uno, dos o los tres.` : `At your ${hood} home. Pick one, two or all three.`) : (lang === "es" ? "Elige uno, dos o los tres." : "Pick one, two or all three."),
  better: { en: "Better together", es: "Mejor juntos" } as Copy,
  tapSize: { en: "Tap or drag to your home size", es: "Toca o desliza hasta el tamaño de tu hogar" } as Copy,
  homeKinds: [
    { en: "Condo or apartment", es: "Condominio o apartamento" },
    { en: "Townhome", es: "Townhouse" },
    { en: "Single-family home", es: "Casa unifamiliar" },
    { en: "Large home", es: "Casa grande" },
    { en: "Estate", es: "Residencia" },
  ] as Copy[],
  baths: { en: "Bathrooms", es: "Baños" } as Copy,
  next8: { en: "Your next 8 weeks", es: "Tus próximas 8 semanas" } as Copy,
  week: { en: "Wk", es: "Sem" } as Copy,
  visits8: (n: number, lang: Lang) => lang === "es" ? `${n} visitas en 8 semanas` : `${n} visits in 8 weeks`,
  aerial: { en: "We measure grass only, from above.", es: "Medimos solo la grama, desde arriba." } as Copy,
  perks: { en: "Choose your free perk", es: "Elige tu beneficio gratis" } as Copy,
  yourPlan: { en: "Your plan", es: "Tu plan" } as Copy,
  pickFirst: { en: "Choose your sizes to see your price", es: "Elige tus tamaños para ver tu precio" } as Copy,
  details: { en: "Your details", es: "Tus datos" } as Copy,
  visit: { en: "Your visit", es: "Tu visita" } as Copy,
};

/** "Save 8% a visit" chip text, split from the frequency label so the saving reads as value. */
export function savingChip(pct: number, lang: Lang): string | null {
  return pct > 0 ? (lang === "es" ? `Ahorra ${pct}% por visita` : `Save ${pct}% a visit`) : null;
}
