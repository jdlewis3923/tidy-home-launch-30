import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Gift, Lock, MapPin, Phone, Plus, ShieldCheck, UserRound, CalendarDays } from "lucide-react";
import logo from "@/assets/tidy-official-logo-132.webp";
import Wordmark from "@/components/brand/Wordmark";
import house from "@/assets/founding-v5/house.webp";
import lawn from "@/assets/founding-v5/lawn.webp";
import car from "@/assets/founding-v5/car.webp";
import "@/styles/founding-v5.css";

/**
 * Founding "See my price" flow, v5 (owner's design pack, Dec 23 2026).
 * Presentation only: every number, step change and submission comes from the
 * Founding page's own state, quote lines and handlers.
 */
export type Lang = "en" | "es";
export type FvSvc = "cleaning" | "lawn" | "detailing";
export const FV_ART: Record<FvSvc, string> = { cleaning: house, lawn, detailing: car };
const AREAS = [["33156", "Pinecrest"], ["33183", "Kendall"], ["33186", "Kendall West"]] as const;
const L = (lang: Lang, en: string, es: string) => lang === "es" ? es : en;

export function FvHeader({ lang, onQuestions, onLang }: { lang: Lang; onQuestions: () => void; onLang: () => void }) {
  return <header className="fv-header"><div className="fv-head-inner">
    <Link to="/" className="fv-logo" aria-label="Tidy Home Concierge"><img src={logo} alt="TIDY®" width={52} height={52} /><Wordmark tagOnly className="fv-wordmark" /></Link>
    <div className="fv-head-actions">
      <button type="button" onClick={onQuestions} data-testid="fv-questions"><Phone aria-hidden="true" />{L(lang, "Questions?", "¿Preguntas?")}</button>
      <button type="button" onClick={onLang} aria-label={L(lang, "Ver en español", "View in English")}>{lang === "es" ? "EN" : "ES"}</button>
    </div>
  </div></header>;
}

export function FvProgress({ lang, current, furthest, onSelect }: { lang: Lang; current: number; furthest: number; onSelect: (i: number) => void }) {
  const labels = lang === "es" ? ["ZIP", "Servicios", "Tamaño", "Precio", "Contratar"] : ["ZIP", "Services", "Size", "Price", "Book"];
  return <nav className="fv-progress" aria-label={L(lang, "Steps", "Pasos")}>
    {labels.map((label, i) => <button key={label} type="button" className={i < current ? "done" : i === current ? "current" : ""} aria-current={i === current ? "step" : undefined} disabled={i > furthest || i === current} onClick={() => onSelect(i)}>
      <i aria-hidden="true" /><span>{label}</span>
    </button>)}
  </nav>;
}

export function FvSubbar({ lang, zip, hood, onBack, onZip }: { lang: Lang; zip: string; hood?: string | null; onBack: () => void; onZip: () => void }) {
  return <div className="fv-subbar">
    <button type="button" className="fv-back" onClick={onBack}><ArrowLeft aria-hidden="true" />{L(lang, "Back", "Atrás")}</button>
    <button type="button" className="fv-zip-pill" onClick={onZip} aria-label={L(lang, `ZIP ${zip}. Change ZIP`, `ZIP ${zip}. Cambiar ZIP`)}><MapPin aria-hidden="true" />{zip}{hood ? ` · ${hood}` : ""}</button>
  </div>;
}

export function FvTitle({ a, b, sub }: { a: string; b: string; sub?: ReactNode }) {
  return <div className="fv-heading"><h2>{a}<br /><span className="fv-emph">{b}</span></h2>{sub && <p>{sub}</p>}</div>;
}

export function FvTrust({ lang }: { lang: Lang }) {
  return <p className="fv-trustline"><span><ShieldCheck aria-hidden="true" />{L(lang, "Your regular Tidy Pro", "Tu Pro habitual de Tidy")}</span><span><Lock aria-hidden="true" />{L(lang, "$0 today. No card.", "$0 hoy. Sin tarjeta.")}</span></p>;
}

