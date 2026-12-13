/**
 * /founding trust pass (Dec 10 2026): the thin trust strip and the first-visit band.
 * Display only. Wording lives in lib/trustMarquee; the strip's items come from the admin-edited trust_marquee table.
 */
import "@/styles/founding-trust-pass.css";
import StepPhoto from "@/components/founding/StepPhoto";
import { useTrustMarquee } from "@/hooks/useTrustMarquee";
import { useReveal } from "@/lib/motion";
import { FIRST_VISIT } from "@/lib/trustMarquee";

type Lang = "en" | "es";

/** Thin strip that stays at the top of the screen. Drifts slowly; under reduced motion it is a still, scrollable row. */
export function TrustMarquee({ lang }: { lang: Lang }) {
  const items = useTrustMarquee();
  const row = (hidden: boolean) => <ul aria-hidden={hidden || undefined}>{items.map(i => <li key={i.id}><span className="ft-indicator" aria-hidden="true"><span className="w-2 h-2 rounded-full bg-success animate-pulse-dot" /></span>{lang === "es" ? i.label_es : i.label_en}</li>)}</ul>;
  return (
    <aside className="ft-marquee" data-testid="founding-trust-marquee" aria-label={lang === "es" ? "Lo que respalda cada visita" : "What stands behind every visit"}>
      <div className="ft-marquee-track">{row(false)}{row(true)}</div>
    </aside>
  );
}

/** "Try your first visit. Not perfect? It's free." One band, on the Price step, beside a real photo. */
export function FirstVisitBand({ lang }: { lang: Lang }) {
  const { ref, visible } = useReveal(0.2);
  const [a, b] = FIRST_VISIT.lines[lang];
  return (
    <section ref={ref as never} className={`ft-first ${visible ? "is-in" : ""}`} data-testid="founding-first-visit" aria-labelledby="ft-first-title">
      <StepPhoto name="firstVisit" sizes="(min-width: 768px) 300px, 92vw" />
      <div className="ft-first-copy">
        <h3 id="ft-first-title"><span>{a}</span> <span>{b}</span></h3>
        <p>{FIRST_VISIT.sub[lang]}</p>
      </div>
    </section>
  );
}
