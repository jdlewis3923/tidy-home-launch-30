import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, Calendar, Camera, Check, Clock3, DollarSign, Gift, Lock, Plus, ShieldCheck, Star, UserRound } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import { FAQ_ITEMS } from "@/lib/faq";
import { formatRating, rankReviews, shortName, useGoogleListing } from "@/lib/googleReviews";
import { GROUP_SCOPES, txt, useServiceScope } from "@/lib/serviceScope";
import logo from "@/assets/tidy-official-logo-132.webp";
import house from "@/assets/founding-v5/house.webp";
import lawnArt from "@/assets/founding-v5/lawn.webp";
import carArt from "@/assets/founding-v5/car.webp";
import kids from "@/assets/founding-below/kids.webp";
import proClean from "@/assets/founding-below/pro-clean.webp";
import proLawn from "@/assets/founding-below/pro-lawn.webp";
import proCar from "@/assets/founding-below/pro-car.webp";
import "@/styles/founding-below.css";

/**
 * /founding below the hero (owner's design, Dec 23 2026). The hero above it is untouched.
 * Inclusions come from service_scope, reviews from the live Google listing; every button returns to the page's own flow.
 */
type Lang = "en" | "es";
type Svc = "cleaning" | "lawn" | "detailing";

function Btn({ onClick, children, dark, className = "" }: { onClick: () => void; children: ReactNode; dark?: boolean; className?: string }) {
  return <button type="button" onClick={onClick} className={`fb-btn${dark ? " dark" : ""} ${className}`}>{children}<ArrowRight aria-hidden="true" /></button>;
}