export function FvFooter({ lang }: { lang: Lang }) {
  const q = lang === "es" ? "?lang=es" : "";
  return <footer className="fv-footer">
    <span className="fv-foot-brand"><img src={logo} alt="" width={28} height={28} />TIDY HOME CONCIERGE LLC · MIAMI, FL</span>
    <span className="fv-foot-links"><Link to={`/terms${q}`}>{L(lang, "Terms", "Términos")}</Link>·<Link to={`/privacy${q}`}>{L(lang, "Privacy", "Privacidad")}</Link>·<Link to={`/service-guarantee${q}`}>{L(lang, "Service Guarantee", "Garantía de Servicio")}</Link></span>
  </footer>;
}

type ShellWindow = { __tidyShellZip?: string };

/** Step 1: prices and the ZIP, usable at first paint. */
export function FvZip({ lang, prices, carEnabled, served, onZip, onOutside, outsideForm }: {
  lang: Lang; prices: { cleaning: number; lawn: number; car: number }; carEnabled: boolean; served: readonly string[];
  onZip: (zip: string, source: "typed" | "chip") => void; onOutside: (zip: string) => void; outsideForm: ReactNode;
}) {
  const [zip, setZip] = useState(() => (typeof window === "undefined" ? "" : (window as unknown as ShellWindow).__tidyShellZip ?? ""));
  const [bad, setBad] = useState(false);
  const [outside, setOutside] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{5}$/.test(zip)) { setBad(true); input.current?.focus(); return; }
    setBad(false);
    if (served.includes(zip)) { setOutside(false); onZip(zip, "typed"); } else { setOutside(true); onOutside(zip); }
  };
  const from = (n: number) => L(lang, `From $${n}/mo`, `Desde $${n}/mes`);
  return <div className="fv-screen fv-zip" data-testid="founding-v5-zip">
    <section className="fv-tile fv-angle fv-hero">
      <span className="fv-star" aria-hidden="true">✦</span>
      <p className="fv-eyebrow">{L(lang, "Your home's own team", "El equipo propio de tu hogar")}</p>
      <h1>{L(lang, "Your home.", "Tu hogar.")}<br /><span className="fv-sky">{L(lang, "Your", "Tu")}</span> <span className="fv-yellow">{L(lang, "price.", "precio.")}</span></h1>
      <p>{L(lang, "Choose the chores you already get done. One monthly membership.", "Elige las tareas que quieres resolver. Una sola membresía mensual.")}</p>
    </section>
    <div className="fv-minis" aria-label={L(lang, "Starting prices", "Precios desde")}>
      <div className="fv-mini"><img src={house} alt="" width={380} height={295} /><b>{L(lang, "HOME.", "CASA.")}</b><span>{from(prices.cleaning)}</span></div>
      <div className="fv-mini"><img src={lawn} alt="" width={361} height={166} /><b>{L(lang, "LAWN.", "GRAMA.")}</b><span>{from(prices.lawn)}</span></div>
      <div className="fv-mini"><img src={car} alt="" width={378} height={232} /><b>{L(lang, "CAR.", "CARRO.")}</b><span>{from(prices.car)}</span>{!carEnabled && <em>{L(lang, "Coming soon", "Próximamente")}</em>}</div>
    </div>
    <section className="fv-panel">
      <h2>{L(lang, "Let's start with your ZIP.", "Empecemos con tu ZIP.")}</h2>
      <p className="fv-muted">{L(lang, "Check availability and see your price. No sign-up needed.", "Revisa disponibilidad y mira tu precio. Sin registrarte.")}</p>
      <form className="fv-zip-row" onSubmit={submit} noValidate>
        <input ref={input} id="fv-zip" className="fv-field" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder={L(lang, "Your ZIP", "Tu ZIP")} aria-label={L(lang, "Your ZIP code", "Tu código postal")} aria-invalid={bad || undefined} value={zip}
          onChange={e => { setZip(e.target.value.replace(/\D/g, "").slice(0, 5)); setBad(false); setOutside(false); }} />
        <button type="submit" className="fv-btn" data-testid="fv-zip-submit">{L(lang, "See my price", "Ver mi precio")}<ArrowRight aria-hidden="true" /></button>
      </form>
      {bad && <p className="fv-error" role="alert">{L(lang, "Enter your 5-digit ZIP code.", "Escribe tu código postal de 5 dígitos.")}</p>}
      {outside && <div className="fv-outside" aria-live="polite">{outsideForm}</div>}
      <p className="fv-zip-label">{L(lang, "Or tap your area", "O toca tu zona")}</p>
      <div className="fv-zip-choices" role="group" aria-label={L(lang, "Areas we serve", "Zonas que servimos")}>
        {AREAS.map(([z, area]) => <button key={z} type="button" className="fv-zip-choice" aria-label={`${z} ${area}`} data-testid={`fv-zip-${z}`} onClick={() => onZip(z, "chip")}><b>{z}</b>{area}</button>)}
      </div>
    </section>
    <FvTrust lang={lang} />
  </div>;
}

