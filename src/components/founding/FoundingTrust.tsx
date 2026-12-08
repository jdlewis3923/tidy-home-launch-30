import { CalendarDays, ShieldCheck, Smartphone } from "lucide-react";
import { AFTER_RESERVE, COMPARE, FOUNDER, type ReviewExcerpt } from "@/lib/foundingTrust";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";

type Lang = "en" | "es";
const ICONS = { cover: CalendarDays, insurance: ShieldCheck, manage: Smartphone };

/** "Already have help?" — a quiet two-column comparison, never a knock on individual workers. */
export function FoundingCompare({ lang }: { lang: Lang }) {
  return (
    <section className="founding-compare-section" data-testid="founding-compare" aria-labelledby="founding-compare-title">
      <h2 id="founding-compare-title">{COMPARE.heading[lang]}</h2>
      <div className="founding-compare" role="table" aria-labelledby="founding-compare-title">
        <div role="row" className="founding-compare-head"><span role="columnheader" /><span role="columnheader">{COMPARE.typical[lang]}</span><span role="columnheader">{COMPARE.tidy[lang]}</span></div>
        {COMPARE.rows.map(row => {
          const Icon = ICONS[row.key];
          return <div role="row" key={row.key} className="founding-compare-row">
            <span role="rowheader"><Icon aria-hidden="true" />{row.label[lang]}</span>
            <span role="cell">{row.typical[lang]}</span>
            <span role="cell" className="is-tidy">{row.tidy[lang]}</span>
          </div>;
        })}
      </div>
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
export function FoundingReviewStrip({ reviews, lang }: { reviews: ReviewExcerpt[]; lang: Lang }) {
  if (!reviews.length) return null;
  return (
    <ul className="founding-review-strip" data-testid="founding-review-strip" aria-label={lang === "es" ? "Reseñas de Google" : "Google reviews"} tabIndex={0}>
      {reviews.map(r => <li key={r.id}><span aria-label={lang === "es" ? "5 de 5 estrellas" : "5 out of 5 stars"}>★★★★★</span><cite>{r.name}</cite><q>{r.text}</q></li>)}
    </ul>
  );
}

/** Founder note. The circle holds initials until a real photo of Justin is supplied. */
export function FounderNote({ lang, onCall }: { lang: Lang; onCall?: () => void }) {
  return (
    <aside className="founding-founder-note" data-testid="founding-founder-note" aria-label={FOUNDER.role[lang]}>
      <span className="founding-founder-photo" aria-hidden="true">JL</span>
      <div>
        <p>{FOUNDER.note[lang]} <a href={`tel:${PHONE_TEL}`} onClick={onCall}>{PHONE_DISPLAY}</a>.</p>
        <p className="founding-founder-sign">Justin Lewis<small>{FOUNDER.role[lang]}</small></p>
      </div>
    </aside>
  );
}
