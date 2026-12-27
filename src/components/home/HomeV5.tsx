import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Calendar, Camera, Check, ChevronLeft, ChevronRight, Gift, ListChecks, Lock, Plus, ShieldCheck, Star, UserRound, BadgeCheck, Clock3, Headphones } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { foundingCtaHref, PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import { FAQ_ITEMS } from "@/lib/faq";
import { formatRating, rankReviews, shortName, useGoogleListing } from "@/lib/googleReviews";
import { GROUP_SCOPES, txt, useServiceScope } from "@/lib/serviceScope";
import { BILLED_MONTHLY, CLEANING_BANDS, CLEANING_MONTHLY, SHINE_MONTHLY, hasFreeAddonEntitlement, type CanonCadence, type CleaningSize } from "@/lib/pricing-canon";
import { motionV2 } from "@/lib/motion-gate";
import { useCarBooking } from "@/hooks/useCarBooking";
import logo from "@/assets/tidy-official-logo-132.webp";
import house from "@/assets/founding-v5/house.webp";
import lawnArt from "@/assets/founding-v5/lawn.webp";
import carArt from "@/assets/founding-v5/car.webp";
import family900 from "@/assets/home-v5/family-900.webp";
import family1536 from "@/assets/home-v5/family-1536.webp";
import proTeam from "@/assets/home-v5/pro-standard.webp";
import kitchen from "@/assets/member-center/mc-kitchen.webp";
import "@/styles/home-v5.css";
import { AppreciationBand, AppreciationStrip, useAppreciationLive } from "@/components/appreciation/Appreciation";
import { APPR } from "@/lib/appreciation";

/**
 * Home page below the hero, v5 (owner's design, Dec 23 2026). The hero above it is untouched.
 * Prices come from the pricing canon, inclusions from service_scope, reviews from the live Google listing.
 */
type Svc = "cleaning" | "lawn" | "detailing";
type Lang = "en" | "es";
const ZIPS: [string, string][] = [["33156", "Pinecrest"], ["33183", "Kendall"], ["33186", "Kendall West"]];

function useHrefs() {
  const loc = useLocation();
  const base = foundingCtaHref(loc.pathname, loc.search);
  const add = (extra: Record<string, string>) => { const [p, q = ""] = base.split("?"); const s = new URLSearchParams(q); for (const [k, v] of Object.entries(extra)) s.set(k, v); return `${p}?${s.toString()}`; };
  return { base, add };
}

function Title({ a, b, sub, id }: { a: string; b: string; sub?: string; id?: string }) {
  return <header className="hv-title"><h2 id={id}>{a}<br /><span>{b}</span></h2>{sub && <p>{sub}</p>}</header>;
}
/** Two-line display headline that can reveal line by line (motion v2); the full text is always in the DOM. */
function Lines({ a, b }: { a: string; b: string }) {
  return <><span className="tm-l" data-tm-line><span className="tm-in">{a}</span></span><br /><span className="tm-l" data-tm-line><span className="tm-in tm-a">{b}</span></span></>;
}
function Cta({ to, children, dark, className = "", onStart }: { to: string; children: ReactNode; dark?: boolean; className?: string; onStart?: () => void }) {
  if (onStart) return <button type="button" onClick={onStart} className={`hv-btn${dark ? " dark" : ""} ${className}`}>{children}<ArrowRight aria-hidden="true" /></button>;
  return <Link to={to} className={`hv-btn${dark ? " dark" : ""} ${className}`}>{children}<ArrowRight aria-hidden="true" /></Link>;
}

/** On /founding (owner, Dec 23 2026) the same sections sit below that page's hero: CTAs return to the page's own flow, and the hero already picks services. */
export default function HomeV5({ onStart, onZip, founding = false }: { onStart?: () => void; onZip?: (zip: string) => void; founding?: boolean } = {}) {
  const { language } = useLanguage();
  const lang: Lang = language === "es" ? "es" : "en";
  const L = (en: string, es: string) => lang === "es" ? es : en;
  const { base, add } = useHrefs();
  const carOn = useCarBooking();
  const navigate = useNavigate();
  const v2 = motionV2();
  const apprLive = useAppreciationLive();

  // 1 — service picker
  const [picked, setPicked] = useState<Svc[]>(["cleaning"]);
  const toggle = (s: Svc) => setPicked(p => p.includes(s) ? p.filter(x => x !== s) : [...p, s]);
  const svcLabel: Record<Svc, [string, string, string]> = lang === "es"
    ? { cleaning: ["Limpieza de casa", "CASA.", "Limpieza completa"], lawn: ["Cuidado de grama", "GRAMA.", "Corte, bordes, poda y soplado"], detailing: ["Cuidado del carro", "CARRO.", "2 lavados/mes · por dentro y por fuera"] }
    : { cleaning: ["Home cleaning", "HOME.", "Full home clean"], lawn: ["Lawn care", "LAWN.", "Mow, edge, trim, blow"], detailing: ["Car care", "CAR.", "2 washes/mo · inside & out"] };
  const from: Record<Svc, number> = { cleaning: CLEANING_MONTHLY[1].monthly, lawn: BILLED_MONTHLY.lawn[1].monthly, detailing: SHINE_MONTHLY[1] };
  const art: Record<Svc, string> = { cleaning: house, lawn: lawnArt, detailing: carArt };

  // 9 — what's included
  const [incTab, setIncTab] = useState<Svc>("cleaning");
  const { data: scope = [] } = useServiceScope();
  const inc = useMemo(() => {
    const key = incTab === "detailing" ? null : GROUP_SCOPES[incTab][0];
    const rows = key ? scope.filter(r => r.service === key) : [];
    return { yes: rows.filter(r => r.section === "included").slice(0, 6).map(r => txt(r, lang)), no: rows.filter(r => r.section !== "included").slice(0, 6).map(r => txt(r, lang)) };
  }, [scope, incTab, lang]);
  const carIncluded = lang === "es"
    ? ["2 lavados a mano al mes, con agua y jabón", "Aspirado del interior y alfombras", "Tablero, consola y puertas limpios", "Vidrios por dentro y por fuera", "Detallado completo cuando lo quieras, aparte"]
    : ["2 hand washes a month, soap and water", "Interior and floor mats vacuumed", "Dash, console and door panels wiped", "Windows inside and out", "A full detail any time, as an extra"];
  const [showNo, setShowNo] = useState(false);

  // 10 — price reference
  const [pTab, setPTab] = useState<Svc>("cleaning");
  const [pSize, setPSize] = useState(1);
  const [pCad, setPCad] = useState<CanonCadence>("monthly");
  const [showRefs, setShowRefs] = useState(false);
  const sizeOpts: { v: number; label: string }[] = pTab === "cleaning"
    ? CLEANING_BANDS.map(b => ({ v: b.size, label: `${lang === "es" ? b.name.replace("Size", "Tamaño").replace("Estate Plus", "Residencia Plus").replace("Estate", "Residencia") : b.name} · ${b.range.replace("Up to ", "≤").replace(" sq ft", lang === "es" ? " pies²" : " sq ft")}` }))
    : pTab === "lawn" ? [1, 2, 3].map(v => ({ v, label: [L("Small lawn · up to 3,000 sq ft", "Grama pequeña · hasta 3,000 pies²"), L("Standard lawn · 3,000–7,000 sq ft", "Grama estándar · 3,000–7,000 pies²"), L("Large lawn · 7,000–12,000 sq ft", "Grama grande · 7,000–12,000 pies²")][v - 1] }))
    : [1, 2, 3].map(v => ({ v, label: [L("Sedan", "Sedán"), "SUV", L("Truck, 3-row or van", "Camioneta, 3 filas o van")][v - 1] }));
  const size = Math.min(pSize, sizeOpts.length);
  const price = pTab === "cleaning" ? CLEANING_MONTHLY[size as CleaningSize][pCad] : pTab === "lawn" ? BILLED_MONTHLY.lawn[size as 1 | 2 | 3][pCad] : SHINE_MONTHLY[size as 1 | 2 | 3];
  const cadName = (c: CanonCadence) => ({ monthly: L("Once a month", "Una vez al mes"), biweekly: L("Every 2 weeks", "Cada 2 semanas"), weekly: L("Weekly", "Semanal") })[c];
  const visits = pTab === "detailing" ? L("2 washes a month", "2 lavados al mes") : ({ monthly: L("1 visit a month", "1 visita al mes"), biweekly: L("2 visits a month", "2 visitas al mes"), weekly: L("4 visits a month", "4 visitas al mes") })[pCad];

  // reviews
  const listing = useGoogleListing();
  const reviews = useMemo(() => listing ? rankReviews(listing.reviews).filter(r => r.text?.trim()).slice(0, 6) : [], [listing]);
  const [rv, setRv] = useState(0);
  const review = reviews[rv % Math.max(1, reviews.length)];

  // zip check
  const [zip, setZip] = useState("");
  const [zipMsg, setZipMsg] = useState("");
  const checkZip = (z: string) => {
    if (ZIPS.some(([x]) => x === z)) { if (onZip) onZip(z); else navigate(add({ zip: z })); }
    else setZipMsg(/^\d{5}$/.test(z) ? L(`We're not in ${z} yet. Tidy serves 33156, 33183 and 33186 today.`, `Aún no estamos en ${z}. Hoy Tidy atiende 33156, 33183 y 33186.`) : L("Enter a 5-digit ZIP code.", "Escribe un código postal de 5 dígitos."));
  };

  const [faq, setFaq] = useState<string | null>(null);
  const faqs = [...FAQ_ITEMS.filter(f => f.a), ...(apprLive ? [{ id: "appreciation", q: [APPR.faqQ.en, APPR.faqQ.es] as [string, string], a: [APPR.faqA.en, APPR.faqA.es] as [string, string] }] : [])];
  const q = lang === "es" ? "?lang=es" : "";

  return <div className="hv" data-testid="home-v5">
    {/* 1 Same chores. One membership. (home only: the founding hero already picks services) */}
    {!founding && <section className="hv-sec" aria-labelledby="hv-pick">
      <p className="hv-eyebrow">{L("Your home's own team", "El equipo propio de tu hogar")}</p>
      <Title id="hv-pick" a={L("Same chores.", "Las mismas tareas.")} b={L("One membership.", "Una membresía.")} sub={L("Choose what Tidy takes care of. See your price before you commit.", "Elige lo que Tidy cuida por ti. Mira tu precio antes de decidir.")} />
      <div className="hv-pick">
        {(["cleaning", "lawn", "detailing"] as Svc[]).map(s => {
          const soon = s === "detailing" && !carOn;
          const on = picked.includes(s);
          return <button key={s} type="button" className={`hv-svc hv-svc-${s}${on ? " on" : ""}`} aria-pressed={soon ? undefined : on} disabled={soon} onClick={() => !soon && toggle(s)}>
            <span className="hv-eb">{svcLabel[s][0]}</span>
            <span className="hv-big">{svcLabel[s][1]}</span>
            <img src={art[s]} alt="" width={380} height={260} loading="lazy" />
            <span className="hv-from">{L(`From $${from[s]}/mo`, `Desde $${from[s]}/mes`)}</span>
            <small>{svcLabel[s][2]}</small>
            {soon ? <em className="hv-tag">{L("Coming soon", "Próximamente")}</em> : <span className="hv-mark" aria-hidden="true">{on ? <Check /> : <Plus />}</span>}
          </button>;
        })}
      </div>
      <div className="hv-pickbar">
        <span data-tm-swap>{picked.length === 1 ? L("1 service selected", "1 servicio elegido") : L(`${picked.length} services selected`, `${picked.length} servicios elegidos`)}</span>
        <Cta onStart={onStart} to={picked.length ? add({ svc: picked.map(x => ({ cleaning: "c", lawn: "l", detailing: "d" })[x]).join(",") }) : base} className="hv-btn-sm">{L("See my price", "Ver mi precio")}</Cta>
      </div>
      {/* Tidy Unlock (motion v2): shown only when the real bundle rule says this pick earns the free add-on. */}
      {v2 && <div className={`hv-unlock-wrap${hasFreeAddonEntitlement(picked.length) ? " is-on" : ""}`} aria-live="polite"><div><p className="hv-unlock"><span className="tm-benefit" data-tm-unlock={hasFreeAddonEntitlement(picked.length) ? "on" : "off"} aria-hidden={!hasFreeAddonEntitlement(picked.length)}><Gift aria-hidden="true" />{L("Bundle benefit · 1 free extra every month", "Beneficio del bundle · 1 extra gratis cada mes")}</span></p></div></div>}
      <p className="hv-fine"><Lock aria-hidden="true" />{L("$0 today · No card · Cancel anytime", "$0 hoy · Sin tarjeta · Cancela cuando quieras")}</p>
    </section>}

    {/* 2 Bundle benefit */}
    <section className="hv-sec hv-tight">
      <div className="hv-bundle" data-tm-merge={carOn ? "home,lawn,car" : "home,lawn"}>
        <Gift aria-hidden="true" className="hv-gift" data-tm-merge-target />
        <p className="hv-eyebrow">{L("The Tidy bundle benefit", "El beneficio del bundle Tidy")}</p>
        <h3>{L("Two services.", "Dos servicios.")}<br />{L("1 free extra.", "1 extra gratis.")}</h3>
        <p>{L("Choose one eligible premium add-on every month with two or more qualifying services.", "Elige un complemento premium elegible cada mes con dos o más servicios.")}</p>
        <Cta to="/bundle" dark className="hv-btn-sm">{L("Explore bundles", "Ver bundles")}</Cta>
      </div>
    </section>

    {/* 3 How it works */}
    <section className="hv-sec" aria-labelledby="hv-how" id="how-it-works">
      <Title id="hv-how" a={L("Tell us once. Leave it to us.", "Dínoslo una vez. Déjalo en nuestras manos.")} b={L("Enjoy your life.", "Disfruta tu vida.")} sub={L("Your preferences. Your schedule. Your home's own team.", "Tus preferencias. Tu horario. El equipo propio de tu hogar.")} />
      <ol className="hv-steps" data-tm-rows>
        <li><span className="hv-ic sky"><ListChecks aria-hidden="true" /></span><div><b>{L("Your home, remembered.", "Tu hogar, recordado.")}</b><p>{L("Pets, access, products and priorities are saved once, so your Pro arrives already knowing.", "Mascotas, acceso, productos y prioridades se guardan una sola vez, y tu Pro llega sabiéndolo.")}</p></div></li>
        <li><span className="hv-ic sky2"><Calendar aria-hidden="true" /></span><div><b>{L("Care on a set schedule.", "Cuidado con horario fijo.")}</b><p>{L("Your services repeat on schedule. Nothing to book again, nobody to chase.", "Tus servicios se repiten según tu horario. Nada que volver a agendar, nadie a quien perseguir.")}</p></div></li>
        <li><span className="hv-ic navy"><Headphones aria-hidden="true" /></span><div><b>{L("One team for everything.", "Un solo equipo para todo.")}</b><p>{L("One Customer Care team for every question, change or extra.", "Un solo equipo de Customer Care para cada pregunta, cambio o extra.")}</p></div></li>
      </ol>
      <Cta onStart={onStart} to={base}>{L("See my price", "Ver mi precio")}</Cta>
      <figure className="hv-photo" data-tm-photo="finish">
        <img src={family900} srcSet={`${family900} 900w, ${family1536} 1536w`} sizes="(min-width: 900px) 520px, 92vw" alt={L("A family relaxing at home", "Una familia descansando en casa")} width={900} height={600} loading="lazy" />
        <figcaption><b>{L("More life.", "Más vida.")}<br /><span>{L("Less chores.", "Menos tareas.")}</span></b><p>{L("Your weekend belongs to you.", "Tu fin de semana es tuyo.")}</p></figcaption>
      </figure>
    </section>

    {/* 4 Tidy standard + 48h */}
    <section className="hv-sec" aria-labelledby="hv-std">
      <div className="hv-std">
        <div className="hv-std-top">
          <div><p className="hv-eyebrow sky">{L("The Tidy standard", "El estándar Tidy")}</p>
            <h2 id="hv-std">{L("Your own team.", "Tu propio equipo.")}<br /><span>{L("Visit after visit.", "Visita tras visita.")}</span></h2>
            <p>{L("A regular Pro for each service. Real accountability, without chasing separate vendors.", "Un Pro habitual para cada servicio. Responsabilidad real, sin perseguir a varios proveedores.")}</p></div>
          <img src={proTeam} alt={L("A uniformed Tidy Pro cleaning a living room", "Un Pro de Tidy en uniforme limpiando una sala")} width={580} height={941} loading="lazy" />
        </div>
        <div className="hv-std-grid" data-tm-icon>
          <div><ShieldCheck aria-hidden="true" /><b>{L("Background-checked", "Antecedentes verificados")}</b><small>{L("Trained, uniformed Pros", "Pros entrenados y uniformados")}</small></div>
          <div><UserRound aria-hidden="true" /><b>{L("Regular Pro", "Pro habitual")}</b><small>{L("For each service, visit after visit", "Para cada servicio, visita tras visita")}</small></div>
          <div><Camera aria-hidden="true" /><b>{L("Photo reports", "Reportes con fotos")}</b><small>{L("After every completed visit", "Después de cada visita")}</small></div>
          <div><Lock aria-hidden="true" /><b>{L("$1M liability coverage", "Cobertura de $1M")}</b><small>{L("Licensed & insured", "Con licencia y asegurados")}</small></div>
        </div>
      </div>
      <div className="hv-48">
        <strong>48<small>h</small></strong>
        <div><b>{L("Not right? We make it right.", "¿No quedó bien? Lo corregimos.")}</b><p>{L("Tell us within 48 hours. We'll return to correct the issue at no charge under our written guarantee.", "Avísanos dentro de 48 horas. Volvemos a corregirlo sin costo, bajo nuestra garantía por escrito.")}</p>
          <Link to={`/service-guarantee${q}`}>{L("Read the guarantee »", "Leer la garantía »")}</Link></div>
      </div>
    </section>

    {/* 5 Comparison + reviews */}
    <section className="hv-sec" aria-labelledby="hv-cmp">
      <Title id="hv-cmp" a={L("Already have help?", "¿Ya tienes ayuda?")} b={L("Meet a better way.", "Conoce una mejor forma.")} sub={L("Keep your current providers until your first Tidy visit. No need to cancel today.", "Mantén a tus proveedores actuales hasta tu primera visita de Tidy. No tienes que cancelar hoy.")} />
      <div className="hv-card hv-cmp" data-tm-rows>
        <div className="hv-cmp-head"><span>{L("Separate providers", "Proveedores separados")}</span><span>{L("Tidy membership", "Membresía Tidy")}</span></div>
        {[[L("Separate schedules", "Horarios separados"), L("One membership", "Una membresía")], [L("Different providers", "Proveedores distintos"), L("Regular Pro per service", "Pro habitual por servicio")], [L("Separate bills", "Facturas separadas"), L("One monthly bill", "Una factura mensual")], [L("Guarantee varies", "La garantía varía"), L("48-hour written guarantee", "Garantía escrita de 48 horas")], [L("Call each vendor", "Llamar a cada proveedor"), L("One Customer Care team", "Un solo equipo de Customer Care")]].map(([a, b]) =>
          <div key={a} className="hv-cmp-row"><span>{a}</span><span><Check aria-hidden="true" />{b}</span></div>)}
        <p className="hv-fine">{L("Illustrative comparison. Individual provider terms vary.", "Comparación ilustrativa. Los términos de cada proveedor varían.")}</p>
      </div>
      {listing && review && <div className="hv-card hv-review" aria-live="polite">
        <div className="hv-rv-top"><b className="hv-rating">{formatRating(listing.rating)}</b><span className="hv-stars" aria-label={L(`${formatRating(listing.rating)} out of 5 stars`, `${formatRating(listing.rating)} de 5 estrellas`)}>{Array.from({ length: 5 }, (_, i) => <Star key={i} aria-hidden="true" />)}</span>
          <a className="hv-g" href={listing.maps_uri} target="_blank" rel="noopener noreferrer">Google</a></div>
        <p className="hv-fine">{L(`${listing.total_count} Google reviews`, `${listing.total_count} reseñas en Google`)}</p>
        <h3>{L("Your neighbors have Tidy.", "Tus vecinos tienen Tidy.")}</h3>
        <blockquote key={rv} className="tm-panel-in">“{review.text.trim().replace(/\s+/g, " ").slice(0, 180)}{review.text.trim().length > 180 ? "…" : ""}”</blockquote>
        <div className="hv-rv-foot"><div><b>{shortName(review.author ?? "")}</b><small>{L("Published Google review", "Reseña publicada en Google")}</small></div>
          {reviews.length > 1 && <div className="hv-rv-nav"><button type="button" aria-label={L("Previous review", "Reseña anterior")} onClick={() => setRv(i => (i + reviews.length - 1) % reviews.length)}><ChevronLeft aria-hidden="true" /></button><button type="button" aria-label={L("Next review", "Siguiente reseña")} onClick={() => setRv(i => (i + 1) % reviews.length)}><ChevronRight aria-hidden="true" /></button></div>}
        </div>
      </div>}
    </section>

    {/* 6 Everything handled */}
    <section className="hv-sec" aria-labelledby="hv-inc">
      <Title id="hv-inc" a={L("Everything", "Todo")} b={L("handled.", "resuelto.")} sub={L("See exactly what comes with each service, before you book.", "Mira exactamente qué incluye cada servicio antes de reservar.")} />
      <div className="hv-tabs" role="tablist">{(["cleaning", "lawn", "detailing"] as Svc[]).map(s => <button key={s} role="tab" type="button" aria-selected={incTab === s} onClick={() => { setIncTab(s); setShowNo(false); }}>{[L("Home", "Casa"), L("Lawn", "Grama"), L("Car", "Carro")][["cleaning", "lawn", "detailing"].indexOf(s)]}</button>)}</div>
      <div className="hv-card hv-inc" role="tabpanel">
        <div className="hv-inc-head"><div><p className="hv-eyebrow">{svcLabel[incTab][0]}</p><h3>{[L("Every room, handled.", "Cada cuarto, resuelto."), L("Every yard, sharp.", "Cada jardín, impecable."), L("Every car, shining.", "Cada carro, brillante.")][["cleaning", "lawn", "detailing"].indexOf(incTab)]}</h3></div><img src={art[incTab]} alt="" width={120} height={90} loading="lazy" /></div>
        <ul>{(incTab === "detailing" ? carIncluded : inc.yes).map(x => <li key={x}><Check aria-hidden="true" />{x}</li>)}</ul>
        {incTab !== "detailing" && inc.no.length > 0 && <>
          <button type="button" className="hv-more" aria-expanded={showNo} onClick={() => setShowNo(v => !v)}>{incTab === "cleaning" ? L("Not included in regular cleaning", "No incluido en la limpieza regular") : L("Not included in regular lawn care", "No incluido en el cuidado regular")}<Plus aria-hidden="true" /></button>
          {showNo && <ul className="hv-no">{inc.no.map(x => <li key={x}>{x}</li>)}</ul>}
        </>}
        <Cta to={[`/house-cleaning`, `/lawn-care`, `/car-detailing`][["cleaning", "lawn", "detailing"].indexOf(incTab)] + q} dark>{L("Full service details", "Detalles del servicio")}</Cta>
      </div>
    </section>

    {/* 6b Tidy Appreciation (hidden until the owner launches it) */}
    {apprLive && (founding ? <AppreciationStrip lang={lang} /> : <AppreciationBand lang={lang} onStart={onStart} to={base} />)}

    {/* 7 Pricing */}
    <section className="hv-sec" aria-labelledby="hv-price">
      <Title id="hv-price" a={L("Clear pricing.", "Precios claros.")} b={L("No surprises.", "Sin sorpresas.")} sub={L("Your price depends on your service, size and frequency.", "Tu precio depende del servicio, tamaño y frecuencia.")} />
      <div className="hv-finder">
        <p className="hv-eyebrow sky">{L("Find your plan", "Encuentra tu plan")}</p>
        <div className="hv-tabs dark" role="tablist">{(["cleaning", "lawn", "detailing"] as Svc[]).map((s, i) => <button key={s} role="tab" type="button" aria-selected={pTab === s} onClick={() => { setPTab(s); setPSize(1); }}>{[L("Home", "Casa"), L("Lawn", "Grama"), L("Car", "Carro")][i]}</button>)}</div>
        <div className="hv-selects">
          <label><span>{pTab === "detailing" ? L("Vehicle", "Vehículo") : L("Size", "Tamaño")}</span><select value={size} onChange={e => setPSize(Number(e.target.value))}>{sizeOpts.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}</select></label>
          {pTab !== "detailing" && <label><span>{L("Frequency", "Frecuencia")}</span><select value={pCad} onChange={e => setPCad(e.target.value as CanonCadence)}>{(["monthly", "biweekly", "weekly"] as CanonCadence[]).map(c => <option key={c} value={c}>{cadName(c)}</option>)}</select></label>}
        </div>
        <div className="hv-ref"><p className="hv-eyebrow sky">{L("Your price reference", "Tu precio de referencia")}</p><p className="hv-ref-num"><b>${price.toLocaleString("en-US")}</b><span>{L("/mo", "/mes")}</span></p><small>{visits} · {pTab === "detailing" ? CAR_NOTE[lang] : L("base home size", "tamaño base")}</small></div>
        <Cta onStart={onStart} to={add(pTab === "cleaning" ? { svc: "c", cs: String(size), cad: `c:${pCad}` } : pTab === "lawn" ? { svc: "l", ls: String(size), cad: `l:${pCad}` } : { svc: "d", ds: String(size) })}>{L("See my exact price", "Ver mi precio exacto")}</Cta>
        <p className="hv-fine light">{L("Illustrative public price reference. Final quote calculated in the live booking flow.", "Precio de referencia público. La cotización final se calcula al reservar.")}</p>
        <button type="button" className="hv-refs" aria-expanded={showRefs} onClick={() => setShowRefs(v => !v)}>{L("View published price references", "Ver precios publicados")}<Plus aria-hidden="true" /></button>
        {showRefs && <div className="hv-refs-list">
          <p><b>{L("Home cleaning", "Limpieza de casa")}</b>{CLEANING_BANDS.map(b => <span key={b.size}>{b.name} · {b.range}<em>${CLEANING_MONTHLY[b.size as CleaningSize].monthly} · ${CLEANING_MONTHLY[b.size as CleaningSize].biweekly} · ${CLEANING_MONTHLY[b.size as CleaningSize].weekly}</em></span>)}</p>
          <p><b>{L("Lawn care", "Cuidado de grama")}</b>{([1, 2, 3] as const).map(v => <span key={v}>{[L("Small", "Pequeña"), L("Standard", "Estándar"), L("Large", "Grande")][v - 1]}<em>${BILLED_MONTHLY.lawn[v].monthly} · ${BILLED_MONTHLY.lawn[v].biweekly} · ${BILLED_MONTHLY.lawn[v].weekly}</em></span>)}</p>
          <p><b>{L("Car care", "Cuidado del carro")}</b>{([1, 2, 3] as const).map(v => <span key={v}>{[L("Sedan", "Sedán"), "SUV", L("Truck / 3-row / van", "Camioneta / 3 filas / van")][v - 1]}<em>${SHINE_MONTHLY[v]}</em></span>)}</p>
          <small>{L("Monthly totals: once a month · every 2 weeks · weekly.", "Totales mensuales: una vez al mes · cada 2 semanas · semanal.")}</small>
        </div>}
      </div>
      <div className="hv-deep" data-tm-photo="finish">
        <img src={kitchen} alt="" width={1000} height={667} loading="lazy" />
        <div className="hv-deep-in"><p className="hv-eyebrow sky">{L("Premium home extra", "Extra premium para el hogar")}</p><h3>{L("Deep Clean.", "Limpieza profunda.")}</h3><p className="hv-deep-from">{L("From", "Desde")}</p><b>$149</b>
          <p>{L("Baseboards, blinds, light fixtures, walls, oven and fridge.", "Zócalos, persianas, lámparas, paredes, horno y nevera.")}</p>
          <Cta to={`/house-cleaning${q}`} className="hv-btn-sm">{L("Explore home extras", "Ver extras del hogar")}</Cta></div>
      </div>
      <p className="hv-fine">{L("Add-ons depend on size, scope and plan eligibility.", "Los extras dependen del tamaño, alcance y elegibilidad del plan.")}</p>
    </section>

    {/* 8 Founding + ZIP */}
    <section className={`hv-sec${founding ? " hv-solo" : ""}`} aria-labelledby="hv-founding">
      <div className="hv-founding">
        <img className="hv-f-logo" src={logo} alt="" width={64} height={64} loading="lazy" />
        <p className="hv-eyebrow">{L("Founding Homes", "Hogares Fundadores")}</p>
        <h2 id="hv-founding" data-tm-lines><Lines a={L("Your first visit.", "Tu primera visita.")} b={L("Your call.", "Tú decides.")} /></h2>
        <div className="hv-due"><strong>$0</strong><div><b>{L("Due today.", "A pagar hoy.")}</b><p>{L("No card to book. Pay after your first visit.", "Sin tarjeta para reservar. Pagas después de tu primera visita.")}</p></div></div>
        <ul>
          {founding && <li><Gift aria-hidden="true" />{L("$50 off your first month", "$50 de descuento en tu primer mes")}</li>}
          <li><BadgeCheck aria-hidden="true" />{L("Love your first visit or it's free", "Te encanta tu primera visita o es gratis")}</li>
          <li><Lock aria-hidden="true" />{L("Founding rate locked, never rises", "Tarifa fundadora asegurada, nunca sube")}</li>
          <li><Gift aria-hidden="true" />{L("One free premium add-on on your first visit", "Un complemento premium gratis en tu primera visita")}</li>
          <li><Clock3 aria-hidden="true" />{L("Month to month. Cancel anytime.", "Mes a mes. Cancela cuando quieras.")}</li>
        </ul>
        <Cta onStart={onStart} to={base}>{L("Book my Tidy", "Reserva mi Tidy")}</Cta>
        <p className="hv-fine">{founding ? L("Only 25 Founding Homes per ZIP. Founding rates end January 10.", "Solo 25 Hogares Fundadores por ZIP. Las tarifas fundadoras terminan el 10 de enero.") : L("25 founding homes per ZIP. Subject to availability and current offer terms.", "25 hogares fundadores por ZIP. Sujeto a disponibilidad y a los términos vigentes.")}</p>
      </div>
      {!founding && <div className="hv-card hv-zip">
        <h3>{L("Tidy in your neighborhood?", "¿Tidy en tu vecindario?")}</h3>
        <p>{L("Choose your area or enter your ZIP.", "Elige tu zona o escribe tu ZIP.")}</p>
        <form onSubmit={e => { e.preventDefault(); checkZip(zip); }}>
          <input inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder={L("Your ZIP", "Tu ZIP")} aria-label={L("Your ZIP code", "Tu código postal")} value={zip} onChange={e => { setZip(e.target.value.replace(/\D/g, "").slice(0, 5)); setZipMsg(""); }} />
          <button type="submit">{L("Check", "Revisar")}<ArrowRight aria-hidden="true" /></button>
        </form>
        {zipMsg && <p key={zipMsg} className="hv-zipmsg tm-panel-in" role="status">{zipMsg}</p>}
        <div className="hv-chips">{ZIPS.map(([z, n]) => onZip ? <button key={z} type="button" onClick={() => onZip(z)}><b>{z}</b>{n}</button> : <Link key={z} to={add({ zip: z })}><b>{z}</b>{n}</Link>)}</div>
      </div>}
    </section>

    {/* 9 FAQ */}
    <section className="hv-sec" aria-labelledby="hv-faq" id="faq">
      <Title id="hv-faq" a={L("Good", "Buenas")} b={L("questions.", "preguntas.")} sub={L("Everything you need to know before your first visit.", "Todo lo que necesitas saber antes de tu primera visita.")} />
      <div className="hv-card hv-faq">{faqs.map(f => {
        const open = faq === f.id;
        return <div key={f.id} className={open ? "open" : ""}><button type="button" aria-expanded={open} onClick={() => setFaq(open ? null : f.id)}>{lang === "es" ? f.q[1] : f.q[0]}<Plus aria-hidden="true" /></button>{open && <p>{lang === "es" ? f.a![1] : f.a![0]}</p>}</div>;
      })}</div>
      <a className="hv-care" href={`tel:${PHONE_TEL}`}>{L("Talk to Customer Care", "Habla con Customer Care")} · {PHONE_DISPLAY} »</a>
    </section>

    {/* 10 Final CTA */}
    <section className="hv-sec">
      <div className="hv-final">
        <span className="hv-star" aria-hidden="true">✦</span>
        <img src={logo} alt="" width={56} height={56} loading="lazy" />
        <h2 data-tm-lines><Lines a={L("Your home.", "Tu hogar.")} b={L("Handled.", "En buenas manos.")} /></h2>
        <p>{L("One membership. The chores you already get done. More time for everything else.", "Una membresía. Las tareas de siempre, resueltas. Más tiempo para todo lo demás.")}</p>
        <Cta onStart={onStart} to={base}>{L("See my price", "Ver mi precio")}</Cta>
        <p className="hv-fine sky">{L("$0 today · No card · Cancel anytime", "$0 hoy · Sin tarjeta · Cancela cuando quieras")}</p>
      </div>
    </section>
  </div>;
}
export function HomeV5Footer() {
  const { language } = useLanguage();
  const es = language === "es";
  const L = (en: string, sp: string) => es ? sp : en;
  const q = es ? "?lang=es" : "";
  const col = (title: string, links: [string, string][]) => <div><p className="hv-eyebrow sky">{title}</p><ul>{links.map(([label, to]) => <li key={to + label}>{to.startsWith("/") ? <Link to={to + (to.includes("#") ? "" : q)}>{label}</Link> : <a href={to}>{label}</a>}</li>)}</ul></div>;
  return <footer className="hv-footer">
    <div className="hv-foot-brand"><img src={logo} alt="TIDY®" width={64} height={64} loading="lazy" /><b>{L("More life.", "Más vida.")}<br /><span>{L("Less chores.", "Menos tareas.")}</span></b></div>
    <p>Tidy Home Concierge LLC · Miami, FL<br />Pinecrest · Kendall · Kendall West<br />33156 · 33183 · 33186<br /><a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a> · <a href="mailto:hello@jointidy.co">hello@jointidy.co</a></p>
    <div className="hv-foot-cols">
      {col(L("Services", "Servicios"), [[L("House cleaning", "Limpieza de casa"), "/house-cleaning"], [L("Lawn care", "Cuidado de grama"), "/lawn-care"], [L("Car care", "Cuidado del carro"), "/car-detailing"], [L("Bundles", "Bundles"), "/bundle"], [L("Referral program", "Programa de referidos"), "/refer"]])}
      {col(L("Company", "Compañía"), [[L("How it works", "Cómo funciona"), "/#how-it-works"], ["FAQ", "/#faq"], [L("Customer Center", "Centro de Clientes"), "/dashboard"], [L("Join our team", "Únete al equipo"), "/apply"]])}
      {col(L("Legal", "Legal"), [[L("Terms of Service", "Términos de Servicio"), "/terms"], [L("Privacy Policy", "Política de Privacidad"), "/privacy"], [L("Service Guarantee", "Garantía de Servicio"), "/service-guarantee"], [L("Accessibility", "Accesibilidad"), "/accessibility"]])}
    </div>
    <p className="hv-foot-legal">© {new Date().getFullYear()} Tidy Home Concierge LLC · {L("Licensed & Insured", "Con licencia y asegurados")}<br />{L("Offers subject to eligibility and availability.", "Ofertas sujetas a elegibilidad y disponibilidad.")}</p>
  </footer>;
}
const CAR_NOTE: Record<Lang, string> = { en: "per vehicle", es: "por vehículo" };