export type FvCard = { svc: FvSvc; on: boolean; from: number; line: string; soon?: boolean };

/** Step 2: three tonal service cards. */
export function FvServices({ lang, cards, onToggle, onSoon, count, nudged, hint, onSeePrice, onCustomize }: {
  lang: Lang; cards: FvCard[]; onToggle: (svc: FvSvc, on: boolean) => void; onSoon: () => void; count: number; nudged: boolean; hint: string;
  onSeePrice: () => void; onCustomize: () => void;
}) {
  const names: Record<FvSvc, [string, string]> = lang === "es"
    ? { cleaning: ["Limpieza de casa", "CASA."], lawn: ["Cuidado de grama", "GRAMA."], detailing: ["Cuidado del carro", "CARRO."] }
    : { cleaning: ["Home cleaning", "HOME."], lawn: ["Lawn care", "LAWN."], detailing: ["Car care", "CAR."] };
  return <div className="fv-services-wrap">
    <div className={`fv-services${nudged ? " is-nudged" : ""}`}>
      {cards.map(c => {
        const cls = `fv-svc fv-svc-${c.svc}${c.on ? " is-selected" : ""}`;
        const inner = <>
          <span className="fv-eyebrow">{names[c.svc][0]}</span>
          <span className="fv-big">{names[c.svc][1]}</span>
          <span className="fv-price">{L(lang, `From $${c.from}/mo`, `Desde $${c.from}/mes`)}</span>
          <small>{c.line}</small>
          <img src={FV_ART[c.svc]} alt="" width={380} height={260} />
        </>;
        if (c.soon) return <button key={c.svc} type="button" className={cls} data-testid="founding-car-soon" onClick={onSoon}>{inner}<em className="fv-tag">{L(lang, "Coming soon", "Próximamente")}</em></button>;
        return <button key={c.svc} type="button" className={cls} aria-pressed={c.on} data-testid={`founding-service-${c.svc}`} data-service={c.svc} onClick={() => onToggle(c.svc, !c.on)}>
          {inner}<span className="fv-mark" aria-hidden="true" data-testid={`founding-service-state-${c.svc}`}>{c.on ? <Check /> : <Plus />}</span>
        </button>;
      })}
    </div>
    <div className={`fv-bundle${count >= 2 ? " is-unlocked" : ""}`} aria-live="polite" data-tm-unlock={count >= 3 ? "on3" : count >= 2 ? "on2" : "off"}>
      <Gift aria-hidden="true" />
      <div>{count >= 2
        ? <><b>{count >= 3 ? L(lang, "Unlocked: two free extras every month.", "Desbloqueado: dos extras gratis cada mes.") : L(lang, "Unlocked: one free extra every month.", "Desbloqueado: un extra gratis cada mes.")}</b><p>{L(lang, "Pick it on your price.", "Elígelo en tu precio.")}</p></>
        : <><b>{L(lang, "Two services. One free extra.", "Dos servicios. Un extra gratis.")}</b><p>{L(lang, "One eligible premium add-on each month.", "Un complemento premium elegible cada mes.")}</p></>}</div>
    </div>
    {hint && <p className="fv-hint" role="status" data-testid="founding-service-hint">{hint}</p>}
    <button type="button" className="fv-btn" data-testid="founding-see-price" aria-disabled={!count} onClick={onSeePrice}>{L(lang, "See my price", "Ver mi precio")}<ArrowRight aria-hidden="true" /></button>
    <button type="button" className="fv-ghost" data-testid="fv-customize" onClick={onCustomize}>{L(lang, "Customize size & frequency", "Ajustar tamaño y frecuencia")}</button>
    <p className="fv-small">{L(lang, "Quick quote uses monthly base sizes. Edit before booking.", "La cotización rápida usa tamaños base mensuales. Puedes editar antes de reservar.")}</p>
  </div>;
}

export type FvLine = { svc: FvSvc; name: string; detail?: string; amount: string };

