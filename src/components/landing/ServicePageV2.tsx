/**
 * Service pages v2 — owner's design boards (Dec 23 2026: TIDY / HOME, LAWN, CAR) for /house-cleaning,
 * /lawn-care and /car-detailing. Staged behind the motion-v2 gate (lib/motion-gate) until approved.
 *
 * Presentation only: prices come from the pricing canon, inclusions/exclusions/notices from
 * service_scope, extras from the add-on catalog, FAQ from each page's config, CTAs from
 * usePrimaryCta (tracking, popup and car priority-list intercept unchanged). Mobile is one column in
 * the boards' scroll order; desktop pairs sections in a two-column editorial grid.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Calendar, CalendarDays, Camera, Check, CheckSquare, ChevronDown, ChevronRight, Droplets, FileText, Gift, House, Lightbulb, MapPin, Pause, Play, Plus, ShieldCheck, Sparkles, UserRound, Wind, Scissors, Sprout, Leaf, Car, CircleCheck } from "lucide-react";
import Navbar from "@/components/Navbar";
import SeoHead from "@/components/landing/SeoHead";
import StickyBookBar from "@/components/landing/StickyBookBar";
import { usePrimaryCta } from "@/hooks/usePrimaryCta";
import { AppreciationServiceLine, useAppreciationLive } from "@/components/appreciation/Appreciation";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCarBooking } from "@/hooks/useCarBooking";
import { pushEvent, useViewPricingObserver } from "@/lib/tracking";
import { track } from "@/lib/track";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import { useServiceScope, txt, type ScopeRow } from "@/lib/serviceScope";
import { BILLED_MONTHLY, CAR_DETAIL_ONCE_PRICES, CLEANING_BANDS, CLEANING_MONTHLY, LAWN_BANDS, SHINE_MONTHLY, cleaningAnnualCents, type CanonCadence, type CleaningSize } from "@/lib/pricing-canon";
import { extrasFor } from "@/components/member-center/mc-extras";
import { AFTER_RESERVE, UPGRADE } from "@/lib/foundingTrust";
import type { ServiceLandingConfig } from "@/components/landing/ServiceLandingPage";
import logo from "@/assets/tidy-official-logo-132.webp";
import house from "@/assets/founding-v5/house.webp";
import lawnArt from "@/assets/founding-v5/lawn.webp";
import carArt from "@/assets/founding-v5/car.webp";
import carDark from "@/assets/founding-v5/car-dark.webp";
import suvArt from "@/assets/founding-v5/vehicle-suv.webp";
import truckArt from "@/assets/founding-v5/vehicle-truck.webp";
import proClean from "@/assets/founding-below/pro-clean.webp";
import proLawn from "@/assets/founding-below/pro-lawn.webp";
import proCar from "@/assets/founding-below/pro-car.webp";
import kitchen from "@/assets/member-center/mc-kitchen.webp";
import living from "@/assets/home-cards/card-cleaning-living.webp";
import miamiHome from "@/assets/hero-miami-home.jpg";
import carDetail from "@/assets/brand/car-detail-card-800.webp.asset.json";
import weedImg from "@/assets/founding-addons/weed_removal.jpg";
import leafImg from "@/assets/founding-addons/leaf_debris_cleanup.jpg";
import petImg from "@/assets/founding-addons/pet_hair_removal.jpg";
import protectImg from "@/assets/founding-addons/interior_protect_condition.jpg";
import vClean960 from "@/assets/service-heroes/card-cleaning-960.mp4";
import vClean1600 from "@/assets/service-heroes/card-cleaning-1600.mp4";
import pClean960 from "@/assets/service-heroes/card-cleaning-960-poster.webp";
import pClean1600 from "@/assets/service-heroes/card-cleaning-1600-poster.webp";
import vLawn960 from "@/assets/service-heroes/card-lawn-960.mp4";
import vLawn1600 from "@/assets/service-heroes/card-lawn-1600.mp4";
import pLawn960 from "@/assets/service-heroes/card-lawn-960-poster.webp";
import pLawn1600 from "@/assets/service-heroes/card-lawn-1600-poster.webp";
import vCar960 from "@/assets/service-heroes/card-car-960.mp4";
import vCar1600 from "@/assets/service-heroes/card-car-1600.mp4";
import pCar960 from "@/assets/service-heroes/card-car-960-poster.webp";
import pCar1600 from "@/assets/service-heroes/card-car-1600-poster.webp";
import "@/styles/service-v2.css";

type Svc = "cleaning" | "lawn" | "detailing";
type Lang = "en" | "es";
const ZIPS: [string, string][] = [["33156", "Pinecrest"], ["33183", "Kendall"], ["33186", "Kendall West"]];
const CODE: Record<Svc, string> = { cleaning: "c", lawn: "l", detailing: "d" };
const VIDEO = {
  cleaning: { sm: vClean960, lg: vClean1600, psm: pClean960, plg: pClean1600 },
  lawn: { sm: vLawn960, lg: vLawn1600, psm: pLawn960, plg: pLawn1600 },
  detailing: { sm: vCar960, lg: vCar1600, psm: pCar960, plg: pCar1600 },
} as const;
const Star4 = ({ className = "" }: { className?: string }) => <svg className={`sv-star ${className}`} viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 0c.7 6.3 2.4 9 12 12-9.6 3-11.3 5.7-12 12-.7-6.3-2.4-9-12-12 9.6-3 11.3-5.7 12-12z" /></svg>;
const money = (n: number) => `$${n.toLocaleString("en-US")}`;

/** Ambient service clip: no download before it is near the screen; muted, paused off screen, still poster for reduced motion or data saver. */
function VideoCard({ svc, lines, lang }: { svc: Svc; lines: [string, string, string?]; lang: Lang }) {
  const v = VIDEO[svc];
  const ref = useRef<HTMLVideoElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const still = useMemo(() => typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true), []);
  useEffect(() => {
    const el = wrap.current; if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      const video = ref.current;
      if (e.isIntersecting) {
        if (!src && !still) setSrc(window.innerWidth >= 768 ? v.lg : v.sm);
        else if (video && src && !userPaused) void video.play().catch(() => {});
      } else if (video && !video.paused) video.pause();
    }, { rootMargin: "120px 0px", threshold: 0.25 });
    io.observe(el); return () => io.disconnect();
  }, [src, still, userPaused, v]);
  const toggle = () => {
    const video = ref.current; if (!video) { setSrc(window.innerWidth >= 768 ? v.lg : v.sm); setUserPaused(false); return; }
    if (video.paused) { setUserPaused(false); void video.play().catch(() => {}); } else { setUserPaused(true); video.pause(); }
  };
  const L = (en: string, es: string) => lang === "es" ? es : en;
  return <figure className="sv-video" ref={wrap} data-testid="service-video">
    <div className="sv-video-media">
      <picture><source media="(min-width: 768px)" srcSet={v.plg} /><img src={v.psm} alt="" width={960} height={480} loading="lazy" decoding="async" /></picture>
      {src && <video ref={ref} src={src} muted playsInline loop autoPlay={!userPaused} preload="none" poster={window.innerWidth >= 768 ? v.plg : v.psm} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} aria-hidden="true" />}
      <button type="button" className={`sv-play${playing ? " is-playing" : ""}`} onClick={toggle} aria-label={playing ? L("Pause video", "Pausar video") : L("Play video", "Reproducir video")}>{playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
    </div>
    <figcaption data-tm-lines><Star4 /><span className="tm-l" data-tm-line><span className="tm-in">{lines[0]}</span></span>{lines[1] && <><br /><span className="tm-l" data-tm-line><span className="tm-in">{lines[1]}</span></span></>}{lines[2] && <><br /><span className="tm-l" data-tm-line><span className="tm-in sv-sky">{lines[2]}</span></span></>}</figcaption>
  </figure>;
}

