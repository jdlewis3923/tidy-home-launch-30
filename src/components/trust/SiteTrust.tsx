import type { ReactNode } from "react";
import "@/styles/route-surfaces.css";
import { CalendarDays, Camera, Clock3, ShieldCheck, UserRoundCheck } from "lucide-react";
import { FoundingCompare } from "@/components/founding/FoundingTrust";
import { useFoundingHref } from "@/hooks/useFoundingHref";
import { pushEvent } from "@/lib/tracking";
import { TRUST_BADGES } from "@/lib/brand";
import { useLanguage } from "@/contexts/LanguageContext";
import { useGoogleListing, formatRating } from "@/lib/googleReviews";
import { AFTER_RESERVE, CONCIERGE, afterReserveSteps, reviewExcerpts } from "@/lib/foundingTrust";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";

type Lead = "cleaning" | "lawn";
const useLang = () => (useLanguage().language === "es" ? "es" : "en");
const TONE = { plain: "bg-background", alt: "bg-section-alt" };

/** "Already have help? See the Tidy difference." — the /founding section itself, with its button linking to /founding. */
export function HelpCompare({ children }: { lead?: Lead; tone?: keyof typeof TONE; children?: ReactNode }) {
  const lang = useLang();
  const href = useFoundingHref();
  return (
    <div className="site-compare" data-testid="help-compare">
      <FoundingCompare lang={lang} ctaHref={href} onCta={() => pushEvent("cta_click", { cta_id: "tidy_difference", cta_text: "See my price" })} />
      {children && <div className="mx-auto max-w-3xl px-4 pt-10">{children}</div>}
    </div>
  );
}

const BADGE_ICON = { insured: ShieldCheck, vetted: UserRoundCheck, photo: Camera, guarantee: Clock3, cancel: CalendarDays };
/** The five trust badges, in the same order as /founding. */
export function BrandTrustBar() {
  const lang = useLang();
  return (
    <section className="bg-background border-y py-6" data-testid="trust-badges">
      <ul className="max-w-6xl mx-auto flex flex-wrap justify-center gap-x-8 gap-y-3 px-4">
        {TRUST_BADGES.map(b => { const Icon = BADGE_ICON[b.key]; return <li key={b.key} className="flex items-center gap-2 text-sm font-semibold text-navy"><Icon className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />{b.label[lang]}</li>; })}
      </ul>
    </section>
  );
}

/** "What happens after you reserve": four numbered steps, placed near a page's main button. */
export function AfterReserve({ lead = "cleaning", tone = "plain", children }: { lead?: Lead; tone?: keyof typeof TONE; children?: ReactNode }) {
  const lang = useLang();
  return (
    <section className={`${TONE[tone]} py-16 px-4`} data-testid="after-reserve">
      <div className="max-w-5xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground text-center">{AFTER_RESERVE.heading[lang]}</h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-4 max-w-md md:max-w-none mx-auto">
          {afterReserveSteps(lead).map((step, i) => (
            <li key={i} className="flex md:block items-start gap-4 text-left">
              <span aria-hidden="true" className="shrink-0 w-10 h-10 rounded-full bg-primary text-primary-foreground inline-flex items-center justify-center font-bold text-sm md:mb-4">{i + 1}</span>
              <div>
                <h3 className="text-base font-bold text-foreground leading-snug">{step.h[lang]}</h3>
                <p className="text-sm text-text-mid mt-1 leading-relaxed">{step.d[lang]}</p>
              </div>
            </li>
          ))}
        </ol>
        {children}
      </div>
    </section>
  );
}

/** Corporate concierge line in a quiet card. No owner name, photo or initials. */
export function ConciergeLine({ className = "mt-10" }: { className?: string }) {
  const lang = useLang();
  return (
    <p data-testid="concierge-line" className={`${className} mx-auto max-w-xl rounded-xl border bg-card px-5 py-4 text-center text-sm leading-relaxed text-text-mid`}>
      <strong className="font-semibold text-foreground">{CONCIERGE.lead[lang]}</strong> · <a href={`tel:${PHONE_TEL}`} className="font-semibold text-primary whitespace-nowrap">{PHONE_DISPLAY}</a> · {CONCIERGE.tail[lang]}
    </p>
  );
}

/** Whole real Google reviews under a link to the listing. Renders nothing when none qualify. */
export function ReviewExcerptRow({ className = "mt-8" }: { className?: string }) {
  const lang = useLang();
  const listing = useGoogleListing();
  const reviews = listing ? reviewExcerpts(listing.reviews) : [];
  if (!listing || !reviews.length) return null;
  return (
    <div className={className} data-testid="review-excerpts">
      <a href={listing.maps_uri} target="_blank" rel="noopener noreferrer" className="block text-center text-sm font-semibold text-foreground">
        <span className="text-gold" aria-hidden="true">★★★★★</span> {formatRating(listing.rating)} · {listing.total_count} {lang === "es" ? "reseñas en Google" : "Google reviews"}
      </a>
      <ul tabIndex={0} aria-label={lang === "es" ? "Reseñas de Google" : "Google reviews"} className="mt-4 -mx-4 px-4 flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:overflow-visible">
        {reviews.map(r => (
          <li key={r.id} className="w-[78%] shrink-0 snap-center md:w-auto bg-card border rounded-xl p-4 text-left">
            <span className="text-gold text-xs" aria-label={lang === "es" ? "5 de 5 estrellas" : "5 out of 5 stars"}>★★★★★</span>
            <q className="mt-2 block text-sm leading-relaxed text-foreground/85">{r.text}</q>
            <cite className="mt-2 block text-xs not-italic font-semibold text-text-mid">{r.name}</cite>
          </li>
        ))}
      </ul>
    </div>
  );
}
