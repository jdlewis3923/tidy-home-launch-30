/**
 * Helpers for the Google-Ads landing pages (/house-cleaning, /lawn-care,
 * /car-detailing, /bundle). Centralises constants so all 4 pages stay in lockstep.
 */

export const PHONE_DISPLAY = "(786) 829-1141";
export const PHONE_TEL = "+17868291141";

// Service area — exact list, no other ZIPs.
export { FOUNDING_ZIPS as SERVICE_ZIPS } from "@/lib/launch";
import { FOUNDING_ZIPS as SERVICE_ZIPS_ } from "@/lib/launch";
export const SERVICE_AREA_TEXT = "Pinecrest, Kendall & Kendall West — Miami-Dade";
export const SERVICE_AREA_TRUST = `Serving ${SERVICE_ZIPS_.join(" · ")}`;

// UTM params we forward end-to-end.
export const FORWARDED_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gclid",
  "promo",
  // Door-hanger QR attribution: source, printed ZIP, panel placement, language.
  "src",
  "zip",
  "placement",
  "lang",
  // Routing flag only — "the visitor already saw the founding offer".
  // Never written to landing_touches and never sent to Stripe metadata.
  "offer",
] as const;

/**
 * Build a URL with the page's incoming UTM/promo/gclid params merged in.
 * Page-specific overrides (service, plan, bundle, services) win.
 */
export function buildSignupHref(
  search: string,
  overrides: Record<string, string | undefined> = {}
): string {
  const incoming = new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const key of FORWARDED_PARAMS) {
    const v = incoming.get(key);
    if (v) out.set(key, v);
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined && v !== null && v !== "") out.set(k, v);
  }
  const qs = out.toString();
  return qs ? `/signup?${qs}` : "/signup";
}

/**
 * Marketing pages send every button to /founding with a page tag, so founding_events
 * shows which page produced the visit. Paths without a tag keep their own target.
 */
export const PAGE_SRC: Record<string, string> = { "/": "home", "/house-cleaning": "cleaning-page", "/lawn-care": "lawn-page", "/car-detailing": "car-page", "/bundle": "bundle-page" };
export function pageSrc(pathname: string): string | null {
  return PAGE_SRC[pathname.replace(/\/+$/, "") || "/"] ?? null;
}
/** /founding?src=<page tag> plus the campaign params (utm, gclid, promo, zip, lang) the visitor arrived with. */
export function foundingCtaHref(pathname: string, search = ""): string {
  const src = pageSrc(pathname);
  const incoming = new URLSearchParams(search);
  const out = new URLSearchParams();
  if (src) out.set("src", src);
  for (const key of FORWARDED_PARAMS) {
    if (key === "src" || key === "placement" || key === "offer") continue;
    const v = incoming.get(key);
    if (v) out.set(key, v);
  }
  const qs = out.toString();
  return qs ? `/founding?${qs}` : "/founding";
}
