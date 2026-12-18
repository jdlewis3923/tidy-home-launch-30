import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, CalendarX2, CarFront, Check, Gift, Home, Leaf, LockKeyhole, MapPin, Phone, Plus, ShieldCheck, Camera, Tag, Users, Zap } from "lucide-react";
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
  phoneDisplay: string;
  phoneTel: string;
  showOffer: boolean;
  cap: number;
  firstVisits: string;
  reviews: ReactNode;
  ratingLine: ReactNode;
  served: readonly string[];
  onZip: (zip: string, source: "typed" | "chip") => void;
  onOtherZip: (zip: string) => void;
  onFaq: () => void;
  onReviews: () => void;
  onHowItWorks: () => void;
};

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
    { icon: Users, title: es ? "Cupo limitado" : "Limited availability", body: es ? `Solo ${p.cap} hogares por código postal, para que el servicio sea personal y constante.` : `Only ${p.cap} homes per ZIP keeps service personal and consistent.` },
    p.showOffer
      ? { icon: CalendarX2, title: es ? "Los precios de fundador terminan el 10 de enero" : "Founding rates end January 10", body: es ? "Reserva ahora y tu precio nunca sube." : "Reserve now and your rate never goes up." }
      : { icon: LockKeyhole, title: es ? "Tu precio fundador, para siempre" : "Your founding rate, for life", body: es ? "Reserva ahora y tu precio nunca sube." : "Reserve now and your rate never goes up." },
    p.showOffer
      ? { icon: Zap, title: es ? "Cero riesgo" : "Zero risk", body: es ? "Reserva gratis, sin tarjeta. Si tu primera visita no es perfecta, es gratis." : "Reserve free, no card. If your first visit isn't right, it's free." }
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

  return (
    <header className="fh3" data-testid="founding-hero-v3">
      <div className="fh3-inner">
        <div className="fh3-top">
          <div className="fh3-brand"><TidyLogo size="md" priority /><Wordmark tagOnly className="fh3-wordmark" /></div>
          <nav className="fh3-nav" aria-label={es ? "Secciones" : "Sections"}>
            <button type="button" onClick={() => document.getElementById("fh3-services")?.scrollIntoView({ behavior: "smooth" })}>{es ? "Servicios" : "Services"}</button>
            <button type="button" onClick={p.onHowItWorks}>{es ? "Cómo funciona" : "How it works"}</button>
            <button type="button" onClick={p.onReviews}>{es ? "Reseñas" : "Reviews"}</button>
            <button type="button" onClick={p.onFaq}>FAQ</button>
          </nav>
          <div className="fh3-top-actions">
            <a className="fh3-phone" href={p.phoneTel}><Phone aria-hidden="true" /><span>{p.phoneDisplay}</span></a>
            <div className="fh3-lang founding-language"><LanguageToggle /></div>
          </div>
        </div>

        <div className="fh3-hero">
          <div className="fh3-head">
            <h1 className="fh3-title"><span>{es ? "Más vida." : "More life."}</span><span className="fh3-accent">{es ? "Menos tareas." : "Less chores."}</span></h1>
            <p className="fh3-eyebrow">{es ? "CASA. GRAMA. AUTO. UNA MEMBRESÍA." : "HOME. LAWN. CAR. ONE MEMBERSHIP."}</p>
            <p className="fh3-sub">{es ? "Limpieza del hogar, cuidado de la grama y del auto profesionales en un solo plan sencillo." : "Professional home cleaning, lawn care and car care on one simple plan."}</p>
          </div>
          <div className="fh3-photo" aria-hidden="true">{p.photos.hero}<span className="fh3-photo-chip"><Check aria-hidden="true" />{es ? "Casa, grama y auto: listos." : "Home, lawn and car: handled."}</span></div>
        </div>

        <div className={`fh3-action${p.showOffer ? "" : " no-offer"}`}>
          <form className="fh3-step" onSubmit={submit} aria-labelledby="fh3-step-title">
            <div className="fh3-step-head"><span className="fh3-step-badge">{es ? "PASO 1" : "STEP 1"}</span><h2 id="fh3-step-title">{es ? "EMPIEZA AQUÍ" : "GET STARTED"}</h2></div>
            <p className="fh3-step-copy">{es ? "Escribe tu código postal para ver tu oferta de fundador y disponibilidad." : "Enter your ZIP code to see your founding offer and availability."}</p>
            <div className={`fh3-zip${bad ? " is-bad" : ""}`}>
              <MapPin aria-hidden="true" />
              <input ref={inputRef} id="fh3-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder={es ? "Tu código postal" : "Enter your ZIP code"} aria-label={es ? "Tu código postal" : "Your ZIP code"} value={zip} onChange={e => { setZip(e.target.value.replace(/\D/g, "")); setBad(false); }} data-testid="fh3-zip-input" />
              <button type="submit" data-testid="fh3-continue">{es ? "Continuar" : "Continue"}<ArrowRight aria-hidden="true" /></button>
            </div>
            <div className="fh3-chips" role="group" aria-label={es ? "O toca tu zona" : "Or tap your area"}>
              <span>{es ? "O toca tu zona:" : "Or tap your area:"}</span>
              {AREAS.map(([z, area]) => <button key={z} type="button" onClick={() => p.onZip(z, "chip")} aria-label={`${z} ${area}`}><b>{area}</b> {z}</button>)}
            </div>
            <p className="fh3-step-fine">{es ? "Reserva gratis, sin tarjeta." : "Reserve free, no card."} · {p.firstVisits}</p>
          </form>

          {p.showOffer && <aside className="fh3-offer" aria-labelledby="fh3-offer-title" data-testid="fh3-offer">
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

        <ul className="fh3-trust">
          {trust.map((t, i) => <li key={i}>{t.badge ? <span className="fh3-trust-badge" aria-hidden="true">{t.badge}</span> : <t.icon aria-hidden="true" />}<span>{t.text}</span></li>)}
        </ul>

        <section id="fh3-reviews" className="fh3-reviews" aria-label={es ? "Reseñas" : "Reviews"}>
          {p.ratingLine}
          {p.reviews}
        </section>
      </div>

      <section className="fh3-why" aria-labelledby="fh3-why-title">
        <h2 id="fh3-why-title">{es ? "¿Por qué reservar hoy?" : "Why act today?"}</h2>
        <ul>
          {why.map((w, i) => <li key={i}><w.icon aria-hidden="true" /><strong>{w.title}</strong><span>{w.body}</span></li>)}
        </ul>
      </section>

      <div className="fh3-close">
        <button type="button" onClick={focusZip}><Check aria-hidden="true" /><span><b>{es ? "Reserva gratis," : "Reserve free,"}</b> {es ? "sin tarjeta." : "no card required."}</span></button>
      </div>
    </header>
  );
}
