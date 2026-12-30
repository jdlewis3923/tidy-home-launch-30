import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Phone } from "lucide-react";
import TidyLogo from "@/components/TidyLogo";
import Wordmark from "@/components/brand/Wordmark";
import LanguageToggle from "@/components/LanguageToggle";
import { FOUNDING_OFFER_V2_COPY } from "@/lib/foundingOffer";
import { foundingVariant } from "@/lib/foundingVariant";
// Served from /public so index.html can preload and paint the same files before the app loads.
const skyImg = "/founding-sky.webp";
const OBJ = (n: string) => ({ src: `/founding-objects/${n}-400.webp`, srcSet: `/founding-objects/${n}-400.webp 400w, /founding-objects/${n}-760.webp 760w` });
const houseImg = OBJ("house"), lawnImg = OBJ("lawn"), carImg = OBJ("car");
/** Choices made on the instant first screen (index.html) before this component mounted. */
type ShellWindow = { __tidyShellPicks?: string[]; __tidyShellZip?: string; __tidyAdZip?: string };
const shellWin = () => (typeof window === "undefined" ? {} : window) as ShellWindow;
import cloudA from "@/assets/founding-objects/cloud-a.webp";
import cloudB from "@/assets/founding-objects/cloud-b.webp";
import SkyBirds from "@/components/brand/SkyBirds";
import "@/styles/founding-hero-v3.css";
import "@/styles/founding-hero-v4.css";
import "@/styles/founding-flow.css";
import teamHouse from "@/assets/founding-objects/team-house.webp";
import teamLawn from "@/assets/founding-objects/team-lawn.webp";
import teamCar from "@/assets/founding-objects/team-car.webp";

/**
 * Founding first screen, "membership as the product" (owner, Dec 19 2026).
 * The Tidy dictionary entry, then the house, lawn and car as one tappable set:
 * tapping adds or removes a service, the "Your Tidy" bar adds up the owner-set
 * "from" prices, and the ZIP form hands the picked services to the wizard via
 * onZip(..., "builder", picked). No second pricing or reservation path: the exact
 * price still comes from the wizard. Real reviews and real prices only.
 */
type Lang = "en" | "es";
type Props = {
  /** v5 (owner, Dec 23 2026): only the first screen; the sections after it come from the v5 page sections. */
  heroOnly?: boolean;
  lang: Lang;
  prices: { cleaning: number; lawn: number; car: number };
  photos: { cleaning: string; lawn: string; car: string; hero: ReactNode };
  video?: { loop: string; poster: string; full: string };
  phoneDisplay: string;
  phoneTel: string;
  showOffer: boolean;
  cap: number;
  firstVisits: string;
  carVisits?: string;
  reviews: ReactNode;
  ratingLine: ReactNode;
  served: readonly string[];
  onZip: (zip: string, source: "typed" | "chip" | "builder", services?: BuilderSvc[]) => void;
  onOtherZip: (zip: string) => void;
  onFaq: () => void;
  onReviews: () => void;
  onHowItWorks: () => void;
};

export type BuilderSvc = "cleaning" | "lawn" | "detailing";
const AREAS = [["33156", "Pinecrest"], ["33183", "Kendall"], ["33186", "Kendall West"]] as const;
const CLOUDS = [
  { b: true, top: "-12px", w: "min(62vw, 360px)", o: .95, d: 150, delay: -40, x: "45vw" },
  { b: false, top: "70px", w: "min(34vw, 190px)", o: .9, d: 190, delay: -125, x: "2vw" },
  { b: true, top: "150px", w: "min(48vw, 280px)", o: .7, d: 230, delay: -170, flip: true, x: "30vw" },
  { b: false, top: "6px", w: "min(28vw, 160px)", o: .85, d: 210, delay: -20, flip: true, x: "78vw" },
  { b: true, top: "250px", w: "min(40vw, 230px)", o: .55, d: 260, delay: -90, x: "62vw" },
];
const ORDER: BuilderSvc[] = ["cleaning", "lawn", "detailing"];

