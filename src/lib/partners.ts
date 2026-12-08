// Mirrored to supabase/functions/_shared/partners.ts (parity-tested). Partner signs use src=pt-<key>.
export const PARTNER_CREDIT_CENTS = 5000;
export const PARTNERS: Record<string, string> = {
  'pt-liveblowdry': 'Live Blow Dry', 'pt-usdryclean': 'US Dry Clean', 'pt-toothfairy': 'Tooth Fairy-Land',
  'pt-evolutionortho': 'Evolution Orthodontics', 'pt-woofgangpinecrest': 'Woof Gang Pinecrest',
  'pt-scenthoundpinecrest': 'Scenthound Pinecrest', 'pt-ocaquatics': 'Ocaquatics Kendall',
  'pt-kendallswim': 'Kendall Swim Academy', 'pt-victoryelite': 'Victory Elite Gymnastics',
  'pt-easycleaners': 'Easy Cleaners', 'pt-kendallpeds': 'Kendall Pediatric Dentistry',
  'pt-americanpeds': 'American Pediatric Dental', 'pt-woofgangkendall': 'Woof Gang Kendall',
  'pt-britishswim': 'British Swim School', 'pt-littleswimmers': 'Little Swimmers',
};
export function partnerFor(src: string | null | undefined): { key: string; name: string; creditCents: number } | null {
  const key = (src ?? '').trim().toLowerCase();
  const name = PARTNERS[key];
  return name ? { key, name, creditCents: PARTNER_CREDIT_CENTS } : null;
}
export const HOODS: Record<string, string> = { '33156': 'Pinecrest', '33183': 'Kendall', '33186': 'Kendall West' };
export const hoodFor = (zip: string | null | undefined) => HOODS[zip ?? ''] ?? null;
/** Attribution answer implied by the link a visitor arrived on; null = ask the visitor. */
export function heardFromSrc(src: string | null | undefined): 'door_hanger' | 'google' | 'nextdoor' | 'facebook_instagram' | 'referral' | 'other' | null {
  const s = (src ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith('hanger')) return 'door_hanger';
  if (s.startsWith('pt-')) return 'referral';
  if (s === 'refer' || s.startsWith('refer-')) return 'referral';
  if (s.startsWith('nd-') || s.startsWith('nextdoor')) return 'nextdoor';
  if (s.startsWith('google') || s === 'map' || s.startsWith('map-')) return 'google';
  if (s.startsWith('meta') || s.startsWith('facebook') || s.startsWith('fbg-') || s.startsWith('instagram') || s === 'fb' || s === 'ig') return 'facebook_instagram';
  // Tidy's own pages (home, cleaning-page, lawn-page, bundle-page): the visit is tagged, so the question is not asked.
  if (s === 'home' || s.endsWith('-page')) return 'other';
  return null;
}
export const partnerBanner = (name: string, es: boolean) => es ? `Cortesía de ${name}: $50 de crédito en tu primer mes` : `Courtesy of ${name}: $50 member credit on your first month`;
