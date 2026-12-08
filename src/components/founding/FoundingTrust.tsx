import { useEffect, useRef } from "react";
import { ArrowRight, CalendarDays, Camera, Check, CreditCard, Gift, IdCard, LockKeyhole, RefreshCw, ShieldCheck, X } from "lucide-react";
import Expander from "@/components/motion/Expander";
import { useReveal } from "@/lib/motion";
import { GROUP_SCOPES, txt, useServiceScope, type ScopeGroup } from "@/lib/serviceScope";
import { AFTER_RESERVE, CONCIERGE, UPGRADE, UPGRADE_LEAD, upgradeLead, upgradeRest, type ReviewExcerpt } from "@/lib/foundingTrust";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";

type Lang = "en" | "es";
const ROW_ICON = { price: LockKeyhole, guarantee: RefreshCw, proof: Camera, protection: ShieldCheck, door: IdCard, coverage: CalendarDays, paying: CreditCard, bundle: Gift };

/** "Already have help? See the Tidy difference." — typical arrangement vs Tidy; never a knock on individual workers. */
export function FoundingCompare({ lang, foundingOpen = true }: { lang: Lang; foundingOpen?: boolean }) {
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
      <ul className="founding-switch-lead" data-testid="founding-switch-lead">
        {upgradeLead(foundingOpen).map((row, i) => {
          const Icon = ROW_ICON[row.key];
          return (
            <li key={row.key} data-row={row.key} style={{ ["--i" as string]: i }}>
              <span className="founding-switch-kicker"><Icon aria-hidden="true" />{row.label[lang]}</span>
              <h3>{row.tidy[lang]}</h3>
              <p className="founding-switch-proof">{UPGRADE_LEAD.proof[row.key as keyof typeof UPGRADE_LEAD.proof][lang]}</p>
              <p className="founding-switch-typical"><b>{UPGRADE.typicalShort[lang]}</b> {row.typical[lang]}</p>
            </li>
          );
        })}
      </ul>
      <p className="founding-switch-rest-label">{UPGRADE_LEAD.restLabel[lang]}</p>
      <div className="founding-compare" role="table" aria-labelledby="founding-compare-title">
        <div role="row" className="founding-compare-head"><span role="columnheader" /><span role="columnheader">{UPGRADE.typical[lang]}</span><span role="columnheader" className="is-tidy">{UPGRADE.tidy[lang]}</span></div>
        {upgradeRest(foundingOpen).map((row, i) => {
          const Icon = ROW_ICON[row.key];
          return (
            <div role="row" key={row.key} className="founding-compare-row" data-row={row.key} style={{ ["--i" as string]: i + 3 }}>
              <span role="rowheader"><span className="founding-compare-icon" aria-hidden="true"><Icon /></span>{row.label[lang]}</span>
              <span role="cell"><b className="founding-compare-typical">{UPGRADE.typicalShort[lang]} </b>{row.typical[lang]}</span>
              <span role="cell" className="is-tidy"><span className="founding-compare-check" aria-hidden="true"><Check /></span>{row.tidy[lang]}</span>
            </div>
          );
        })}
      </div>
      <div className="founding-switch-close" data-testid="founding-switch-close">
        <div>
          <h3>{UPGRADE_LEAD.closeHeading[lang]}</h3>
          <p>{UPGRADE_LEAD.close[lang]}{foundingOpen ? ` ${UPGRADE_LEAD.closeFounding[lang]}` : ""}</p>
        </div>
        <button type="button" className="founding-switch-cta" data-testid="founding-compare-cta" onClick={toPrice}>{UPGRADE.cta[lang]} <ArrowRight aria-hidden="true" /></button>
      </div>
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
      {reviews.map(r => <li key={r.id}><span aria-label={lang === "es" ? "5 de 5 estrellas" : "5 out of 5 stars"}>★★★★★</span><cite>{r.name}</cite><q>{r.text}</q></li>)}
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
  const base = GROUP_SCOPES[group][0];
  const yes = rows.filter(r => r.service === base && r.section === "included");
  const no = rows.filter(r => r.service === base && r.section === "not_included");
  if (!yes.length) return null;
  return (
    <Expander label={label ?? (lang === "es" ? "Qué incluye" : "What's included")} className="founding-plan-included" testId={testId ?? `founding-plan-included-${group}`}>
      <ul>{yes.map(r => <li key={r.id}><Check aria-hidden="true" />{txt(r, lang)}</li>)}</ul>
      {no.length > 0 && <>
        <p>{lang === "es" ? "No incluye" : "Not included"}</p>
        <ul className="is-not">{no.map(r => <li key={r.id}><X aria-hidden="true" />{txt(r, lang)}</li>)}</ul>
      </>}
    </Expander>
  );
}