export default function FoundingHeroV3(p: Props) {
  const es = p.lang === "es";
  const [zip, setZip] = useState(() => shellWin().__tidyShellZip ?? "");
  const [bad, setBad] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusZip = () => { inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); window.setTimeout(() => inputRef.current?.focus(), 350); };

  // nothing preselected (owner, Dec 19): the total only grows as they tap — taps on the instant first screen carry over.
  const [picked, setPicked] = useState<BuilderSvc[]>(() => ORDER.filter((k) => (shellWin().__tidyShellPicks ?? []).includes(k)));
  const toggle = (k: BuilderSvc) => setPicked(list => list.includes(k) ? list.filter(x => x !== k) : ORDER.filter(x => x === k || list.includes(x)));
  const priceOf = (k: BuilderSvc) => k === "cleaning" ? p.prices.cleaning : k === "lawn" ? p.prices.lawn : p.prices.car;
  const shown = useTween(picked.reduce((sum, k) => sum + priceOf(k), 0));
  const names: Record<BuilderSvc, string> = es ? { cleaning: "Casa", lawn: "Grama", detailing: "Carro" } : { cleaning: "House", lawn: "Lawn", detailing: "Car" };

  useEffect(() => {
    const w = shellWin();
    // Take the instant-screen ZIP now (so the page's own hand-over does not also use it), but act on it after the
    // page's tracker has started, so the ZIP pick is recorded exactly once.
    if (w.__tidyAdZip && p.served.includes(w.__tidyAdZip) && picked.length) { const z = w.__tidyAdZip, list = picked; w.__tidyAdZip = undefined; window.setTimeout(() => p.onZip(z, "builder", list), 0); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const send = (z: string, source: "typed" | "chip") => {
    if (picked.length) p.onZip(z, "builder", picked); else p.onZip(z, source);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{5}$/.test(zip)) { setBad(true); inputRef.current?.focus(); return; }
    setBad(false);
    if (p.served.includes(zip)) send(zip, "typed"); else p.onOtherZip(zip);
  };

  const objects = [
    { k: "cleaning" as const, img: houseImg, alt: es ? "Casa: sala limpia" : "House: a clean living room" },
    { k: "lawn" as const, img: lawnImg, alt: es ? "Grama recién cortada" : "Freshly cut lawn" },
    { k: "detailing" as const, img: carImg, alt: es ? "Carro detallado" : "Detailed car" },
  ];
  const rows: { k: BuilderSvc; label: string; line: string }[] = [
    { k: "cleaning", label: es ? "Limpieza de casa" : "House cleaning", line: es ? "Cada cuarto, de arriba abajo." : "Every room, top to bottom." },
    { k: "lawn", label: es ? "Cuidado de grama" : "Lawn care", line: es ? "Corte, bordes, poda y soplado." : "Mow, edge, trim and blow." },
    { k: "detailing", label: es ? "Cuidado del carro" : "Car care", line: es ? "Lavado y detallado en casa." : "Washed and detailed at home." },
  ];

  // Sticky dock once the ZIP form leaves the screen.
  const formRef = useRef<HTMLFormElement>(null);
  const [pastForm, setPastForm] = useState(false);
  useEffect(() => {
    const el = formRef.current; if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setPastForm(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el); return () => io.disconnect();
  }, []);
  // Sections rise in once.
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = rootRef.current; if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (typeof IntersectionObserver === "undefined") { els.forEach(e => e.classList.add("is-in")); return; }
    const io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { threshold: 0.15 });
    els.forEach(e => io.observe(e)); return () => io.disconnect();
  }, []);

  const offer = FOUNDING_OFFER_V2_COPY[p.lang].items;
  // P2 test (Dec 22): arm "b" shows each service's "from" price on the first screen and a shorter Tidy word on phones.
  const priceFirst = foundingVariant() === "b";
  const fromOf = (k: BuilderSvc) => `${es ? "desde" : "from"} $${priceOf(k)}/${es ? "mes" : "mo"}`;

  return (
    <header className={`fh3 fh4${priceFirst ? " fh4--price" : ""}`} data-testid="founding-hero-v3" data-variant={priceFirst ? "b" : "a"} ref={rootRef}>
      <section className="fh4-hero" style={{ ["--fh4-sky" as string]: `url(${skyImg})` }}>
        {/* Clouds cut from the same sky photo, drifting slowly left to right (owner, Dec 19). */}
        <div className="fh4-clouds" aria-hidden="true">
          {CLOUDS.map((c, i) => <img key={i} src={c.b ? cloudB : cloudA} alt="" decoding="async" style={{ ["--x" as string]: c.x, top: c.top, width: c.w, opacity: c.o, animationDuration: `${c.d}s`, animationDelay: `${c.delay}s`, transform: c.flip ? "scaleX(-1)" : undefined }} />)}
        </div>
        <SkyBirds />
        <div className="fh4-col">
          <div className="fh4-top">
            <div className="fh4-brand"><TidyLogo size="sm" priority /><Wordmark tagOnly className="fh4-wordmark" /></div>
            <div className="fh4-actions">
              <div className="fh3-lang founding-language"><LanguageToggle /></div>
              <a className="fh4-call" href={`tel:${p.phoneTel}`} aria-label={es ? `Llamar ${p.phoneDisplay}` : `Call ${p.phoneDisplay}`}><Phone aria-hidden="true" /></a>
            </div>
          </div>

          <h1 className="fh4-word">Tidy<sup>®</sup></h1>
          <div className="fh4-entry">
            <p className="fh4-pron">{es ? "/TÁI-di/ · SUSTANTIVO" : "/TY-dee/ · NOUN"}</p>
            <p className="fh4-tag">{es ? <>El equipo propio{" "}<br />de tu hogar.</> : <>Your home's{" "}<br />own team.</>}</p>
          </div>
          <p className="fh4-def">{es ? "Las personas que cuidan tu casa, tu grama y tu carro, para que tú no tengas que hacerlo." : "The people who take care of your house, your lawn and your car, so you don't have to."}</p>

          <div className="fh4-stage" role="group" aria-label={es ? "Elige lo que Tidy cuida" : "Choose what Tidy takes care of"}>
            {objects.map((o, i) => {
              const on = picked.includes(o.k);
              return <button key={o.k} type="button" className={`fh4-obj is-${o.k}${on ? "" : " is-off"}`} style={{ ["--i" as string]: i }} aria-pressed={on} onClick={() => toggle(o.k)}>
                <img src={o.img.src} srcSet={o.img.srcSet} sizes="(max-width: 1023px) 34vw, 240px" alt={o.alt} width={400} height={[301, 176, 211][i]} decoding="async" fetchPriority="high" />
                <span className="fh4-check" aria-hidden="true"><Check /></span>
                <span className="fh4-obj-label">{names[o.k]}</span>
                {priceFirst && <span className="fh4-obj-price">{fromOf(o.k)}</span>}
              </button>;
            })}
          </div>
          <p className="fh4-hint">{es ? "Toca lo que quieres que Tidy cuide" : "Tap what you want Tidy to take care of"}</p>

          <div className="fh4-bar" aria-live="polite">
            <span className="fh4-bar-k">{es ? "TU TIDY" : "YOUR TIDY"}</span>
            <span className="fh4-bar-row">
              <b className="fh4-bar-items">{picked.length ? picked.map(k => names[k]).join(" · ") : (es ? "Elige uno, dos o los tres" : "Pick one, two or all three")}</b>
              {picked.length > 0 && <span className="fh4-bar-from">{es ? "desde" : "from"} <b>${shown}</b>/{es ? "mes" : "mo"}</span>}
            </span>
          </div>

          {picked.includes("detailing") && p.carVisits && <p className="fh4-fine" data-testid="founding-builder-car-start">{p.carVisits}</p>}
          <form className="fh4-form" ref={formRef} onSubmit={submit}>
            <p className="fh4-ask">{es ? `¿Ya tienes Tidy? Solo ${p.cap} Founding Homes por ZIP.` : `Do you have Tidy? Only ${p.cap} Founding Homes per ZIP.`}</p>
            {priceFirst && <p className="fh4-fine fh4-fine--top">{es ? "$0 hoy. Sin tarjeta. Si no te encanta tu primera visita, es gratis." : "$0 today. No card. Love your first visit or it's free."}</p>}
            <div className={`fh4-zip${bad ? " is-bad" : ""}`}>
              <input ref={inputRef} id="fh3-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder={es ? "Tu código postal" : "Enter your ZIP"} aria-label={es ? "Tu código postal" : "Your ZIP code"} value={zip} onChange={e => { setZip(e.target.value.replace(/\D/g, "")); setBad(false); }} data-testid="fh3-zip-input" />
              <button type="submit" data-testid="fh3-continue">{es ? "Ver mi precio" : "See my price"}</button>
            </div>
            <div className="fh4-areas" role="group" aria-label={es ? "O toca tu zona" : "Or tap your area"}>
              {AREAS.map(([z, area]) => <button key={z} type="button" onClick={() => send(z, "chip")} aria-label={`${z} ${area}`}>{area} {z}</button>)}
            </div>
            {!priceFirst && <p className="fh4-fine">{es ? "$0 hoy. Sin tarjeta. Si no te encanta tu primera visita, es gratis." : "$0 today. No card. Love your first visit or it's free."}</p>}
          </form>
        </div>
      </section>

      {!p.heroOnly && <>
      {/* The Tidy team in uniform, the same three panels as the "Three services" ad (owner, Dec 21). */}
      <section className="ff-team" data-reveal aria-labelledby="ff-team-title">
        <div className="ff-team-head">
          <p className="fh4-kick">{es ? "EL EQUIPO PROPIO DE TU HOGAR" : "YOUR HOME'S OWN TEAM"}</p>
          <h2 id="ff-team-title" className="fh4-h">{es ? <>Tu Pro habitual.<br /><span>Visita tras visita.</span></> : <>Your regular Pro.<br /><span>Visit after visit.</span></>}</h2>
        </div>
        <div className="ff-team-strip">
          {([[teamHouse, es ? "CASA" : "HOUSE", es ? "Pro de Tidy limpiando una casa" : "Tidy Pro cleaning a home"], [teamLawn, es ? "GRAMA" : "LAWN", es ? "Pro de Tidy cuidando la grama" : "Tidy Pro caring for a lawn"], [teamCar, es ? "CARRO" : "CAR", es ? "Pro de Tidy lavando un carro" : "Tidy Pro washing a car"]] as const).map(([src, label, alt], i) => (
            <figure key={label} style={{ ["--i" as string]: i }}>
              <img src={src} alt={alt} width={720} height={900} loading="lazy" decoding="async" />
              <figcaption>{label}</figcaption>
            </figure>
          ))}
        </div>
        <p className="ff-team-note">{es ? "Uniformados, asegurados y con verificación de antecedentes. Un reporte con fotos después de cada visita." : "Uniformed, insured and background-checked. A photo report after every visit."}</p>
      </section>

      <div className="fh4-band"><section id="fh3-services" className="fh4-sec fh4-col" data-reveal>
        <p className="fh4-kick">{es ? "UNA MEMBRESÍA" : "ONE MEMBERSHIP"}</p>
        <h2 className="fh4-h">{es ? "Casa. Grama. Carro." : "House. Lawn. Car."}</h2>
        <div className={`fh4-rows${picked.length ? " has-pick" : ""}`}>
          {rows.map(r => {
            const on = picked.includes(r.k);
            return <button key={r.k} type="button" className={`fh4-row${on ? "" : " is-off"}`} aria-pressed={on} onClick={() => toggle(r.k)}>
              <span><b>{r.label}</b><small>{r.line}</small>{r.k === "detailing" && p.carVisits && <small>{p.carVisits}</small>}</span>
              <span className="fh4-price"><small>{es ? "desde" : "from"}</small> ${priceOf(r.k)}<i>/{es ? "mes" : "mo"}</i></span>
            </button>;
          })}
        </div>
      </section></div>

      <section id="fh3-reviews" className="fh3-reviews fh4-col" data-reveal aria-label={es ? "Reseñas" : "Reviews"}>
        {p.ratingLine}
        {p.reviews}
      </section>

      <div className="ff-night">
        <div className="ff-stars" aria-hidden="true" />
      <section className="fh4-card" data-reveal aria-labelledby="fh3-why-title">
        <p className="fh4-kick">{es ? "SOLO MIEMBROS" : "MEMBERS ONLY"}</p>
        <h2 id="fh3-why-title" className="fh4-h">{es ? "Algunas casas en tu calle tendrán Tidy. La mayoría no." : "Some homes on your street will have Tidy. Most won't."}</h2>
        <p className="fh4-card-p">{es ? `Solo ${p.cap} Founding Homes por ZIP. Ya estamos reservando: $0 hoy, sin tarjeta. Si no te encanta tu primera visita, es gratis.` : `Only ${p.cap} Founding Homes per ZIP. Now booking: $0 today, no card. Love your first visit or it's free.`}</p>
        {p.showOffer && <ul className="fh4-offer">{offer.map((item, i) => <li key={i}><Check aria-hidden="true" />{item}</li>)}</ul>}
        <button type="button" className="fh4-cta" onClick={focusZip}>{es ? "Contratar mi plan" : "Book my Tidy"}<ArrowRight aria-hidden="true" /></button>
        <p className="fh4-card-fine">{p.firstVisits}</p>
      </section>
      </div>

      <div className="ff-end">
        <div className="ff-end-clouds" aria-hidden="true"><img src={cloudA} alt="" /><img src={cloudB} alt="" /></div>
      <p className="fh4-end">{es ? <>Más vida. <span>Menos tareas.</span></> : <>More life. <span>Less chores.</span></>}</p>
      </div>

      </>}

      <div className={`fh3-dock${pastForm ? " is-on" : ""}`} aria-hidden={!pastForm}>
        <span><b>{es ? "Tu primera visita" : "Your first visit"}</b>{es ? "Si no te encanta, es gratis" : "Love it or it's free"}</span>
        <button type="button" tabIndex={pastForm ? 0 : -1} onClick={focusZip}>{es ? "Ver mi precio" : "See my price"}<ArrowRight aria-hidden="true" /></button>
      </div>
    </header>
  );
}

/** Eases a number to its new value (plan total), ~450 ms. */
function useTween(target: number) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now(), a = from.current, d = 450;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setV(target); from.current = target; return; }
    let raf = 0;
    const step = (t: number) => { const k = Math.min(1, (t - start) / d); const e = 1 - Math.pow(1 - k, 3); const n = Math.round(a + (target - a) * e); setV(n); if (k < 1) raf = requestAnimationFrame(step); else from.current = target; };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target]);
  return v;
}
