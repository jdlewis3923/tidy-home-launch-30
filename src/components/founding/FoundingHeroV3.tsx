import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, CalendarX2, CarFront, Check, Gift, Home, Leaf, LockKeyhole, MapPin, Phone, Play, Plus, ShieldCheck, Camera, Sparkles, Tag, Users, Volume2, X, Zap } from "lucide-react";
import TidyLogo from "@/components/TidyLogo";
import Wordmark from "@/components/brand/Wordmark";
import LanguageToggle from "@/components/LanguageToggle";
import { FOUNDING_OFFER_V2_COPY } from "@/lib/foundingOffer";
import "@/styles/founding-hero-v3.css";

/**
 * Founding first screen, v3 layout (owner, Dec 18 2026): headline, one-line
 * positioning, a "Step 1" ZIP box, the founding offer box, three service cards
 * with real photos and prices, a trust row, the real Google reviews, "why act
 * today" and a closing reserve line. Real data only: prices, phone and reviews
 * come from the page; nothing here is invented.
 */
type Lang = "en" | "es";
type Props = {
  lang: Lang;
  prices: { cleaning: number; lawn: number; car: number };
  photos: { cleaning: string; lawn: string; car: string; hero: ReactNode };
  video?: { loop: string; poster: string; full: string };
  phoneDisplay: string;
  phoneTel: string;
  showOffer: boolean;
  cap: number;
  firstVisits: string;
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

export default function FoundingHeroV3(p: Props) {
  const es = p.lang === "es";
  const [zip, setZip] = useState("");
  const [bad, setBad] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const offer = FOUNDING_OFFER_V2_COPY[p.lang].items;
  const focusZip = () => { inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); window.setTimeout(() => inputRef.current?.focus(), 350); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{5}$/.test(zip)) { setBad(true); inputRef.current?.focus(); return; }
    setBad(false);
    if (p.served.includes(zip)) p.onZip(zip, "typed"); else p.onOtherZip(zip);
  };
  const services = [
    { key: "cleaning", icon: Home, label: es ? "Limpieza" : "House Cleaning", line: es ? "Cada cuarto, de arriba abajo." : "Every room, top to bottom.", price: p.prices.cleaning, photo: p.photos.cleaning, alt: es ? "Sala luminosa y ordenada" : "Bright, spotless living room" },
    { key: "lawn", icon: Leaf, label: es ? "Grama" : "Lawn Care", line: es ? "Corte, bordes, poda y soplado." : "Mow, edge, trim and blow.", price: p.prices.lawn, photo: p.photos.lawn, alt: es ? "Casa blanca con grama recién cortada" : "White home with a freshly cut lawn" },
    { key: "car", icon: CarFront, label: es ? "Cuidado del Auto" : "Car Care", line: es ? "Lavado y detallado en casa." : "Washed and detailed at home.", price: p.prices.car, photo: p.photos.car, alt: es ? "Auto blanco en una entrada con palmas" : "White car in a palm-lined driveway" },
  ];
  const trust = [
    { icon: ShieldCheck, text: es ? "Pros Tidy con verificación de antecedentes" : "Background-checked Tidy Pros" },
    { icon: Camera, text: es ? "Reporte con fotos después de cada visita" : "Photo report after every visit" },
    { icon: Check, text: es ? "Garantía de servicio de 48 horas" : "48-hour service guarantee", badge: "48" },
  ];
  const why = [
    { icon: Users, title: es ? "Cupo limitado" : "Limited availability", body: es ? `Solo ${p.cap} Hogares Fundadores por código postal. Algunas casas de tu cuadra tendrán Tidy. La mayoría no.` : `Only ${p.cap} Founding Homes per ZIP. Some homes on your street will have Tidy. Most won't.` },
    p.showOffer
      ? { icon: CalendarX2, title: es ? "Los precios de fundador terminan el 10 de enero" : "Founding rates end January 10", body: es ? "Reserva ahora y tu precio nunca sube." : "Reserve now and your rate never goes up." }
      : { icon: LockKeyhole, title: es ? "Tu precio fundador, para siempre" : "Your founding rate, for life", body: es ? "Reserva ahora y tu precio nunca sube." : "Reserve now and your rate never goes up." },
    p.showOffer
      ? { icon: Zap, title: es ? "Cero riesgo" : "Zero risk", body: es ? "Aparta tu primera visita sin tarjeta. Si no te encanta, es gratis, y cancelas cuando quieras." : "Claim your first visit with no card. Love it or it's free, and cancel anytime." }
      : { icon: Zap, title: es ? "Cero riesgo" : "Zero risk", body: es ? "Reserva gratis, sin tarjeta. Nada se cobra hasta que confirmes." : "Reserve free, no card. Nothing is charged until you confirm." },
  ];
  const offerIcons = [Tag, Gift, LockKeyhole, CalendarX2];
  const tilesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = tilesRef.current;
    if (!el || typeof IntersectionObserver === "undefined") { el?.classList.add("is-in"); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("is-in"); io.disconnect(); } }, { threshold: 0.18 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Live plan builder: "from" prices add up as services are toggled (exact price comes after ZIP and size).
  const [picked, setPicked] = useState<BuilderSvc[]>(["cleaning", "lawn"]);
  const toggle = (k: BuilderSvc) => setPicked(list => list.includes(k) ? list.filter(x => x !== k) : [...list, k]);
  const fromTotal = (picked.includes("cleaning") ? p.prices.cleaning : 0) + (picked.includes("lawn") ? p.prices.lawn : 0) + (picked.includes("detailing") ? p.prices.car : 0);
  const shown = useTween(fromTotal);
  // Sticky frosted bar + phone CTA once the Step 1 box leaves the screen.
  const stepRef = useRef<HTMLFormElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [pastStep, setPastStep] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });
    const el = stepRef.current; let io: IntersectionObserver | undefined;
    if (el && typeof IntersectionObserver !== "undefined") { io = new IntersectionObserver(([e]) => setPastStep(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 }); io.observe(el); }
    return () => { window.removeEventListener("scroll", onScroll); io?.disconnect(); };
  }, []);
  // Scroll storytelling: each [data-reveal] block rises in once.
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = rootRef.current; if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (typeof IntersectionObserver === "undefined") { els.forEach(e => e.classList.add("is-in")); return; }
    const io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { threshold: 0.15 });
    els.forEach(e => io.observe(e)); return () => io.disconnect();
  }, []);
  const [watch, setWatch] = useState(false);
  const goBuilder = () => { if (/^\d{5}$/.test(zip) && p.served.includes(zip)) p.onZip(zip, "builder", picked); else focusZip(); };

  return (
    <header className="fh3" data-testid="founding-hero-v3" ref={rootRef}>
      <div className="fh3-inner">
        <div className={`fh3-top${scrolled ? " is-scrolled" : ""}`}>
          <div className="fh3-brand"><TidyLogo size="md" priority /><Wordmark tagOnly className="fh3-wordmark" /></div>
          <nav className="fh3-nav" aria-label={es ? "Secciones" : "Sections"}>
            <button type="button" onClick={() => document.getElementById("fh3-services")?.scrollIntoView({ behavior: "smooth" })}>{es ? "Servicios" : "Services"}</button>
            <button type="button" onClick={p.onHowItWorks}>{es ? "Cómo funciona" : "How it works"}</button>
            <button type="button" onClick={p.onReviews}>{es ? "Reseñas" : "Reviews"}</button>
            <button type="button" onClick={p.onFaq}>FAQ</button>
          </nav>
          <div className="fh3-top-actions">
            <button type="button" className="fh3-top-cta" onClick={focusZip}>{es ? "Ver mi precio" : "See my price"}</button>
            <a className="fh3-phone" href={p.phoneTel}><Phone aria-hidden="true" /><span>{p.phoneDisplay}</span></a>
            <div className="fh3-lang founding-language"><LanguageToggle /></div>
          </div>
        </div>

        <div className="fh3-hero">
          <div className="fh3-head">
            <h1 className="fh3-title"><span>{es ? "Más vida." : "More life."}</span><span className="fh3-accent">{es ? "Menos tareas." : "Less chores."}</span></h1>
            <p className="fh3-eyebrow">{es ? "CASA. GRAMA. AUTO. UNA MEMBRESÍA." : "HOME. LAWN. CAR. ONE MEMBERSHIP."}</p>
            <p className="fh3-sub">{es ? "Tidy cuida tu casa, para que tú no tengas que hacerlo. Tu casa es un segundo trabajo que nunca pediste: Tidy se encarga de la limpieza, la grama y el carro." : "Tidy takes care of your home, so you don't have to. Your home is a second job you never applied for: Tidy takes over the cleaning, the lawn and the car."}</p>
            <form className="fh3-step" ref={stepRef} onSubmit={submit} aria-labelledby="fh3-step-title">
              <div className="fh3-step-head"><span className="fh3-step-badge">{es ? "PASO 1" : "STEP 1"}</span><h2 id="fh3-step-title">{es ? "EMPIEZA AQUÍ" : "GET STARTED"}</h2></div>
              <p className="fh3-step-copy">{es ? "Escribe tu código postal para ver si quedan lugares de Hogar Fundador en tu zona. Solo 25 por ZIP." : "Enter your ZIP to see if Founding Home spots are still open in your area. Only 25 per ZIP."}</p>
              <div className={`fh3-zip${bad ? " is-bad" : ""}`}>
                <MapPin aria-hidden="true" />
                <input ref={inputRef} id="fh3-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder={es ? "Tu código postal" : "Enter your ZIP code"} aria-label={es ? "Tu código postal" : "Your ZIP code"} value={zip} onChange={e => { setZip(e.target.value.replace(/\D/g, "")); setBad(false); }} data-testid="fh3-zip-input" />
                <button type="submit" data-testid="fh3-continue">{es ? "Continuar" : "Continue"}<ArrowRight aria-hidden="true" /></button>
              </div>
              <div className="fh3-chips" role="group" aria-label={es ? "O toca tu zona" : "Or tap your area"}>
                <span>{es ? "O toca tu zona:" : "Or tap your area:"}</span>
                {AREAS.map(([z, area]) => <button key={z} type="button" onClick={() => p.onZip(z, "chip")} aria-label={`${z} ${area}`}><b>{area}</b> {z}</button>)}
              </div>
              <p className="fh3-step-fine">{es ? "Aparta tu primera visita gratis, sin tarjeta." : "Claim your first visit free, no card."} · {p.firstVisits}</p>
            </form>
          </div>
          <div className="fh3-photo">
            {p.video ? <video className="fh3-video" src={p.video.loop} poster={p.video.poster} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" /> : p.photos.hero}
            <span className="fh3-photo-chip"><Check aria-hidden="true" />{es ? "Ya tienes quién se encargue." : "You have people for that now."}</span>
            {p.video && <button type="button" className="fh3-watch" onClick={() => setWatch(true)}><span><Play aria-hidden="true" /></span>{es ? "Ver el comercial" : "Watch the film"}<Volume2 aria-hidden="true" /></button>}
          </div>
        </div>

        <div className="fh3-action">

          {p.showOffer && <aside className="fh3-offer is-band" data-reveal aria-labelledby="fh3-offer-title" data-testid="fh3-offer">
            <h2 id="fh3-offer-title" className="fh3-offer-tab">{es ? "OFERTA DE FUNDADOR" : "FOUNDING OFFER"}</h2>
            <ul>
              {offer.map((item, i) => { const Icon = offerIcons[i] ?? Check; return <li key={i} className={i === offer.length - 1 ? "is-deadline" : ""}><Icon aria-hidden="true" /><span>{item}</span></li>; })}
            </ul>
          </aside>}
        </div>

        <div id="fh3-services" className="fh3-services" ref={tilesRef}>
          {services.map((s, i) => <button key={s.key} type="button" className={`fh3-tile is-${s.key}`} style={{ ["--i" as string]: i }} onClick={focusZip} aria-label={`${s.label}, ${es ? "desde" : "from"} $${s.price} ${es ? "al mes" : "a month"}`}>
            <span className="fh3-tile-media"><img src={s.photo} alt={s.alt} loading="lazy" decoding="async" /></span>
            <span className="fh3-tile-glass">
              <span className="fh3-tile-kicker"><s.icon aria-hidden="true" />{es ? "Membresía Tidy" : "Tidy membership"}</span>
              <strong>{s.label}</strong>
              <span className="fh3-tile-line">{s.line}</span>
              <span className="fh3-tile-foot"><span className="fh3-tile-price">{es ? "Desde" : "From"} <b>${s.price}</b><small>/{es ? "mes" : "mo"}</small></span><span className="fh3-tile-plus" aria-hidden="true"><Plus /></span></span>
            </span>
          </button>)}
        </div>

        <section className="fh3-builder" data-reveal aria-labelledby="fh3-builder-title">
          <div className="fh3-builder-copy">
            <p className="fh3-kicker"><Sparkles aria-hidden="true" />{es ? "Arma tu membresía" : "Build your membership"}</p>
            <h2 id="fh3-builder-title">{es ? "Elige uno. O los tres." : "Pick one. Or all three."}</h2>
            <p>{es ? "Toca para agregar o quitar. Tu precio exacto aparece en 60 segundos." : "Tap to add or remove. Your exact price takes 60 seconds."}</p>
            <div className="fh3-toggles" role="group" aria-label={es ? "Servicios" : "Services"}>
              {([["cleaning", Home, es ? "Limpieza" : "Cleaning", p.prices.cleaning], ["lawn", Leaf, es ? "Grama" : "Lawn", p.prices.lawn], ["detailing", CarFront, es ? "Auto" : "Car", p.prices.car]] as const).map(([k, Icon, label, price]) => {
                const on = picked.includes(k);
                return <button key={k} type="button" className={`fh3-toggle${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => toggle(k)}><Icon aria-hidden="true" /><span>{label}<small>{es ? "desde" : "from"} ${price}</small></span><i aria-hidden="true">{on ? <Check /> : <Plus />}</i></button>;
              })}
            </div>
          </div>
          <div className="fh3-receipt" aria-live="polite">
            <p className="fh3-receipt-label">{es ? "Tu membresía Tidy" : "Your Tidy membership"}</p>
            <p className="fh3-receipt-total"><small>{es ? "desde" : "from"}</small> ${shown}<small>/{es ? "mes" : "mo"}</small></p>
            <ul>
              <li className={picked.length >= 2 ? "is-on" : ""}><Gift aria-hidden="true" />{es ? "2+ servicios: un extra premium gratis cada mes" : "2+ services: a free premium add-on every month"}</li>
              {p.showOffer && <li className="is-on"><Tag aria-hidden="true" />{es ? "$50 de descuento en tu primer mes" : "$50 off your first month"}</li>}
              <li className="is-on"><LockKeyhole aria-hidden="true" />{es ? "Precio de fundador fijo de por vida" : "Founding rate locked for life"}</li>
              <li className="is-on"><Check aria-hidden="true" />{es ? "Una sola factura. Cancela cuando quieras." : "One bill. Cancel anytime."}</li>
            </ul>
            <button type="button" className="fh3-receipt-cta" disabled={picked.length === 0} onClick={goBuilder}>{es ? "Ver mi precio exacto" : "See my exact price"}<ArrowRight aria-hidden="true" /></button>
          </div>
        </section>

        <ul className="fh3-trust">
          {trust.map((t, i) => <li key={i}>{t.badge ? <span className="fh3-trust-badge" aria-hidden="true">{t.badge}</span> : <t.icon aria-hidden="true" />}<span>{t.text}</span></li>)}
        </ul>

        <section id="fh3-reviews" className="fh3-reviews" data-reveal aria-label={es ? "Reseñas" : "Reviews"}>
          {p.ratingLine}
          {p.reviews}
        </section>
      </div>

      <section className="fh3-why" data-reveal aria-labelledby="fh3-why-title">
        <h2 id="fh3-why-title">{es ? "¿Por qué reservar hoy?" : "Why act today?"}</h2>
        <ul>
          {why.map((w, i) => <li key={i}><w.icon aria-hidden="true" /><strong>{w.title}</strong><span>{w.body}</span></li>)}
        </ul>
      </section>

      <div className="fh3-close">
        <button type="button" onClick={focusZip}><Check aria-hidden="true" /><span><b>{es ? "Aparta tu primera visita," : "Claim your first visit,"}</b> {es ? "gratis, sin tarjeta." : "free, no card required."}</span></button>
      </div>

      <div className={`fh3-dock${pastStep ? " is-on" : ""}`} aria-hidden={!pastStep}>
        <span><b>{es ? "Tu primera visita" : "Your first visit"}</b>{es ? "Gratis si no te encanta" : "Love it or it's free"}</span>
        <button type="button" tabIndex={pastStep ? 0 : -1} onClick={focusZip}>{es ? "Ver mi precio" : "See my price"}<ArrowRight aria-hidden="true" /></button>
      </div>

      {watch && p.video && <div className="fh3-film" role="dialog" aria-modal="true" aria-label={es ? "Comercial de Tidy" : "Tidy film"} onClick={() => setWatch(false)}>
        <div className="fh3-film-frame" onClick={e => e.stopPropagation()}>
          <video src={p.video.full} poster={p.video.poster} controls autoPlay playsInline />
          <button type="button" className="fh3-film-close" aria-label={es ? "Cerrar" : "Close"} onClick={() => setWatch(false)}><X /></button>
        </div>
      </div>}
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