export default function FoundingBelow({ onStart }: { onStart: () => void }) {
  const { language } = useLanguage();
  const lang: Lang = language === "es" ? "es" : "en";
  const L = (en: string, es: string) => lang === "es" ? es : en;
  const q = lang === "es" ? "?lang=es" : "";

  const listing = useGoogleListing();
  const reviews = useMemo(() => listing ? rankReviews(listing.reviews).filter(r => r.text?.trim()).slice(0, 6) : [], [listing]);
  const [rv, setRv] = useState(0);
  const review = reviews[rv % Math.max(1, reviews.length)];

  const [tab, setTab] = useState<Svc>("cleaning");
  const { data: scope = [] } = useServiceScope();
  const items = useMemo(() => {
    if (tab === "detailing") return lang === "es"
      ? ["2 lavados a mano al mes", "Aspirado del interior y alfombras", "Tablero, consola y puertas", "Vidrios por dentro y por fuera"]
      : ["2 hand washes a month", "Interior and floor mats vacuumed", "Dash, console and door panels", "Windows inside and out"];
    const key = GROUP_SCOPES[tab][0];
    return scope.filter(r => r.service === key && r.section === "included").slice(0, 4).map(r => txt(r, lang));
  }, [scope, tab, lang]);
  const tabs: [Svc, string, string, string, string][] = [
    ["cleaning", L("Home", "Casa"), L("Every room, handled.", "Cada cuarto, resuelto."), house, "/house-cleaning"],
    ["lawn", L("Lawn", "Grama"), L("Every yard, sharp.", "Cada jardín, impecable."), lawnArt, "/lawn-care"],
    ["detailing", L("Car", "Carro"), L("Every car, shining.", "Cada carro, brillante."), carArt, "/car-detailing"],
  ];
  const cur = tabs.find(t => t[0] === tab)!;

  const [faq, setFaq] = useState<string | null>(null);
  const faqs = FAQ_ITEMS.filter(f => f.a);

  return <div className="fb" data-testid="founding-below">
    {/* trust strip */}
    <div className="fb-strip" aria-label={L("Why Tidy", "Por qué Tidy")}>
      <span><ShieldCheck aria-hidden="true" />{L("Background-checked Pros", "Pros con antecedentes verificados")}</span>
      <span><Check aria-hidden="true" />{L("Licensed & insured", "Con licencia y asegurados")}</span>
      <span><Clock3 aria-hidden="true" />{L("48-hour written guarantee", "Garantía escrita de 48 horas")}</span>
      <span><UserRound aria-hidden="true" />{L("Your regular Pro", "Tu Pro habitual")}</span>
      <span><Lock aria-hidden="true" />{L("No card to book", "Sin tarjeta para reservar")}</span>
    </div>

    <div className="fb-wrap">
      {/* offer */}
      <section className="fb-offer" aria-labelledby="fb-offer">
        <div className="fb-offer-navy fb-angle">
          <span className="fb-star" aria-hidden="true">✦</span>
          <p className="fb-eyebrow sky">{L("Become a Founding Home", "Hazte Hogar Fundador")}</p>
          <h2 id="fb-offer"><span className="fb-50">$50</span><br />{L("Off your", "De descuento en tu")}<br />{L("first month.", "primer mes.")}</h2>
          <p className="fb-offer-sub">{L("Book today and get the founding benefits you're eligible for.", "Contrata hoy y obtén los beneficios fundadores que te correspondan.")}</p>
          <Btn onClick={onStart}>{L("See my price", "Ver mi precio")}</Btn>
        </div>
        <div className="fb-offer-yellow">
          <h3>{L("More than a welcome offer.", "Más que una oferta de bienvenida.")}</h3>
          <ul>
            <li><span><Check aria-hidden="true" /></span>{L("Founding rate protection", "Tarifa fundadora protegida")}</li>
            <li><span><Check aria-hidden="true" /></span>{L("1 free premium add-on on your first visit", "1 complemento premium gratis en tu primera visita")}</li>
            <li><span><Check aria-hidden="true" /></span>{L("Month to month. Cancel anytime.", "Mes a mes. Cancela cuando quieras.")}</li>
          </ul>
          <p className="fb-fine">{L("25 Founding Homes per ZIP. Founding rates end January 10. Offer subject to eligibility, availability and terms.", "25 Hogares Fundadores por ZIP. Las tarifas fundadoras terminan el 10 de enero. Oferta sujeta a elegibilidad, disponibilidad y términos.")}</p>
        </div>
      </section>

      {/* $0 + guarantee */}
      <section className="fb-two">
        <div className="fb-zero"><strong>$0</strong><div><b>{L("Due today.", "A pagar hoy.")}</b><p>{L("No card to book. Nothing charged until after your first visit.", "Sin tarjeta para reservar. No se cobra nada hasta después de tu primera visita.")}</p></div></div>
        <div className="fb-guar"><span className="fb-guar-ic"><ShieldCheck aria-hidden="true" /></span><div><b>{L("Love your first visit.", "Te encanta tu primera visita.")}<br /><span>{L("Or it's free.", "O es gratis.")}</span></b><p>{L("Plus a 48-hour written service guarantee.", "Además, una garantía de servicio escrita de 48 horas.")}</p><Link to={`/service-guarantee${q}`}>{L("See guarantee terms »", "Ver términos de la garantía »")}</Link></div></div>
      </section>

      {/* after you book */}
      <section className="fb-two fb-after" aria-labelledby="fb-after">
        <div>
          <p className="fb-eyebrow">{L("What happens after you book?", "¿Qué pasa después de reservar?")}</p>
          <h2 id="fb-after" className="fb-h">{L("You book.", "Tú reservas.")}<br /><span>{L("We take it", "Nosotros nos")}<br />{L("from there.", "encargamos.")}</span></h2>
          <ol className="fb-steps">
            <li><span className="fb-ic sky"><Calendar aria-hidden="true" /></span><div><b>{L("Customer Care confirms your day.", "Customer Care confirma tu día.")}</b><p>{L("We coordinate your professional and first visit.", "Coordinamos tu Pro y tu primera visita.")}</p></div></li>
            <li><span className="fb-ic sky2"><UserRound aria-hidden="true" /></span><div><b>{L("Meet your Tidy Pro.", "Conoce a tu Pro de Tidy.")}</b><p>{L("Your service is completed with photo reporting.", "Tu servicio se completa con reporte de fotos.")}</p></div></li>
            <li><span className="fb-ic navy"><DollarSign aria-hidden="true" /></span><div><b>{L("Pay after your first visit.", "Pagas después de tu primera visita.")}</b><p>{L("Your ongoing monthly plan follows the confirmed terms.", "Tu plan mensual sigue los términos confirmados.")}</p></div></li>
          </ol>
          <Btn onClick={onStart}>{L("See my price", "Ver mi precio")}</Btn>
        </div>
        <figure className="fb-photo fb-kids">
          <img src={kids} alt={L("A family playing outside", "Una familia jugando afuera")} width={548} height={372} loading="lazy" />
          <figcaption><b>{L("More life.", "Más vida.")}<br /><span>{L("Less chores.", "Menos tareas.")}</span></b><p>{L("Your weekends are yours again.", "Tus fines de semana vuelven a ser tuyos.")}</p></figcaption>
        </figure>
      </section>

      {/* bundle */}
      <section className="fb-bundle" aria-labelledby="fb-bundle">
        <div>
          <p className="fb-eyebrow navy">{L("The Tidy bundle benefit", "El beneficio del bundle Tidy")}</p>
          <h2 id="fb-bundle" className="fb-h">{L("Choose one.", "Elige uno.")}<br /><span>{L("Or bundle.", "O combínalos.")}</span></h2>
          <p className="fb-p">{L("Hold two or more qualifying Tidy services and choose one eligible premium extra every month.", "Ten dos o más servicios Tidy y elige un extra premium elegible cada mes.")}</p>
          <Btn onClick={onStart} dark className="fb-btn-sm">{L("Build my Tidy", "Arma mi Tidy")}</Btn>
        </div>
        <div className="fb-bundle-art" data-tm-merge="home,lawn">
          <div className="fb-tiles">
            <div className="fb-tile light"><b>{L("HOME.", "CASA.")}</b><img src={house} alt="" width={380} height={295} loading="lazy" /></div>
            <span className="fb-plus" aria-hidden="true"><Plus /></span>
            <div className="fb-tile dark"><b>{L("LAWN.", "GRAMA.")}</b><img src={lawnArt} alt="" width={361} height={166} loading="lazy" /></div>
          </div>
          <p className="fb-extra" data-tm-merge-target><Gift aria-hidden="true" />{L("1 free premium extra. Every month.", "1 extra premium gratis. Cada mes.")}</p>
        </div>
      </section>

      <figure className="fb-wide" data-tm-photo="edge"><img src={proLawn} alt={L("A Tidy Pro trimming a lawn", "Un Pro de Tidy cortando la grama")} width={1706} height={922} loading="lazy" /></figure>

      {/* same pro */}
      <section className="fb-team" aria-labelledby="fb-team">
        <div className="fb-team-copy">
          <p className="fb-eyebrow sky">{L("Your home's own team", "El equipo propio de tu hogar")}</p>
          <h2 id="fb-team" className="fb-h light">{L("Your regular Pro.", "Tu Pro habitual.")}<br /><span>{L("Visit after visit.", "Visita tras visita.")}</span></h2>
          <p className="fb-p light">{L("A familiar professional for each service, backed by Tidy Customer Care.", "Un profesional conocido para cada servicio, respaldado por Tidy Customer Care.")}</p>
          <div className="fb-feats">
            <div><ShieldCheck aria-hidden="true" /><b>{L("Background-checked", "Antecedentes verificados")}</b><small>{L("Trained, uniformed Pros", "Pros entrenados y uniformados")}</small></div>
            <div><UserRound aria-hidden="true" /><b>{L("Your regular Tidy Pro", "Tu Pro habitual de Tidy")}</b><small>{L("Per service, visit after visit", "Por servicio, visita tras visita")}</small></div>
            <div><Camera aria-hidden="true" /><b>{L("Photo reports", "Reportes con fotos")}</b><small>{L("After completed visits", "Después de cada visita")}</small></div>
            <div><Lock aria-hidden="true" /><b>{L("$1M liability coverage", "Cobertura de $1M")}</b><small>{L("Licensed & insured", "Con licencia y asegurados")}</small></div>
          </div>
        </div>
        <figure className="fb-team-photo" data-tm-photo="finish"><img src={proClean} alt={L("A Tidy Pro in uniform mopping a living room", "Una Pro de Tidy en uniforme trapeando la sala")} width={1672} height={941} loading="lazy" />
          <figcaption><img src={logo} alt="TIDY®" width={40} height={40} />{L("Your home. In good hands.", "Tu hogar. En buenas manos.")}</figcaption></figure>
      </section>

      {/* reviews + no rush */}
      <section className="fb-two">
        {listing && review ? <div className="fb-card fb-review" aria-live="polite">
          <div className="fb-rv-top"><b>{formatRating(listing.rating)}</b><span className="fb-stars" aria-label={L(`${formatRating(listing.rating)} out of 5 stars`, `${formatRating(listing.rating)} de 5 estrellas`)}>{Array.from({ length: 5 }, (_, i) => <Star key={i} aria-hidden="true" />)}</span><a href={listing.maps_uri} target="_blank" rel="noopener noreferrer">Google</a></div>
          <p className="fb-fine">{L(`${listing.total_count} Google reviews`, `${listing.total_count} reseñas en Google`)}</p>
          <h3>{L("Your neighbors have Tidy.", "Tus vecinos tienen Tidy.")}</h3>
          <blockquote>“{review.text.trim().replace(/\s+/g, " ").slice(0, 150)}{review.text.trim().length > 150 ? "…" : ""}”</blockquote>
          <div className="fb-rv-foot"><div><b>{shortName(review.author ?? "")}</b><small>{L("Published Google review", "Reseña publicada en Google")}</small></div>
            {reviews.length > 1 && <button type="button" onClick={() => setRv(i => (i + 1) % reviews.length)} aria-label={L("Next review", "Siguiente reseña")}><ArrowRight aria-hidden="true" /></button>}</div>
        </div> : <div className="fb-card fb-review"><h3>{L("Your neighbors have Tidy.", "Tus vecinos tienen Tidy.")}</h3></div>}
        <div className="fb-norush fb-angle"><BadgeCheck aria-hidden="true" className="fb-norush-ic" /><h3>{L("Already have help?", "¿Ya tienes ayuda?")}<br /><span>{L("No rush.", "Sin prisa.")}</span></h3><p>{L("Keep your current providers until your first Tidy visit. No need to cancel anything today.", "Mantén a tus proveedores actuales hasta tu primera visita de Tidy. No tienes que cancelar nada hoy.")}</p></div>
      </section>

      {/* included */}
      <section className="fb-card fb-inc" aria-labelledby="fb-inc">
        <p className="fb-eyebrow">{L("What's included", "Qué incluye")}</p>
        <h2 id="fb-inc" className="fb-h">{L("The chores,", "Las tareas,")}<br /><span>{L("handled.", "resueltas.")}</span></h2>
        <div className="fb-tabs" role="tablist">{tabs.map(([k, label]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>)}</div>
        <div className="fb-inc-body" role="tabpanel">
          <div><h3>{cur[2]}</h3><ul>{items.map(x => <li key={x}><Check aria-hidden="true" />{x}</li>)}</ul></div>
          <span className="fb-inc-art"><img src={cur[3]} alt="" width={120} height={90} loading="lazy" /></span>
        </div>
        <Link className="fb-link" to={cur[4] + q}>{L("Full service details »", "Detalles del servicio »")}</Link>
      </section>

      <figure className="fb-wide" data-tm-photo="reflection"><img src={proCar} alt={L("A Tidy Pro washing a car", "Un Pro de Tidy lavando un carro")} width={1706} height={922} loading="lazy" /></figure>

      {/* faq */}
      <section aria-labelledby="fb-faq" id="faq" className="fb-faq-sec">
        <h2 id="fb-faq" className="fb-h fb-inline">{L("Good", "Buenas")} <span>{L("questions.", "preguntas.")}</span></h2>
        <p className="fb-p">{L("Everything you need to know before your first visit.", "Todo lo que necesitas saber antes de tu primera visita.")}</p>
        <div className="fb-card fb-faq">{faqs.map(f => {
          const open = faq === f.id;
          return <div key={f.id} className={open ? "open" : ""}><button type="button" aria-expanded={open} onClick={() => setFaq(open ? null : f.id)}>{lang === "es" ? f.q[1] : f.q[0]}<Plus aria-hidden="true" /></button>{open && <p>{lang === "es" ? f.a![1] : f.a![0]}</p>}</div>;
        })}</div>
        <a className="fb-link" href={`tel:${PHONE_TEL}`}>{L("Talk to Customer Care", "Habla con Customer Care")} · {PHONE_DISPLAY} »</a>
      </section>

      {/* final */}
      <section className="fb-final fb-angle">
        <span className="fb-star yellow" aria-hidden="true">✦</span>
        <div><img src={logo} alt="" width={64} height={64} loading="lazy" /><h2>{L("You could", "Tú podrías")}<br /><span>{L("have Tidy.", "tener Tidy.")}</span></h2></div>
        <div><p>{L("Join your neighborhood's Founding Homes. See your price before you commit.", "Únete a los Hogares Fundadores de tu vecindario. Mira tu precio antes de decidir.")}</p>
          <Btn onClick={onStart}>{L("See my price", "Ver mi precio")}</Btn>
          <p className="fb-fine sky">{L("$0 today · No card · Cancel anytime", "$0 hoy · Sin tarjeta · Cancela cuando quieras")}</p></div>
      </section>
    </div>

    <footer className="fb-footer">
      <div className="fb-foot-in">
        <div>
          <div className="fb-foot-brand"><img src={logo} alt="TIDY®" width={56} height={56} loading="lazy" /><b>{L("More life.", "Más vida.")}<br /><span>{L("Less chores.", "Menos tareas.")}</span></b></div>
          <p>Tidy Home Concierge LLC · Miami, FL<br />Pinecrest · Kendall · Kendall West<br /><a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a> · <a href="mailto:hello@jointidy.co">hello@jointidy.co</a></p>
        </div>
        <div><p className="fb-eyebrow sky">{L("Tidy services", "Servicios Tidy")}</p><ul><li><Link to={`/house-cleaning${q}`}>{L("House cleaning", "Limpieza de casa")}</Link></li><li><Link to={`/lawn-care${q}`}>{L("Lawn care", "Cuidado de grama")}</Link></li><li><Link to={`/car-detailing${q}`}>{L("Car care", "Cuidado del carro")}</Link></li><li><Link to={`/bundle${q}`}>Bundles</Link></li></ul></div>
        <div><p className="fb-eyebrow sky">{L("Help & policies", "Ayuda y políticas")}</p><ul><li><Link to="/dashboard">{L("Customer Center", "Centro de Clientes")}</Link></li><li><Link to={`/terms${q}`}>{L("Terms", "Términos")}</Link> · <Link to={`/privacy${q}`}>{L("Privacy", "Privacidad")}</Link></li><li><Link to={`/service-guarantee${q}`}>{L("Service Guarantee", "Garantía de Servicio")}</Link></li><li><Link to={`/accessibility${q}`}>{L("Accessibility", "Accesibilidad")}</Link></li></ul></div>
      </div>
      <p className="fb-foot-legal">© {new Date().getFullYear()} Tidy Home Concierge LLC · {L("Licensed & insured.", "Con licencia y asegurados.")}</p>
    </footer>
  </div>;
}
