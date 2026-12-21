/**
 * Car Care while it is priority-list only (owner rule, Dec 8 2026): the page shows no prices,
 * only "Pricing announced at opening" and the priority-list form.
 */
export const CAR_PRICING_LATER = { en: "Pricing announced at opening", es: "Precios anunciados en la apertura" };
export const CAR_PRICING_LATER_SUB = { en: "Join the priority list and you hear first.", es: "Únete a la lista prioritaria y te avisamos primero." };
const PRICE_ANSWER = "Pricing is announced at opening. Join the priority list and you hear first.";
const OVERSIZED_ANSWER = "3-row SUVs, full-size trucks and vans are size 3: a size, never a surcharge. Commercial vans and lifted trucks are quoted individually.";

type PricedConfig = {
  priceAnchor: string; stickyLabel: string; savingsCallout: string;
  plans: unknown[]; faqs: { q: string; a: string }[];
  bundleCta: { title: string; body: string; targetServices: string };
  seo: { title: string; description: string; canonical: string; priceRange: string; service?: unknown };
};

/** Returns the same page content with every price removed. */
export function carPriorityConfig<T extends PricedConfig>(config: T): T {
  return {
    ...config,
    priceAnchor: "", savingsCallout: "", plans: [],
    stickyLabel: "Car Care · Priority list · coming soon",
    faqs: config.faqs.map(f => !f.a.includes("$") ? f : { q: f.q, a: /price|full detail/i.test(f.q) ? PRICE_ANSWER : OVERSIZED_ANSWER }),
    bundleCta: { ...config.bundleCta, title: "Car Care is coming soon." },
    seo: {
      ...config.seo, priceRange: "", service: undefined,
      description: "Car care at your home in Pinecrest and Kendall (33156, 33183, 33186). 2 washes a month, inside and out. Priority list open. Pricing announced at opening.",
    },
  };
}