/** Step 4: the quote tile, $0 today and the first charge. */
export function FvQuote({ lang, founding, totalText, perText, fromLabel, lines, onEdit, credit, firstMonth, totalPlain, ready, onBook, ctaText, guarantee }: {
  lang: Lang; founding: boolean; totalText: string; perText: string; fromLabel?: string; lines: FvLine[]; onEdit: () => void;
  credit?: { label: string; amount: string } | null; firstMonth?: string | null; totalPlain: string | null; ready: boolean; onBook: () => void; ctaText: string; guarantee: ReactNode;
}) {
  return <div className="fv-quote-block" data-testid="founding-v5-quote">
    <section className="fv-tile fv-angle fv-quote">
      <span className="fv-star" aria-hidden="true">✦</span>
      <p className="fv-eyebrow">{founding ? L(lang, "Your founding membership", "Tu membresía fundadora") : L(lang, "Your membership", "Tu membresía")}</p>
      {fromLabel && <p className="fv-from">{fromLabel}</p>}
      <p className="fv-total" data-testid="founding-v5-total"><span className="fv-num" data-tm-price>{totalText}</span><span>{perText}</span></p>
      {founding && <span className="fv-pill">{L(lang, "Founding rate locked", "Tarifa fundadora asegurada")}</span>}
      <div className="fv-rule" />
      {lines.map(l => <div key={l.svc} className="fv-lineitem"><span className="fv-li"><img src={FV_ART[l.svc]} alt="" width={45} height={34} /><span><b>{l.name}</b>{l.detail && <small>{l.detail}</small>}</span></span><b data-tm-price>{l.amount}</b></div>)}
      <button type="button" className="fv-edit" onClick={onEdit}>{L(lang, "Edit plan", "Editar plan")}</button>
    </section>
    <section className="fv-today fv-pop">
      <strong>$0</strong>
      <div><h3>{L(lang, "Due today.", "A pagar hoy.")}</h3><p>{L(lang, "No card. Pay after your first visit.", "Sin tarjeta. Pagas después de tu primera visita.")}</p></div>
    </section>
    {totalPlain && <section className="fv-first-charge">
      <div className="fv-lineitem"><span>{L(lang, "Monthly membership", "Membresía mensual")}</span><b>{totalPlain}</b></div>
      {credit && <div className="fv-lineitem fv-discount"><span>{credit.label}</span><b>{credit.amount}</b></div>}
      {credit && firstMonth && <div className="fv-lineitem fv-strong"><span>{L(lang, "First month, after credit", "Primer mes, con crédito")}</span><b>{firstMonth}</b></div>}
      <p className="fv-small">{L(lang, `Charged after your first visit. Then ${totalPlain}/mo on the same date each month.`, `Se cobra después de tu primera visita. Luego ${totalPlain}/mes en la misma fecha cada mes.`)}</p>
    </section>}
    <button type="button" className="fv-btn fv-book" data-testid="founding-reserve-cta" disabled={!ready} onClick={onBook}>{ctaText}<ArrowRight aria-hidden="true" /></button>
    <p className="fv-small fv-center">{L(lang, "Cancel anytime. No contracts.", "Cancela cuando quieras. Sin contratos.")} · <button type="button" className="fv-inline" onClick={onEdit}>{L(lang, "Edit plan", "Editar plan")}</button></p>
    <section className="fv-guarantee"><ShieldCheck aria-hidden="true" /><div>{guarantee}</div></section>
  </div>;
}

export function FvBookSummary({ lang, total, per, detail, fromLabel, credit, firstMonth }: { lang: Lang; total: string; per: string; detail: string; fromLabel?: string; credit?: { label: string; amount: string } | null; firstMonth?: string | null }) {
  return <section className="fv-book-summary fv-angle" data-testid="founding-v5-book-summary">
    <div><p className="fv-eyebrow">{L(lang, "Your plan", "Tu plan")}</p><b>{fromLabel ? <small className="fv-from-inline">{fromLabel} </small> : null}{total}<small>{per}</small></b><p>{detail}</p>
      {credit && <p className="fv-bs-credit" data-testid="founding-v5-book-credit"><span>{credit.label}</span> <b>{credit.amount}</b></p>}
      {credit && firstMonth && <p className="fv-bs-first" data-testid="founding-v5-book-first"><span>{L(lang, "First month, after credit", "Primer mes, con crédito")}</span> <b>{firstMonth}</b></p>}
    </div>
    <div className="fv-right"><p className="fv-eyebrow">{L(lang, "Due today", "A pagar hoy")}</p><b>$0</b><p>{L(lang, "No card required", "Sin tarjeta")}</p></div>
  </section>;
}

