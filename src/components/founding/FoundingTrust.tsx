import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, X } from "lucide-react";
import Expander from "@/components/motion/Expander";
import { useReveal } from "@/lib/motion";
import { GROUP_SCOPES, SCOPE_TITLE, txt, useServiceScope, type ScopeGroup } from "@/lib/serviceScope";
import { AFTER_RESERVE, CAR_CARD, CONCIERGE, UPGRADE, UPGRADE_CLOSE, upgradeRows, type ReviewExcerpt } from "@/lib/foundingTrust";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import Stars from "@/components/founding/Stars";

type Lang = "en" | "es";

/** "Already have help? See the Tidy difference." — typical arrangement vs Tidy; never a knock on individual workers. */
export function FoundingCompare({ lang, foundingOpen = true, ctaHref, onCta }: { lang: Lang; foundingOpen?: boolean; /** Other pages link to /founding instead of scrolling to the price card. */ ctaHref?: string; onCta?: () => void }) {
  const toPrice = () => {
    const card = document.querySelector<HTMLElement>('[data-testid="founding-quote-card"]');
    const calm = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };
  const { ref, visible } = useReveal(0.12);
  return (
    <section ref={ref as never} className={`founding-compare-section ${visible ? "is-in" : ""}`} data-testid="founding-compare" aria-labelledby="founding-compare-title">
      <h2 id="founding-compare-title" aria-label={UPGRADE.heading[lang]}>
        <span aria-hidden="true">{UPGRADE.headingParts[lang][0]}<span className="founding-compare-swash">{UPGRADE.headingParts[lang][1]}</span>{UPGRADE.headingParts[lang][2]}<span className="founding-compare-sparkle">✦<i>✦</i></span></span>
      </h2>
      {(() => {
        const rows = upgradeRows(foundingOpen);
        return (
          <div className="founding-versus" style={{ ["--n" as string]: rows.length }}>
            <div className="founding-versus-panel is-tidy" data-testid="founding-versus-tidy">
              <h3>{UPGRADE.tidy[lang]}</h3>
              <ul>{rows.map((row, i) => <li key={row.key} data-row={row.key} style={{ ["--i" as string]: i }}><span className="founding-versus-mark" aria-hidden="true"><Check /></span><strong>{row.tidy[lang]}</strong></li>)}</ul>
              <div className="founding-versus-foot">
                {ctaHref
                  ? <Link to={ctaHref} className="founding-versus-cta" data-testid="founding-compare-cta" onClick={onCta}>{UPGRADE.cta[lang]} <ArrowRight aria-hidden="true" /></Link>
                  : <button type="button" className="founding-versus-cta" data-testid="founding-compare-cta" onClick={toPrice}>{UPGRADE.cta[lang]} <ArrowRight aria-hidden="true" /></button>}
                <p>{UPGRADE_CLOSE.reserve[lang]}</p>
              </div>
            </div>
            <div className="founding-versus-panel is-typical" data-testid="founding-versus-typical">
              <h3>{UPGRADE.typical[lang]}</h3>
              <ul>{rows.map(row => <li key={row.key} data-row={row.key}><span><small>{row.label[lang]}</small>{row.typical[lang]}</span></li>)}</ul>
              <div className="founding-versus-foot" aria-hidden="true" />
            </div>
          </div>
        );
      })()}
      <p className="founding-versus-close" data-testid="founding-switch-close"><strong>{UPGRADE_CLOSE.heading[lang]}</strong> {UPGRADE_CLOSE.body[lang]}{foundingOpen ? ` ${UPGRADE_CLOSE.founding[lang]}` : ""}</p>
      <p className="founding-compare-care"><a href={`tel:${PHONE_TEL}`}>{UPGRADE.care[lang]}</a></p>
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
  const strip = useRef<HTMLUListElement>(null);
  // Advances one review every 7s; any touch, hover or focus stops it for good.
  useEffect(() => {
    const el = strip.current;
    if (!el || reviews.length < 2 || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stopped = false;
    const stop = () => { stopped = true; window.clearInterval(timer); };
    const timer = window.setInterval(() => {
      if (stopped || document.hidden || el.offsetParent === null || el.scrollWidth <= el.clientWidth + 4) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const step = (el.firstElementChild as HTMLElement | null)?.getBoundingClientRect().width ?? el.clientWidth;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + step + 10, behavior: "smooth" });
    }, 7000);
    const events = ["pointerdown", "touchstart", "focusin", "wheel", "mouseenter"] as const;
    events.forEach(e => el.addEventListener(e, stop, { passive: true, once: true }));
    return () => { stop(); events.forEach(e => el.removeEventListener(e, stop)); };
  }, [reviews.length]);
  if (!reviews.length) return null;
  return (
    <ul ref={strip} className={`founding-review-strip founding-review-strip--${placement}`} data-testid={placement === "hero" ? "founding-review-strip" : "founding-review-strip-below"} aria-label={lang === "es" ? "Reseñas de Google" : "Google reviews"} tabIndex={0}>
      {reviews.map(r => <li key={r.id}><Stars lang={lang} /><cite>{r.name}</cite><q>{r.text}</q></li>)}
    </ul>
  );
}

/** Corporate concierge line: one quiet card, no owner name, photo or initials. */
export function ConciergeNote({ lang, onCall }: { lang: Lang; onCall?: () => void }) {
  return (
    <aside className="founding-concierge-note" data-testid="founding-concierge-note">
      <p><strong>{CONCIERGE.lead[lang]}</strong> · <a href={`tel:${PHONE_TEL}`} onClick={onCall}>{PHONE_DISPLAY}</a> · {CONCIERGE.tail[lang]}</p>
    </aside>
  );
}

/** "What's included" on a plan card: the real included and not-included lists, collapsed by default. */
export function PlanIncluded({ group, lang, label, testId }: { group: ScopeGroup; lang: Lang; label?: string; testId?: string }) {
  const { data: rows = [] } = useServiceScope();
  // Car care is Shine Wash: the wash list, then what the one-time Full Detail adds, then the exclusions.
  const car = group === "car_care";
  const base = GROUP_SCOPES[group][0];
  const yes = rows.filter(r => r.service === base && r.section === "included");
  const detail = car ? rows.filter(r => r.service === "car_detail" && r.section === "included") : [];
  const no = rows.filter(r => r.service === (car ? "car_detail" : base) && r.section === "not_included");
  if (!yes.length) return null;
  return (
    <Expander label={label ?? (lang === "es" ? "Qué incluye" : "What's included")} className="founding-plan-included" testId={testId ?? `founding-plan-included-${group}`}>
      <ul>{yes.map(r => <li key={r.id}><Check aria-hidden="true" />{txt(r, lang)}</li>)}</ul>
      {detail.length > 0 && <>
        <p data-testid="founding-car-detail-title">{CAR_CARD.detailTitle[lang]}</p>
        <ul>{detail.map(r => <li key={r.id}><Check aria-hidden="true" />{txt(r, lang)}</li>)}</ul>
      </>}
      {no.length > 0 && <>
        <p>{lang === "es" ? "No incluye" : "Not included"}</p>
        <ul className="is-not">{no.map(r => <li key={r.id}><X aria-hidden="true" />{txt(r, lang)}</li>)}</ul>
      </>}
    </Expander>
  );
}
