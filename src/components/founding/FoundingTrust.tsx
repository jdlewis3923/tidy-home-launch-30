import { ArrowRight, Check } from "lucide-react";
import { AFTER_RESERVE, CONCIERGE, UPGRADE, upgradeRows, type ReviewExcerpt } from "@/lib/foundingTrust";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";

type Lang = "en" | "es";

/** "Already have help? Here's the upgrade." — typical arrangement vs Tidy; never a knock on individual workers. */
export function FoundingCompare({ lang, foundingOpen = true }: { lang: Lang; foundingOpen?: boolean }) {
  const toPrice = () => {
    const card = document.querySelector<HTMLElement>('[data-testid="founding-quote-card"]');
    const calm = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };
  return (
    <section className="founding-compare-section" data-testid="founding-compare" aria-labelledby="founding-compare-title">
      <h2 id="founding-compare-title">{UPGRADE.heading[lang]}</h2>
      <p className="founding-compare-sub">{UPGRADE.sub[lang]}</p>
      <div className="founding-compare" role="table" aria-labelledby="founding-compare-title">
        <div role="row" className="founding-compare-head"><span role="columnheader" /><span role="columnheader">{UPGRADE.typical[lang]}</span><span role="columnheader">{UPGRADE.tidy[lang]}</span></div>
        {upgradeRows(foundingOpen).map(row => (
          <div role="row" key={row.key} className="founding-compare-row" data-row={row.key}>
            <span role="rowheader">{row.label[lang]}</span>
            <span role="cell">{row.typical[lang]}</span>
            <span role="cell" className="is-tidy"><Check aria-hidden="true" />{row.tidy[lang]}</span>
          </div>
        ))}
      </div>
      <button type="button" className="founding-compare-cta" data-testid="founding-compare-cta" onClick={toPrice}>{UPGRADE.cta[lang]} <ArrowRight aria-hidden="true" /></button>
    </section>
  );
}

/** Four numbered steps after reserving. `compact` is the short list above the Reserve button. */
export function AfterReserveSteps({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  if (compact) return (
    <div className="founding-after-compact" data-testid="founding-after-compact">
      <p>{AFTER_RESERVE.heading[lang]}</p>
      <ol>{AFTER_RESERVE.steps.map((step, i) => <li key={i}><span aria-hidden="true">{i + 1}</span><span><strong>{step.h[lang]}.</strong> {step.d[lang]}</span></li>)}</ol>
    </div>
  );
  return (
    <ol className="founding-after-grid" data-testid="founding-after-steps">
      {AFTER_RESERVE.steps.map((step, i) => <li key={i} style={{ animationDelay: `${i * 110}ms` }}><span aria-hidden="true">{i + 1}</span><div><strong>{step.h[lang]}</strong><p>{step.d[lang]}</p></div></li>)}
    </ol>
  );
}

/** Real Google review excerpts, shown whole. Renders nothing when none qualify. */
/** placement: "hero" shows on wide screens; "below" shows on phones under the ZIP card, so the ZIP buttons stay on the first screen. */
export function FoundingReviewStrip({ reviews, lang, placement = "hero" }: { reviews: ReviewExcerpt[]; lang: Lang; placement?: "hero" | "below" }) {
  if (!reviews.length) return null;
  return (
    <ul className={`founding-review-strip founding-review-strip--${placement}`} data-testid={placement === "hero" ? "founding-review-strip" : "founding-review-strip-below"} aria-label={lang === "es" ? "Reseñas de Google" : "Google reviews"} tabIndex={0}>
      {reviews.map(r => <li key={r.id}><span aria-label={lang === "es" ? "5 de 5 estrellas" : "5 out of 5 stars"}>★★★★★</span><cite>{r.name}</cite><q>{r.text}</q></li>)}
    </ul>
  );
}

/** Corporate concierge line: one quiet card, no owner name, photo or initials. */
export function ConciergeNote({ lang, onCall }: { lang: Lang; onCall?: () => void }) {
  return (
    <aside className="founding-concierge-note" data-testid="founding-concierge-note">
      <p>{CONCIERGE.lead[lang]} <a href={`tel:${PHONE_TEL}`} onClick={onCall}>{PHONE_DISPLAY}</a> · {CONCIERGE.tail[lang]}.</p>
    </aside>
  );
}