const CONFETTI = ["#FFCA0A", "#83D1F5", "#FFFFFF", "#1268BF", "#C6EBFA"];
/** After the server saved the booking: one celebratory moment, then the real facts. */
export function FvWelcome({ lang, first, plan, total, foundingNumber, zip, founding, notes, steps, extras, ctaTo, accountCard }: {
  lang: Lang; first?: string; plan: string; total: string | null; foundingNumber: number | null; zip: string; founding: boolean;
  notes: ReactNode; steps: { title: string; body: string }[]; extras?: ReactNode; ctaTo: string; accountCard?: ReactNode;
}) {
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try { if (sessionStorage.getItem("tidy.fv5.welcomed")) return; sessionStorage.setItem("tidy.fv5.welcomed", "1"); } catch { /* show once this load */ }
    setBurst(true); const t = window.setTimeout(() => setBurst(false), 1300); return () => window.clearTimeout(t);
  }, []);
  return <div className="fv-screen fv-welcome tm-welcome" role="status" data-testid="founding-v5-welcome">
    <section className="fv-tile fv-angle fv-celebrate">
      {burst && <div className="fv-confetti" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ ["--x" as string]: `${(i * 37) % 100}%`, ["--c" as string]: CONFETTI[i % CONFETTI.length], ["--d" as string]: `${(i % 6) * 40}ms`, ["--w" as string]: `${6 + (i % 3) * 2}px`, ["--h" as string]: `${9 + (i % 4) * 2}px` }} />)}</div>}
      <span className="fv-star fv-star-yellow" aria-hidden="true">✦</span>
      <img className="fv-welcome-logo" src={logo} alt="TIDY®" width={72} height={72} />
      <span className="fv-stamp tm-welcome-ring"><Check aria-hidden="true" />{L(lang, "Booking received", "Solicitud recibida")}</span>
      <h1>{L(lang, "You have", "Ya tienes")}<br /><span className="fv-emph fv-sky">Tidy.</span></h1>
      <p>{first ? L(lang, `Welcome home, ${first}. More life. Less chores.`, `Bienvenido a casa, ${first}. Más vida. Menos tareas.`) : L(lang, "Welcome home. More life. Less chores.", "Bienvenido a casa. Más vida. Menos tareas.")}</p>
    </section>
    <section className="fv-membercard">
      <div><p className="fv-eyebrow">{founding ? (foundingNumber ? L(lang, `Founding Home Nº ${foundingNumber} · ${zip}`, `Hogar Fundador Nº ${foundingNumber} · ${zip}`) : L(lang, "Your founding membership", "Tu membresía fundadora")) : L(lang, "Your membership", "Tu membresía")}</p>
        <h3>{L(lang, "Your home.", "Tu hogar.")}<br /><span className="fv-blue">{L(lang, "Handled.", "En buenas manos.")}</span></h3>
        <p>{plan}{total ? ` · ${total}` : ""}</p></div>
      <img src={house} alt="" width={87} height={65} />
    </section>
    {notes}
    <section className="fv-nextsteps tm-welcome-next">
      <h3>{L(lang, "What happens next.", "Qué sigue.")}</h3>
      {steps.map((s, i) => <div key={i} className="fv-nextline" style={{ ["--tm-i" as string]: i + 1 }}><span className="fv-n">{i === 0 ? <Check aria-hidden="true" /> : i === 1 ? <UserRound aria-hidden="true" /> : <CalendarDays aria-hidden="true" />}</span><div><b>{s.title}</b><p>{s.body}</p></div></div>)}
    </section>
    {accountCard ?? <Link to={ctaTo} className="fv-btn" data-testid="fv-open-center">{L(lang, "Open my Customer Center", "Abrir mi Centro de Clientes")}<ArrowRight aria-hidden="true" /></Link>}
    <p className="fv-small fv-center">{L(lang, "No appointment is confirmed yet. $0 charged today.", "Todavía no hay cita confirmada. $0 cobrado hoy.")}</p>
    {extras}
  </div>;
}