function Accordion({ label, children, open: initial = false, chevron = false }: { label: string; children: ReactNode; open?: boolean; chevron?: boolean }) {
  const [open, setOpen] = useState(initial);
  return <div className={`sv-acc${open ? " open" : ""}`}><button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}><span>{label}</span>{chevron ? <ChevronDown aria-hidden="true" /> : <Plus aria-hidden="true" />}</button>{open && <div className="sv-acc-body">{children}</div>}</div>;
}

function ScopeList({ rows, lang, mark }: { rows: ScopeRow[]; lang: Lang; mark: "yes" | "no" | "info" }) {
  // Grouped exactly as service_scope stores them (group headings kept, nothing dropped).
  const groups: { g: string; items: ScopeRow[] }[] = [];
  rows.forEach(r => { const g = (lang === "es" ? r.group_es : r.group_en) || ""; const last = groups[groups.length - 1]; if (last && last.g === g) last.items.push(r); else groups.push({ g, items: [r] }); });
  return <>{groups.map((grp, i) => <div key={i} className="sv-scope-group">{grp.g && <p className="sv-scope-h">{grp.g}</p>}<ul className={`sv-scope ${mark}`}>{grp.items.map(r => <li key={r.id}>{mark === "yes" ? <Check aria-hidden="true" /> : mark === "no" ? <span className="sv-x" aria-hidden="true">–</span> : <span className="sv-dot" aria-hidden="true" />}<span>{txt(r, lang)}</span></li>)}</ul></div>)}</>;
}

