import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useGoogleListing, formatRating } from "@/lib/googleReviews";
import { AFTER_RESERVE, CONCIERGE, UPGRADE, afterReserveSteps, reviewExcerpts } from "@/lib/foundingTrust";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";

type Lead = "cleaning" | "lawn";
const useLang = () => (useLanguage().language === "es" ? "es" : "en");
const TONE = { plain: "bg-background", alt: "bg-section-alt" };
const GRID = "grid grid-cols-1 md:grid-cols-[.62fr_1.2fr_1.3fr] gap-x-5";

/** "Already have help? See the Tidy difference." — the same eight rows as /founding, on every other page. */
export function HelpCompare({ tone = "plain", children }: { lead?: Lead; tone?: keyof typeof TONE; children?: ReactNode }) {
  const lang = useLang();
  return (
    <section className={`${TONE[tone]} py-16 px-4`} data-testid="help-compare" aria-labelledby="help-compare-title">
      <div className="max-w-3xl mx-auto">
        <h2 id="help-compare-title" className="text-2xl md:text-3xl font-bold text-foreground text-center text-balance">{UPGRADE.heading[lang]}</h2>
        <p className="mt-2 text-center text-sm text-text-mid">{UPGRADE.sub[lang]}</p>
        <div role="table" aria-labelledby="help-compare-title" className="mt-8 bg-card border rounded-xl text-left shadow-sm">
          <div role="row" className={`${GRID} hidden md:grid px-6 py-3 border-b text-[11px] uppercase tracking-widest font-bold`}>
            <span role="columnheader" />
            <span role="columnheader" className="text-text-light">{UPGRADE.typical[lang]}</span>
            <span role="columnheader" className="text-navy">{UPGRADE.tidy[lang]}</span>
          </div>
          {UPGRADE.rows.map(row => (
            <div role="row" key={row.key} data-row={row.key} className={`${GRID} gap-y-1.5 px-5 md:px-6 py-4 border-b last:border-b-0 md:items-center`}>
              <span role="rowheader" className="text-[11px] uppercase tracking-widest font-bold text-text-light">{row.label[lang]}</span>
              <span role="cell" className="text-sm leading-snug text-text-light">{row.typical[lang]}</span>
              <span role="cell" className="flex items-start gap-2 text-[15px] md:text-sm leading-snug font-bold text-navy"><Check className="mt-0.5 w-4 h-4 shrink-0 text-gold" strokeWidth={3.5} aria-hidden="true" />{row.tidy[lang]}</span>
            </div>
          ))}
        </div>
        <p className="mt-5 text-center text-sm font-semibold text-navy" data-testid="help-compare-care"><a href={`tel:${PHONE_TEL}`}>{UPGRADE.care[lang]}</a></p>
        {children}
      </div>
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
