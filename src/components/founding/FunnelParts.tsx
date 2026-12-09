import { useState, type ReactNode } from "react";
import { Check, Minus, Plus, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { STORY, savingChip, type Cadence, type Lang } from "@/lib/membershipCard";
import { cadenceSavingPct, frequencyLabel, stepBaths, bathsLabel, BATHS_MIN, BATHS_MAX } from "@/lib/foundingTrust";
import type { SizeSelection } from "@/lib/pricing-canon";
import h1s from "@/assets/founding-scale/home-1-480.webp.asset.json"; import h1l from "@/assets/founding-scale/home-1-960.webp.asset.json";
import h2s from "@/assets/founding-scale/home-2-480.webp.asset.json"; import h2l from "@/assets/founding-scale/home-2-960.webp.asset.json";
import h3s from "@/assets/founding-scale/home-3-480.webp.asset.json"; import h3l from "@/assets/founding-scale/home-3-960.webp.asset.json";
import h4s from "@/assets/founding-scale/home-4-480.webp.asset.json"; import h4l from "@/assets/founding-scale/home-4-960.webp.asset.json";
import h5s from "@/assets/founding-scale/home-5-480.webp.asset.json"; import h5l from "@/assets/founding-scale/home-5-960.webp.asset.json";
import las from "@/assets/founding-scale/lawn-aerial-480.webp.asset.json"; import lal from "@/assets/founding-scale/lawn-aerial-960.webp.asset.json";

// Real licensed photos only (sources in src/assets/PHOTO-CREDITS.md), smallest home to largest.
const HOMES = [[h1s, h1l], [h2s, h2l], [h3s, h3l], [h4s, h4l], [h5s, h5l]].map(([s, l]) => ({ src: s.url, srcSet: `${s.url} 480w, ${l.url} 960w` }));
const SIZES = "(min-width: 1024px) 560px, (min-width: 768px) 700px, 100vw";

/** Step title: small step line, then the title with the yellow swash under its key word. */
export function StepTitle({ index, total = 5, label, parts, sub, lang, children, level = 2 }: { index: number; total?: number; label: string; parts: [string, string, string]; sub?: ReactNode; lang: Lang; children?: ReactNode; level?: 2 | 3 }) {
  const H = level === 2 ? "h2" : "h3";
  return <div className="st" data-testid="founding-step-title">
    <p className="st-eyebrow">{STORY.step[lang]} {index} {STORY.of[lang]} {total} · {label}</p>
    <H className="st-title">{parts[0]}<span className="st-key">{parts[1]}</span>{parts[2]}</H>
    {sub && <p className="st-sub">{sub}</p>}
    {children}
  </div>;
}

export type ScaleOption = { value: SizeSelection; title: string; range: string; hint?: string; typical?: string };

/** Home size as cards: each one carries its square footage and its usual bedrooms and bathrooms, so a tap always means that size. */
export function HomeScale({ options, size, onSize, lang, label }: { options: ScaleOption[]; size: SizeSelection | null; onSize: (size: SizeSelection) => void; lang: Lang; label: string }) {
  const at = options.findIndex(o => o.value === size);
  const shown = Math.min(HOMES.length - 1, Math.max(0, at));
  const [seen, setSeen] = useState<number[]>([shown]);
  if (!seen.includes(shown)) setSeen([...seen, shown]);
  const active = at >= 0 ? options[at] : null;
  return <div className="hs" data-chosen={at >= 0}>
    <div className="hs-stage" style={{ ["--grow" as string]: at < 0 ? 0 : at / (options.length - 1) }}>
      {HOMES.map((h, i) => seen.includes(i) && <img key={i} className={i === shown ? "is-on" : ""} src={h.src} srcSet={h.srcSet} sizes={SIZES} alt="" width={960} height={600} loading="lazy" decoding="async" />)}
      <div className="hs-caption" key={at} aria-live="polite">
        {active ? <><small>{at < STORY.homeKinds.length ? `${active.title} · ${STORY.homeKinds[at][lang]}` : active.range}</small><strong data-testid="founding-size-caption">{at < STORY.homeKinds.length ? active.range : active.title}</strong>{active.typical && <span>{active.typical}</span>}</> : <strong className="hs-prompt">{STORY.tapSize[lang]}</strong>}
      </div>
    </div>
    <div className="hs-grid" role="radiogroup" aria-label={label}>
      {options.map(o => <Button key={String(o.value)} type="button" variant="ghost" role="radio" aria-checked={size === o.value} className="la-option hs-card" data-track={o.title} data-size={o.value} data-testid={`founding-size-${o.value}`} onClick={() => onSize(o.value)}>
        <b>{o.title}</b><small>{o.range}</small>{o.typical && <small className="hs-typical">{o.typical.replace(/· /g, "·\u00A0").replace(/ (?=bath|baños)/g, "\u00A0")}</small>}
      </Button>)}
    </div>
  </div>;
}

/** Bathrooms: one pill, minus and plus in yellow, the count large in the middle. */
export function BathPill({ value, onChange, lang }: { value: string; onChange: (value: string) => void; lang: Lang }) {
  const es = lang === "es";
  return <div className="bp"><span className="bp-label">{STORY.baths[lang]}</span>
    <div className="bp-pill" role="group" aria-label={STORY.baths[lang]}>
      <Button type="button" variant="ghost" aria-label={es ? "Menos baños" : "Fewer bathrooms"} data-track={`Bathrooms ${stepBaths(value, -1)}`} disabled={!value || Number(value) <= BATHS_MIN} onClick={() => onChange(stepBaths(value, -1))}><Minus aria-hidden="true" /></Button>
      <output data-testid="founding-baths" aria-live="polite">{value ? bathsLabel(value) : "–"}</output>
      <Button type="button" variant="ghost" aria-label={es ? "Más baños" : "More bathrooms"} data-track={`Bathrooms ${value ? stepBaths(value, 1) : "1"}`} disabled={Number(value) >= BATHS_MAX} onClick={() => onChange(value ? stepBaths(value, 1) : "1")}><Plus aria-hidden="true" /></Button>
    </div>
  </div>;
}

/** How often: three segmented buttons, labels only (no price before the Price step); the real per-visit saving stays as a chip. */
export function FrequencySegment({ service, size, cadence, onCadence, lang }: { service: "cleaning" | "lawn"; size: number | null; cadence: Cadence | null; onCadence: (cadence: Cadence) => void; lang: Lang }) {
  return <div className="fq" role="radiogroup" aria-label={lang === "es" ? "Frecuencia" : "Frequency"}>
    {(["monthly", "biweekly", "weekly"] as const).map(value => {
      const chip = savingChip(cadenceSavingPct(service, size, value), lang);
      const name = frequencyLabel(service, size, value, lang).split(" · ")[0];
      return <Button key={value} type="button" variant="ghost" role="radio" aria-checked={cadence === value} aria-label={[name, chip].filter(Boolean).join(" · ")} data-track={frequencyLabel(service, null, value, "en").split(" · ")[0]} data-frequency={value} data-testid={`founding-frequency-${service}-${value}`} className="la-option fq-option" onClick={() => onCadence(value)}>
        <b>{name}</b>{chip && <small className="fq-chip">{chip}</small>}
      </Button>;
    })}
  </div>;
}

/** Lawn size over a real from-above photo: the green area grows with the size. */
export function LawnAerial({ options, size, onSize, lang, label, quoteLabel }: { options: ScaleOption[]; size: SizeSelection | null; onSize: (size: SizeSelection) => void; lang: Lang; label: string; quoteLabel: string }) {
  const at = options.findIndex(o => o.value === size);
  return <div className="la" data-chosen={at >= 0}>
    <div className="la-stage" style={{ ["--grow" as string]: at < 0 ? 0 : (at + 1) / options.length }}>
      <img src={las.url} srcSet={`${las.url} 480w, ${lal.url} 960w`} sizes={SIZES} alt="" width={960} height={600} loading="lazy" decoding="async" />
      <span className="la-turf" aria-hidden="true" />
      <div className="la-caption" aria-live="polite">{at >= 0 && <strong key={at}>{[options[at].title, options[at].range].filter(Boolean).join(" · ")}</strong>}<small>{STORY.aerial[lang]}</small></div>
    </div>
    <div className="la-options" role="radiogroup" aria-label={label}>
      {options.map(o => <Button key={String(o.value)} type="button" variant="ghost" role="radio" aria-checked={size === o.value} className="la-option" data-track={o.title} data-size={o.value} onClick={() => onSize(o.value)}><b>{o.title}</b><small>{o.range}</small></Button>)}
    </div>
    <Button type="button" variant="ghost" className="la-quote" data-track="Over 12,000 sq ft" data-size="quote" aria-pressed={size === "quote"} onClick={() => onSize("quote")}><Ruler aria-hidden="true" /><span>{quoteLabel} →</span></Button>
  </div>;
}