export default function ServicePageV2({ config, onPriorityList }: { config: ServiceLandingConfig; onPriorityList?: () => void }) {
  const { getCtaProps, openPopup, popupMode } = usePrimaryCta();
  const apprLive = useAppreciationLive();
  const { t, language } = useLanguage();
  const lang: Lang = language === "es" ? "es" : "en";
  const L = (en: string, es: string) => lang === "es" ? es : en;
  const svc: Svc = config.signupServiceParam;
  const carOn = useCarBooking();
  const carLater = svc === "detailing" && !carOn;
  const scope = useServiceScope();
  const rows = scope.data ?? [];
  const pricingRef = useViewPricingObserver({ service: svc });
  const q = lang === "es" ? "?lang=es" : "";

  // ── CTAs: the existing handler (tracking, popup mode, car priority list) plus the plan the visitor picked ──
  const cta = (where: string, extra: Record<string, string> = {}) => {
    const base = getCtaProps({ trackingId: `lp_${config.serviceSlug}_${where}`, ctaText: config.ctaPrimaryLabel ?? "Book my Tidy", service: svc, trackingMeta: { service: svc, plan: extra.cad ?? "" } });
    const location: "hero" | "plans" | "sticky_bar" | "final_banner" = where.startsWith("plan") ? "plans" : where === "final" ? "final_banner" : "hero";
    let to = base.to;
    if (to !== "#") { const [p, s = ""] = to.split("?"); const sp = new URLSearchParams(s); sp.set("svc", CODE[svc]); for (const [k, val] of Object.entries(extra)) sp.set(k, val); to = `${p}?${sp.toString()}`; }
    return { to, onClick: (e: React.MouseEvent<HTMLAnchorElement>) => { track("book_cta_click", { service: config.serviceSlug, plan: extra.cad, location }); base.onClick(e); } };
  };
  const handleNavCta = () => {
    pushEvent("cta_click", { cta_id: `lp_${config.serviceSlug}_nav`, cta_text: config.ctaPrimaryLabel ?? "Book my Tidy", service: svc });
    track("book_cta_click", { service: config.serviceSlug, location: "hero" });
    if (onPriorityList) onPriorityList(); else if (popupMode) openPopup(); else window.location.href = cta("nav").to;
  };
  const ctaLabel = carLater ? L("Join the priority list", "Únete a la lista prioritaria") : L("See my price", "Ver mi precio");
  const Cta = ({ where, extra, className = "" }: { where: string; extra?: Record<string, string>; className?: string }) => { const c = cta(where, extra); return <Link to={c.to} onClick={c.onClick} className={`sv-btn ${className}`}>{ctaLabel}<ArrowRight aria-hidden="true" /></Link>; };

  // ── Plan state (real canon prices only) ──
  const [cad, setCad] = useState<CanonCadence>("monthly");
  const [yearly, setYearly] = useState(false);
  const [size, setSize] = useState(1);
  const sizes = svc === "cleaning"
    ? CLEANING_BANDS.map(b => ({ v: b.size, name: lang === "es" ? b.name.replace("Size", "Tamaño").replace("Estate Plus", "Residencia Plus").replace("Estate", "Residencia") : b.name, range: lang === "es" ? b.range.replace("Up to", "Hasta").replace("sq ft", "pies²") : b.range }))
    : svc === "lawn" ? LAWN_BANDS.map((b, i) => ({ v: b.size, name: [L("Small", "Pequeña"), L("Standard", "Estándar"), L("Large", "Grande")][i], range: [L("Up to 3,000 sq ft", "Hasta 3,000 pies²"), L("3,000 – 7,000 sq ft", "3,000 – 7,000 pies²"), L("7,000 – 12,000 sq ft", "7,000 – 12,000 pies²")][i] }))
    : [{ v: 1, name: L("Sedan / Coupe", "Sedán / Coupé"), range: "" }, { v: 2, name: L("SUV / Crossover", "SUV / Crossover"), range: "" }, { v: 3, name: L("Truck / 3-Row / Van", "Camioneta / 3 filas / Van"), range: "" }];
  const priceFor = (v: number) => svc === "cleaning" ? (yearly ? Math.round(cleaningAnnualCents(v as CleaningSize, cad) / 100) : CLEANING_MONTHLY[v as CleaningSize][cad]) : svc === "lawn" ? BILLED_MONTHLY.lawn[v as 1 | 2 | 3][cad] : SHINE_MONTHLY[v as 1 | 2 | 3];
  const per = yearly && svc === "cleaning" ? L("/yr", "/año") : L("/mo", "/mes");
  const planExtra: Record<string, string> = svc === "cleaning" ? { cs: String(size), cad: `c:${cad}` } : svc === "lawn" ? { ls: String(size), cad: `l:${cad}` } : { ds: String(size) };
  const cadences: { c: CanonCadence; name: string; sub: string }[] = [
    { c: "monthly", name: L("Monthly", "Mensual"), sub: L("12 visits a year", "12 visitas al año") },
    { c: "biweekly", name: L("Every 2 weeks", "Cada 2 semanas"), sub: L("26 visits a year", "26 visitas al año") },
    { c: "weekly", name: L("Weekly", "Semanal"), sub: L("52 visits a year", "52 visitas al año") },
  ];

  // ── Scope (live) ──
  const scopeKey = svc === "cleaning" ? "cleaning" : svc === "lawn" ? "lawn" : "car_wash";
  const inc = rows.filter(r => r.service === scopeKey && r.section === "included");
  const notInc = rows.filter(r => r.service === scopeKey && r.section === "not_included");
  const must = rows.filter(r => r.service === scopeKey && r.section === "customer_must");
  const notices = rows.filter(r => r.service === scopeKey && r.section === "notice");
  const waterNotice = notices.find(r => r.notice_key === "water");
  const [carTab, setCarTab] = useState<"ext" | "int">("ext");
  const carExt = inc.filter(r => (r.group_en || "").toLowerCase().startsWith("exterior"));
  const carInt = inc.filter(r => !(r.group_en || "").toLowerCase().startsWith("exterior"));
  const detailInc = rows.filter(r => r.service === "car_detail" && r.section === "included");
  const deepInc = rows.filter(r => r.service === "cleaning_deep_clean" && r.section === "included");
  // Cleaning summary rows split the live "Kitchen: …" lines into a title and its detail.
  const summary = svc === "cleaning"
    ? inc.slice(0, 5).map(r => { const s = txt(r, lang); const i = s.indexOf(":"); const d = s.slice(i + 1).trim(); return i > 0 && i < 40 ? { h: s.slice(0, i), d: d.charAt(0).toUpperCase() + d.slice(1), id: r.id } : { h: s, d: "", id: r.id }; })
    : svc === "lawn"
      ? ([["Mow", "Cortar"], ["Edge", "Bordes"], ["Trim", "Recortar"], ["Blow", "Soplar"]] as const).map(([en, es], i) => ({ h: L(en, es), d: inc[i] ? txt(inc[i], lang) : "", id: String(i), Icon: [Sprout, Scissors, Leaf, Wind][i] as typeof Sprout | undefined }))
      : [];

  // ── Extras (live catalog) ──
  const catalog = extrasFor(null);
  const ex = (k: string) => catalog.find(x => x.key === k);
  const faqs = config.faqs.map(f => ({ q: t(f.q), a: t(f.a) }));
  const [faq, setFaq] = useState<number | null>(null);

  const word = { cleaning: L("HOME.", "CASA."), lawn: L("LAWN.", "GRAMA."), detailing: L("CAR.", "CARRO.") }[svc];
  const label = { cleaning: L("Home cleaning", "Limpieza del hogar"), lawn: L("Lawn care", "Cuidado de la grama"), detailing: L("Car care", "Cuidado del carro") }[svc];
  const blurb = { cleaning: L("Professional house cleaning.", "Limpieza profesional del hogar."), lawn: L("Mow, edge, trim and blow.", "Corte, bordes, recorte y soplado."), detailing: L("Shine Wash. 2 maintenance hand washes a month, inside and out.", "Lavado Shine. 2 lavados a mano al mes, por dentro y por fuera.") }[svc];
  const from = svc === "cleaning" ? CLEANING_MONTHLY[1].monthly : svc === "lawn" ? BILLED_MONTHLY.lawn[1].monthly : SHINE_MONTHLY[1];
  const art = { cleaning: house, lawn: lawnArt, detailing: carDark }[svc]; // the car sits on navy: the dark-edge cut avoids a white fringe
  const pro = { cleaning: proClean, lawn: proLawn, detailing: proCar }[svc];
  const videoLines: [string, string, string?] = svc === "cleaning" ? [L("A clean", "Un hogar"), L("home.", "limpio."), L("A clear mind.", "Una mente clara.")] : svc === "lawn" ? [L("It's all in", "Todo está en"), L("the edge.", "los bordes.")] : [L("That new", "Esa sensación"), L("car feel.", "de carro nuevo.")];
  const thing = { cleaning: L("home", "hogar"), lawn: L("lawn", "grama"), detailing: L("car", "carro") }[svc];

  const trust = <section className="sv-card sv-trust" data-tm-icon aria-label={L("Why Tidy", "Por qué Tidy")}>
    <div><ShieldCheck aria-hidden="true" /><b>Tidy Pros</b><small>{L("Trained and insured.", "Entrenados y asegurados.")}</small></div>
    <div><Camera aria-hidden="true" /><b>{L("Photo reports", "Reportes con fotos")}</b><small>{L(`See your ${thing} after each visit.`, `Mira tu ${thing} después de cada visita.`)}</small></div>
    <div><CheckSquare aria-hidden="true" /><b>{L("Background checked", "Antecedentes verificados")}</b><small>{L("Every Pro, always.", "Cada Pro, siempre.")}</small></div>
  </section>;

  const plans = <section className="sv-card sv-plans" ref={pricingRef as never} aria-labelledby="sv-plan-h" data-testid="service-plans">
    <h2 id="sv-plan-h">{L("Pick your plan.", "Elige tu plan.")}</h2>
    <p className="sv-sub">{svc === "detailing" ? L("Shine Wash. 2 maintenance hand washes a month.", "Lavado Shine. 2 lavados a mano al mes.") : svc === "cleaning" ? L("Choose how often we clean your home.", "Elige cada cuánto limpiamos tu hogar.") : L("Choose how often we care for your lawn.", "Elige cada cuánto cuidamos tu grama.")}</p>
    {svc !== "detailing" && <div className="sv-cads" role="radiogroup" aria-label={L("Frequency", "Frecuencia")}>
      {cadences.map(c => <button key={c.c} type="button" role="radio" aria-checked={cad === c.c} className={`sv-opt sv-cad${cad === c.c ? " is-selected" : ""}`} onClick={() => setCad(c.c)}><b>{c.name}</b><small>{c.sub}</small>{cad === c.c && <span className="sv-tick" aria-hidden="true"><Check /></span>}</button>)}
    </div>}
    {svc === "cleaning" && <div className="sv-term" role="radiogroup" aria-label={L("Billing", "Facturación")}>
      <button type="button" role="radio" aria-checked={!yearly} className={!yearly ? "on" : ""} onClick={() => setYearly(false)}>{L("Monthly", "Mensual")}</button>
      <button type="button" role="radio" aria-checked={yearly} className={yearly ? "on" : ""} onClick={() => setYearly(true)}><b>{L("Yearly", "Anual")}</b> {L("(Save 10%)", "(Ahorra 10%)")}</button>
    </div>}
    {svc !== "detailing" ? <>
      <h3 className="sv-h3">{svc === "cleaning" ? L("How big is your home?", "¿Qué tan grande es tu hogar?") : L("How big is your lawn?", "¿Qué tan grande es tu grama?")}</h3>
      {svc === "lawn" && <p className="sv-sub">{L("Lawn (grass) area only, not home, driveway or pool.", "Solo el área de grama, sin casa, entrada ni piscina.")}</p>}
      <div className="sv-sizes" role="radiogroup" aria-label={L("Size", "Tamaño")}>
        {sizes.map(o => <button key={o.v} type="button" role="radio" aria-checked={size === o.v} className={`sv-opt sv-size${size === o.v ? " is-selected" : ""}`} onClick={() => setSize(o.v)}>
          <span><b>{o.name}</b><small>{o.range}</small></span>
          <span className="sv-size-price"><small>{L("From", "Desde")}</small><b data-tm-price>{money(priceFor(o.v))}<em>{per}</em></b></span>
          {size === o.v && <span className="sv-tick" aria-hidden="true"><Check /></span>}
        </button>)}
      </div>
      {svc === "cleaning"
        ? <p className="sv-quote-row">{L("Above 7,000 sq ft?", "¿Más de 7,000 pies²?")} <Link {...cta("plan_walkthrough")} className="sv-link">{L("Walkthrough quote", "Cotización con visita")} <ArrowRight aria-hidden="true" /></Link></p>
        : <Link {...cta("plan_custom", { service: "lawn", size: "custom" })} className="sv-quote-card"><Sprout aria-hidden="true" /><span><b>{L("Above 12,000 sq ft?", "¿Más de 12,000 pies²?")}</b><small>{L("Get a custom quote for your lawn.", "Pide una cotización para tu grama.")}</small></span><ChevronRight aria-hidden="true" /></Link>}
      {yearly && <p className="sv-fine">{L("Prepaid Year: one payment for 12 months of cleaning-only plans. You choose it at checkout.", "Año prepagado: un solo pago por 12 meses en planes solo de limpieza. Lo eliges al pagar.")}</p>}
    </> : <div className="sv-cars" role="radiogroup" aria-label={L("Vehicle", "Vehículo")}>
      {sizes.map(o => <button key={o.v} type="button" role="radio" aria-checked={size === o.v} className={`sv-opt sv-carc${size === o.v ? " is-selected" : ""}`} onClick={() => setSize(o.v)}>
        <b>{o.name}</b><span className={`sv-veh v${o.v}`} aria-hidden="true"><img src={[carArt, suvArt, truckArt][o.v - 1]} alt="" width={120} height={72} loading="lazy" /></span>
        <small>{L("From", "Desde")}</small><span className="sv-carp" data-tm-price>{money(priceFor(o.v))}<em>{L("/mo", "/mes")}</em></span>
      </button>)}
    </div>}
    <Cta where={`plan_${svc === "detailing" ? "vehicle" : cad}`} extra={planExtra} className="sv-wide" />
    {apprLive && !carLater && <AppreciationServiceLine lang={lang === "es" ? "es" : "en"} variant={svc === "cleaning" ? "line" : svc === "lawn" ? "aqua" : "navy"} />}
    {svc === "detailing" && <p className="sv-fine">{L("Oversized vehicles are quoted individually.", "Los vehículos de mayor tamaño se cotizan aparte.")}</p>}
  </section>;

  const samePro = <section className={`sv-card sv-pro sv-pro-${svc}`} aria-labelledby="sv-pro-h">
    {svc !== "lawn" && <><h2 id="sv-pro-h">{L("Your regular Pro. Visit after visit.", "Tu Pro habitual. Visita tras visita.")}</h2>{svc === "cleaning" && <p className="sv-sub">{L("Enjoy a consistent, trusted experience with your regular Tidy Pro, visit after visit.", "Disfruta una experiencia constante con tu Pro habitual de Tidy, visita tras visita.")}</p>}</>}
    <figure className="sv-pro-photo" data-tm-photo={svc === "cleaning" ? "finish" : svc === "lawn" ? "edge" : "reflection"}>
      <img src={pro} alt={{ cleaning: L("A Tidy Pro in uniform mopping a living room", "Una Pro de Tidy en uniforme trapeando la sala"), lawn: L("A Tidy Pro trimming a lawn", "Un Pro de Tidy cortando la grama"), detailing: L("A Tidy Pro washing a car", "Un Pro de Tidy lavando un carro") }[svc]} width={1706} height={922} loading="lazy" decoding="async" />
      {svc === "lawn" && <figcaption data-tm-lines><h2 id="sv-pro-h"><span className="tm-l" data-tm-line><span className="tm-in">{L("Your regular Pro.", "Tu Pro habitual.")}</span></span><br /><span className="tm-l" data-tm-line><span className="tm-in sv-sky">{L("Visit after visit.", "Visita tras visita.")}</span></span></h2></figcaption>}
    </figure>
    {svc !== "lawn" && <div className="sv-pro-icons" data-tm-icon>
      <div><UserRound aria-hidden="true" /><span>{svc === "cleaning" ? L("Your regular Pro", "Tu Pro habitual") : L("Your regular Tidy Pro", "Tu Pro habitual de Tidy")}</span></div>
      <div>{svc === "cleaning" ? <Camera aria-hidden="true" /> : <CalendarDays aria-hidden="true" />}<span>{svc === "cleaning" ? L("Photo reports after each visit", "Reportes con fotos después de cada visita") : L("Consistent service", "Servicio constante")}</span></div>
      <div>{svc === "cleaning" ? <CalendarDays aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}<span>{svc === "cleaning" ? L("A consistent, reliable clean", "Una limpieza constante y confiable") : L("Trained and insured", "Entrenado y asegurado")}</span></div>
    </div>}
  </section>;

  const bundle = <Link to={`/bundle${q}`} className={`sv-bundle sv-bundle-${svc}`} data-testid="service-bundle" onClick={() => pushEvent("cta_click", { cta_id: `lp_${config.serviceSlug}_bundle`, cta_text: "Bundle" })}>
    {svc === "lawn" ? <House aria-hidden="true" className="sv-bundle-ic" /> : <Gift aria-hidden="true" className="sv-bundle-ic" />}
    <span>
      {svc === "cleaning" && <small>{L("Bundle with lawn.", "Combina con grama.")}</small>}
      <b>{svc === "lawn" ? L("Add Home.", "Agrega Casa.") : svc === "detailing" ? <>{L("Bundle with Home.", "Combina con Casa.")}<br />{L("Two services. One free extra.", "Dos servicios. Un extra gratis.")}</> : <>{L("Two services.", "Dos servicios.")}<br />{L("One free extra.", "Un extra gratis.")}</>}</b>
      {svc === "cleaning" && <em>{L("One eligible premium add-on each month.", "Un complemento premium elegible cada mes.")}</em>}
      {svc === "lawn" && <em>{L("Get one free premium extra every month with 2 eligible services.", "Recibe un extra premium gratis cada mes con 2 servicios elegibles.")}</em>}
    </span>
    {svc === "cleaning" ? <Star4 /> : svc === "detailing" ? <ArrowRight aria-hidden="true" className="sv-bundle-go" /> : null}
  </Link>;

  const zips = (heading?: string) => <div className="sv-zips">{heading && <p className="sv-zips-h">{heading}</p>}<div>{ZIPS.map(([z, n]) => { const c = cta("zip", { zip: z }); return <Link key={z} to={c.to} onClick={c.onClick} className="sv-zip"><MapPin aria-hidden="true" /><b>{z}</b><small>{n}</small></Link>; })}</div></div>;

  const faqCard = <section className="sv-card sv-faq" aria-labelledby="sv-faq-h" id="faq">
    <h2 id="sv-faq-h">{L("Questions, answered.", "Preguntas, respondidas.")}</h2>
    <div>{faqs.map((f, i) => { const open = faq === i; return <div key={i} className={`sv-faq-item${open ? " open" : ""}`}><button type="button" aria-expanded={open} onClick={() => setFaq(open ? null : i)}><span>{f.q}</span>{svc === "cleaning" ? <ChevronDown aria-hidden="true" /> : <Plus aria-hidden="true" />}</button>{open && <p>{f.a}</p>}</div>; })}</div>
  </section>;

  const steps = svc === "detailing"
    ? <section className="sv-card sv-three" aria-labelledby="sv-three-h"><h2 id="sv-three-h">{L("Three steps. Then never think about it.", "Tres pasos. Y no vuelves a pensar en eso.")}</h2>
      <ol data-tm-rows><li><Calendar aria-hidden="true" /><b>{L("Pick your plan.", "Elige tu plan.")}</b></li><li className="sv-arrow" aria-hidden="true"><ArrowRight /></li><li><Car aria-hidden="true" /><b>{L("We show up.", "Llegamos.")}</b></li><li className="sv-arrow" aria-hidden="true"><ArrowRight /></li><li><CircleCheck aria-hidden="true" /><b>{L("Set it and forget it.", "Y te olvidas.")}</b></li></ol></section>
    : <section className="sv-card sv-next" aria-labelledby="sv-next-h"><h2 id="sv-next-h">{svc === "cleaning" ? L("What happens after you book.", "Qué pasa después de reservar.") : L("Next steps.", "Próximos pasos.")}</h2>
      {svc === "lawn" && <p className="sv-sub">{L("Get your lawn care started in three simple steps.", "Empieza el cuidado de tu grama en tres pasos.")}</p>}
      <ol className={svc === "cleaning" ? "sv-timeline" : ""} data-tm-rows>{AFTER_RESERVE.steps.map((s, i) => <li key={i}><span className="sv-step-ic" aria-hidden="true">{[<Calendar key="a" />, svc === "cleaning" ? <UserRound key="b" /> : <FileText key="b" />, <Check key="c" />][i]}</span><span><b>{s.h[lang]}.</b><small>{s.d[lang]}</small></span></li>)}</ol>
      <p className="sv-care"><a href={`tel:${PHONE_TEL}`}>{L("Tidy Customer Care", "Atención al Cliente Tidy")} · {PHONE_DISPLAY}</a> · {L("call or text", "llama o escribe")}</p></section>;

  const final = <section className="sv-final" aria-labelledby="sv-final-h">
    <Star4 />
    <h2 id="sv-final-h" data-tm-lines><span className="tm-l" data-tm-line><span className="tm-in">{L(`Your ${thing}.`, `Tu ${thing}.`)}</span></span><br /><span className="tm-l" data-tm-line><span className="tm-in sv-sky">{L("Handled.", "En buenas manos.")}</span></span></h2>
    {svc === "cleaning" && <p>{L("Professional cleaning. A consistently clean home, without the hassle.", "Limpieza profesional. Un hogar siempre limpio, sin complicaciones.")}</p>}
    <Cta where="final" className="sv-wide" />
    {!carLater && <p className="sv-final-fine">{L("$0 today. No card.", "$0 hoy. Sin tarjeta.")}</p>}
  </section>;

  const footer = <footer className="sv-foot">
    <div className="sv-foot-brand"><img src={logo} alt="TIDY®" width={64} height={64} loading="lazy" /><b>{L("More life.", "Más vida.")}<br />{L("Less chores.", "Menos tareas.")}</b></div>
    <p className="sv-foot-co">Tidy Home Concierge LLC · Miami, FL</p>
    <p className="sv-foot-links"><Link to={`/terms${q}`}>{L("Terms", "Términos")}</Link> · <Link to={`/privacy${q}`}>{L("Privacy", "Privacidad")}</Link> · <Link to={`/service-guarantee${q}`}>{L("Service Guarantee", "Garantía de servicio")}</Link> · <Link to={`/accessibility${q}`}>{L("Accessibility", "Accesibilidad")}</Link></p>
    <p className="sv-foot-small">{L("Offers and services subject to eligibility and availability.", "Ofertas y servicios sujetos a elegibilidad y disponibilidad.")}</p>
    <p className="sv-foot-small">© {new Date().getFullYear()} Tidy Home Concierge LLC · <a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a></p>
  </footer>;

  return <div className={`art sv sv-${svc}`} data-testid="service-v2">
    <SeoHead {...config.seo} title={t(config.seo.title)} description={t(config.seo.description)} ogImage={config.ogImage ?? config.heroImage} faqs={faqs} breadcrumb={[{ name: "Home", url: "https://jointidy.co/" }, { name: t(config.eyebrow), url: config.seo.canonical }]} />
    <Navbar onOpenPopup={handleNavCta} ctaLabel={onPriorityList ? config.ctaPrimaryLabel : undefined} />
    <StickyBookBar label={t(config.stickyLabel)} surface={`lp_${config.serviceSlug}`} service={svc} ctaLabel={config.ctaPrimaryLabel} />
    <main className="sv-main">
      {/* 1 Hero card: the CTA and starting price are part of first paint */}
      <section className="sv-hero" data-testid="service-hero">
        <h1 className="sr-only">{t(config.h1)}</h1>
        <div className="sv-hero-copy">
          <p className="sv-eyebrow">{label}</p>
          <p className="sv-word" aria-hidden="true">{word}</p>
          <p className="sv-blurb">{blurb}</p>
          {carLater ? <p className="sv-price-later">{L(`From $${from}/mo`, `Desde $${from}/mes`)}</p> : <p className="sv-price"><small>{L("From", "Desde")}</small><b>${from}</b><span>{L("/mo", "/mes")}</span></p>}
        </div>
        <img className="sv-cutout" src={art} alt="" width={380} height={260} fetchPriority="high" decoding="async" />
        <Star4 className="sv-hero-star" />
        <div className="sv-hero-cta"><Cta where="hero" className="sv-wide" />{!carLater && <p>{L("$0 today. No card.", "$0 hoy. Sin tarjeta.")}</p>}</div>
      </section>
      {trust}

      {/* 2 Video + what every visit covers */}
      <div className="sv-pair sv-pair-a">
        <VideoCard svc={svc} lines={videoLines} lang={lang} />
        <section className="sv-card sv-every" aria-labelledby="sv-every-h">
          <h2 id="sv-every-h">{L("Every visit, every time.", "Cada visita, siempre.")}</h2>
          {svc === "detailing" ? <>
            <div className="sv-tabs" role="tablist" aria-label={L("Wash scope", "Alcance del lavado")}>
              <button type="button" role="tab" aria-selected={carTab === "ext"} aria-controls="sv-car-panel" onClick={() => setCarTab("ext")}>{L("Exterior", "Exterior")}</button>
              <button type="button" role="tab" aria-selected={carTab === "int"} aria-controls="sv-car-panel" onClick={() => setCarTab("int")}>{L("Interior", "Interior")}</button>
            </div>
            <div id="sv-car-panel" role="tabpanel" className="sv-checks-wrap"><ul className="sv-checks simple">{(carTab === "ext" ? carExt : carInt).map(r => <li key={r.id}><span className="sv-ck" aria-hidden="true"><Check /></span><b>{txt(r, lang)}</b></li>)}</ul></div>
          </> : <ul className="sv-checks" data-tm-rows>{summary.map(s => <li key={s.id}><span className="sv-ck" aria-hidden="true"><Check /></span>{(() => { const I = (s as { Icon?: typeof Sprout }).Icon; return I ? <I className="sv-line-ic" aria-hidden="true" /> : null; })()}<span><b>{s.h}</b>{s.d && <small>{s.d}</small>}</span></li>)}</ul>}
          {svc === "cleaning"
            ? <Accordion label={L("See all what's included", "Ver todo lo que incluye")} chevron><ScopeList rows={inc} lang={lang} mark="yes" /><p className="sv-scope-h">{L("Not included", "No incluye")}</p><ScopeList rows={notInc} lang={lang} mark="no" />{notices.length > 0 && <ScopeList rows={notices} lang={lang} mark="info" />}<p className="sv-scope-h">{L("Before your visit", "Antes de tu visita")}</p><ScopeList rows={must} lang={lang} mark="info" /></Accordion>
            : <>
              <Accordion label={L("What's included?", "¿Qué incluye?")}><ScopeList rows={inc} lang={lang} mark="yes" />{notices.filter(n => n.notice_key !== "water").length > 0 && <ScopeList rows={notices.filter(n => n.notice_key !== "water")} lang={lang} mark="info" />}</Accordion>
              <Accordion label={L("What's not included?", "¿Qué no incluye?")}><ScopeList rows={notInc} lang={lang} mark="no" /><p className="sv-scope-h">{L("Before your visit", "Antes de tu visita")}</p><ScopeList rows={must} lang={lang} mark="info" /></Accordion>
            </>}
        </section>
      </div>

      {/* 3 Plans + extras */}
      <div className={`sv-pair sv-pair-b sv-pair-b-${svc}`}>
        {svc === "cleaning" && <figure className="sv-editorial-photo" data-tm-photo="finish"><img src={living} alt={L("A freshly cleaned living room", "Una sala recién limpia")} width={1080} height={608} loading="lazy" decoding="async" /></figure>}
        {svc === "lawn" && <section className="sv-lawn-ed" aria-label={L("Lawn care", "Cuidado de la grama")}><p className="sv-eyebrow">{label}</p><p className="sv-ed-h" data-tm-lines><span className="tm-l" data-tm-line><span className="tm-in">{L("A healthier,", "Una grama más")}</span></span><br /><span className="tm-l" data-tm-line><span className="tm-in">{L("cleaner,", "sana, limpia")}</span></span><br /><span className="tm-l" data-tm-line><span className="tm-in">{L("better-looking", "y con mejor")}</span></span><br /><span className="tm-l" data-tm-line><span className="tm-in sv-blue">{L("lawn.", "aspecto.")}</span></span></p><img src={lawnArt} alt="" width={380} height={260} loading="lazy" /></section>}
        {plans}
        <section className="sv-card sv-extras" aria-labelledby="sv-ex-h">
          {svc === "cleaning" ? <>
            <h2 id="sv-ex-h">{L("A little more Tidy.", "Un poco más de Tidy.")} <Star4 /></h2>
            <div className="sv-deep" data-tm-photo="finish"><img src={kitchen} alt={L("A clean kitchen", "Una cocina limpia")} width={1000} height={667} loading="lazy" /><div><p className="sv-eyebrow">{L("Deep Clean", "Limpieza profunda")}</p><small>{L("From", "Desde")}</small><b>{money(ex("deep_clean")?.price ?? 149)}</b><p>{L("A more detailed clean for a fresher, reset home.", "Una limpieza más detallada para un hogar renovado.")}</p></div></div>
            <div className="sv-tiles"><div className="sv-tile sky"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M7 6.5h.01M10 6.5h.01" /><rect x="7" y="12" width="10" height="5" rx="1" /></svg><b>{L("Inside oven", "Interior del horno")}</b><span>{money(ex("inside_oven_clean")?.price ?? 45)}</span></div><div className="sv-tile navy"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M6 10h12M9 5v2M9 13v3" /></svg><b>{L("Inside fridge", "Interior del refrigerador")}</b><span>{money(ex("inside_fridge_clean")?.price ?? 35)}</span></div></div>
            {deepInc.length > 0 && <Accordion label={L("What a Deep Clean adds", "Qué agrega la limpieza profunda")}><ScopeList rows={deepInc} lang={lang} mark="yes" /></Accordion>}
          </> : svc === "lawn" ? <>
            <h2 id="sv-ex-h">{L("Make it yours.", "Hazlo tuyo.")}</h2><p className="sv-sub">{L("Add a premium extra to your plan.", "Agrega un extra premium a tu plan.")}</p>
            <ul className="sv-exlist">{([["weed_removal", weedImg, L("Garden beds", "Canteros del jardín")], ["leaf_debris_cleanup", leafImg, L("Beds and heavy buildup", "Canteros y acumulación fuerte")], ["bed_edge_reset", null, L("Landscape bed edges redefined", "Bordes de canteros redefinidos")]] as [string, string | null, string][]).map(([k, img, d]) => { const x = ex(k); if (!x) return null; return <li key={k}>{img ? <img src={img} alt="" width={64} height={64} loading="lazy" /> : <span className="sv-ex-ic" aria-hidden="true"><Scissors /></span>}<span><b>{lang === "es" ? x.es : x.en}</b><small>{d}</small></span><em>{money(x.price)}</em></li>; })}</ul>
          </> : <>
            <div className="sv-detail" data-tm-photo="reflection"><div><h2 id="sv-ex-h">{L("Full Detail,", "Detallado completo,")}<br />{L("anytime.", "cuando quieras.")}</h2><p>{L("A deeper, top-to-bottom clean inside and out.", "Una limpieza más profunda, por dentro y por fuera.")}</p><p className="sv-detail-price"><small>{L("From", "Desde")}</small><b>{money(CAR_DETAIL_ONCE_PRICES[1])}</b><span>/ {L("one time for members", "pago único para miembros")}</span></p></div><img src={carDetail.url} alt={L("A detailed car interior", "El interior de un carro detallado")} width={800} height={600} loading="lazy" /></div>
            <div className="sv-detail-row">{[1, 2, 3].map(v => <div key={v}><b>{[L("Sedan", "Sedán"), "SUV", L("Truck", "Camioneta")][v - 1]}</b><span>{L("From", "Desde")} {money(CAR_DETAIL_ONCE_PRICES[v as 1 | 2 | 3])}</span></div>)}</div>
            {detailInc.length > 0 && <Accordion label={L("What's included in Full Detail", "Qué incluye el detallado completo")}><ScopeList rows={detailInc} lang={lang} mark="yes" /></Accordion>}
            <h2 className="sv-h2b">{L("Make it yours.", "Hazlo tuyo.")}</h2><p className="sv-sub">{L("Add a premium extra to your plan.", "Agrega un extra premium a tu plan.")}</p>
            <div className="sv-exgrid">{([["pet_hair_removal", petImg, Sparkles], ["interior_protect_condition", protectImg, ShieldCheck], ["headlight_restoration", null, Lightbulb], ["clay_bar_ceramic_coat", null, ShieldCheck]] as [string, string | null, typeof Sparkles][]).map(([k, img, Icon]) => { const x = ex(k); if (!x) return null; return <div key={k} className="sv-exg"><Icon aria-hidden="true" /><span><b>{lang === "es" ? x.es : x.en}</b><small>{L("From", "Desde")} {money(x.price)}</small></span>{img && <img src={img} alt="" width={96} height={96} loading="lazy" />}</div>; })}</div>
          </>}
          <p className="sv-fine">{L("Prices and extras subject to eligibility and availability.", "Precios y extras sujetos a elegibilidad y disponibilidad.")}</p>
        </section>
      </div>

      {/* 4 Same Pro + bundle benefit */}
      <div className="sv-pair sv-pair-c">{samePro}{bundle}</div>

      {/* 5 Difference / process + neighborhood */}
      <div className="sv-pair sv-pair-d">
        {svc === "cleaning" && <section className="sv-card sv-diff" aria-labelledby="sv-diff-h">
          <h2 id="sv-diff-h">{L("The Tidy difference.", "La diferencia Tidy.")}</h2><p className="sv-sub">{L("See how Tidy compares to separate providers.", "Mira cómo se compara Tidy con proveedores separados.")}</p>
          <div className="sv-table" role="table" aria-label={L("Tidy membership compared with separate providers", "Membresía Tidy comparada con proveedores separados")}>
            <div className="sv-tr sv-th" role="row"><span role="columnheader"><span className="sr-only">{L("Topic", "Tema")}</span></span><span role="columnheader" className="sv-tidycol"><img src={logo} alt="Tidy" width={44} height={44} /></span><span role="columnheader">{UPGRADE.typical[lang]}</span></div>
            {UPGRADE.rows.filter(r => ["provider", "guarantee", "accountability", "billing"].includes(r.key)).map(r => <div key={r.key} className="sv-tr" role="row" data-tm-row><span role="rowheader"><b>{r.label[lang]}</b></span><span role="cell" className="sv-tidycol"><span className="sv-ck" aria-hidden="true"><Check /></span><span className="sr-only">{r.tidy[lang]}</span></span><span role="cell" className="sv-typ">{r.typical[lang]}</span></div>)}
          </div>
          <p className="sv-fine">{L("Illustrative comparison. Individual provider terms vary.", "Comparación ilustrativa. Los términos de cada proveedor varían.")}</p>
        </section>}
        {svc === "lawn" && <section className="sv-diff-lawn" aria-labelledby="sv-diff-h"><h2 id="sv-diff-h">{L("The Tidy difference.", "La diferencia Tidy.")}</h2>
          <ul className="sv-diff-navy" data-tm-rows>{[[UserRound, L("Your regular Pro", "Tu Pro habitual")], [Camera, L("Photo reports after each visit", "Reportes con fotos después de cada visita")], [CalendarDays, UPGRADE.rows.find(r => r.key === "flexibility")!.tidy[lang]], [FileText, UPGRADE.rows.find(r => r.key === "billing")!.tidy[lang]]].map(([Icon, text], i) => { const I = Icon as typeof UserRound; return <li key={i}><I aria-hidden="true" /><b>{text as string}</b><span className="sv-ck2" aria-hidden="true"><Check /></span></li>; })}</ul></section>}
        {svc === "detailing" && steps}
        <section className={`sv-hood sv-hood-${svc}`} aria-labelledby="sv-hood-h">
          {svc === "cleaning" ? <><figure className="sv-miami" data-tm-photo="finish"><img src={miamiHome} alt={L("A Miami home with palm trees", "Una casa en Miami con palmeras")} width={1602} height={982} loading="lazy" /><figcaption><h2 id="sv-hood-h">{L("Miami.", "Miami.")}<br /><span>{L("We're home.", "Es nuestro hogar.")}</span></h2></figcaption></figure>{zips(L("We proudly serve your neighborhood.", "Servimos con orgullo tu vecindario."))}</>
            : svc === "lawn" ? <div className="sv-hood-sky"><h2 id="sv-hood-h">{L("Miami.", "Miami.")}<br />{L("We're home.", "Es nuestro hogar.")}</h2><svg className="sv-palm" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 118c2-30 4-52 14-78" fill="none" stroke="#4a3b2a" strokeWidth="4" strokeLinecap="round" /><path fill="#2f7d3a" d="M74 40c-14-10-34-10-48 2 16-4 30-2 48-2Zm0 0c-4-16-18-28-36-30 14 8 24 18 36 30Zm0 0c8-14 24-22 42-20-16 4-30 10-42 20Zm0 0c14-2 30 6 38 20-12-10-26-16-38-20Zm0 0c-6 12-20 20-36 22 14-6 26-14 36-22Z" /></svg>{zips()}</div>
              : <><h2 id="sv-hood-h" className="sv-h2b">{L("Miami. We're home.", "Miami. Es nuestro hogar.")}</h2>{zips()}</>}
        </section>
      </div>

      {/* 6 FAQ + after booking (car: water and power) */}
      <div className="sv-pair sv-pair-e">
        {faqCard}
        <div className="sv-stack">
          {svc !== "detailing" && steps}
          {svc === "detailing" && waterNotice && <section className="sv-water" aria-label={L("Water and power", "Agua y electricidad")}><Droplets aria-hidden="true" /><span><b>{L("Water and power.", "Agua y electricidad.")}</b><small>{txt(waterNotice, lang)}</small></span></section>}
          {final}
        </div>
      </div>
      {footer}
    </main>
  </div>;
}
