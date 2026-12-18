/**
 * Founding offer v2 (owner, Dec 15 2026). Prepared OFF. Switch to true only
 * after Justin approves at the Dec 20 checkpoint (fewer than 4 reservations).
 * When on, the /founding hero shows the full founding offer under the price line.
 * The $50 credit applies to every founding home's first month at conversion.
 */
export const FOUNDING_OFFER_V2 = false;

/** v3 first screen (owner, Dec 18 2026). Off until Justin approves the preview at /founding?hero=v3. */
export const FOUNDING_HERO_V3 = false;

export const FOUNDING_OFFER_V2_COPY = {
  en: { lead: "Founding Home:", items: ["$50 off your first month", "Love your first visit or it's free", "Your rate never goes up", "Founding rates end January 10"] },
  es: { lead: "Hogar Fundador:", items: ["$50 de descuento en tu primer mes", "Si no te encanta tu primera visita, es gratis", "Tu precio nunca sube", "Los precios de fundador terminan el 10 de enero"] },
} as const;
