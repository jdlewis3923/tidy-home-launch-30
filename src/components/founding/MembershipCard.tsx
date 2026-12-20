import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Gift, Home, Leaf, CarFront, LockKeyhole, ShieldCheck } from "lucide-react";
import AnimatedNumber from "@/components/motion/AnimatedNumber";
import logo from "@/assets/tidy-official-logo.webp";
import { CARD, cardNumberLine, type CardStep, type Lang } from "@/lib/membershipCard";

/** One service on the card. `detail` and the amounts stay empty until the visitor has chosen them. */
export type CardLine = { service: "cleaning" | "lawn" | "detailing"; name: string; detail?: string; sub?: string; amount?: string };
export type MembershipCardData = {
  lang: Lang; step: CardStep; zip: string; hood?: string | null; cap: number;
  /** Founding terms still open in this ZIP: decides "Founding Member" and the locked-rate seal. */
  founding: boolean;
  lines: CardLine[];
  /** Monthly total in dollars; null until at least one service has a price. */
  total: number | null; per: string;
  /** Replaces the counted total (yearly payment). */
  totalText?: { label: string; value: string };
  visits?: string;
  /** One-service plans: "About $161 per visit · about 2 visits a month", under the total. */
  perVisit?: string;
  /** Bold reassurance under the total on the statement (the "$0 today" line). */
  note?: string;
  /** Free add-on names picked so far, and how many the plan unlocks. */
  perks: string[]; perkCount: number;
  first?: string;
  /** Founding number from the reservation; null until it exists. */
  number: number | null;
};
const ICON = { cleaning: Home, lawn: Leaf, detailing: CarFront };
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/**
 * Sheen follows scroll and, where the browser reports it without a prompt, device tilt.
 * Writes one CSS variable on the element; reduced motion keeps the static state.
 */
function useSheen(ref: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0, tilt = 0;
    const paint = () => { frame = 0; const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight); el.style.setProperty("--sheen", String(Math.min(1, Math.max(0, window.scrollY / max * 2.4 % 1 + tilt)))); };
    const queue = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const onTilt = (e: DeviceOrientationEvent) => { tilt = Math.max(-.35, Math.min(.35, (e.gamma ?? 0) / 90)); queue(); };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("deviceorientation", onTilt, { passive: true });
    paint();
    return () => { window.removeEventListener("scroll", queue); window.removeEventListener("deviceorientation", onTilt); if (frame) cancelAnimationFrame(frame); };
  }, [ref]);
}

function Total({ d }: { d: MembershipCardData }) {
  if (d.totalText) return <p className="tm-total"><small>{d.totalText.label}</small><strong>{d.totalText.value}</strong></p>;
  return <p className="tm-total" data-testid="member-card-total"><small>{CARD.total[d.lang]}</small><strong>{d.total === null ? "—" : <><AnimatedNumber value={d.total} duration={600} format={money} /><i>{d.per}</i></>}</strong></p>;
}

function Front({ d }: { d: MembershipCardData }) {
  return <div className="tm-face tm-front" data-face="front">
    <div className="tm-top"><img src={logo} alt="TIDY®" width={212} height={177} loading="lazy" decoding="async" /><span><b>{d.founding ? CARD.founding[d.lang] : CARD.member[d.lang]}</b><small>{d.hood ?? CARD.brand[d.lang]}</small></span></div>
    <ul className="tm-chips">
      {d.lines.length === 0 && <li className="tm-chip is-empty">{CARD.empty[d.lang]}</li>}
      {d.lines.map(l => { const Icon = ICON[l.service]; return <li key={l.service} className="tm-chip" data-service={l.service}><Icon aria-hidden="true" /><span><b>{l.name}</b>{l.detail && <small key={l.detail}>{l.detail}</small>}</span></li>; })}
    </ul>
    <div className="tm-bottom">
      <p className="tm-holder"><b className={d.first ? "tm-emboss" : "tm-emboss is-blank"} key={d.first ? "name" : "blank"}>{d.first ? d.first.trim() : CARD.yourName[d.lang]}</b><small className={d.number ? "tm-number is-revealed" : "tm-number"} data-testid="member-card-number">{cardNumberLine(d.number, d.cap, d.zip, d.lang)}</small></p>
      <Total d={d} />
    </div>
  </div>;
}

function Back({ d, footer }: { d: MembershipCardData; footer?: ReactNode }) {
  return <div className="tm-face tm-back" data-face="back">
    <div className="tm-back-head"><b>{CARD.statement[d.lang]}</b><small>{d.visits}</small></div>
    <ul className="tm-rows">
      {d.lines.map(l => <li key={l.service}><span><b>{l.name}{l.detail ? ` · ${l.detail.split(" · ")[0]}` : ""}</b>{l.sub && <small>{l.sub}</small>}</span><strong>{l.amount ?? "—"}</strong></li>)}
      {d.perkCount > 0 && <li className="tm-perk" key={d.perks.join("|") || "none"}><span><b><Gift aria-hidden="true" />{CARD.addon[d.lang]}</b><small>{d.perks.length ? d.perks.join(", ") : CARD.addonPick[d.lang]}</small></span><strong>{CARD.included[d.lang]}</strong></li>}
    </ul>
    <Total d={d} />
    {d.perVisit && <p className="tm-per-visit" data-testid="member-card-per-visit">{d.perVisit}</p>}
    {d.note && <p className="tm-note" data-testid="member-card-note">{d.note}</p>}
    <div className="tm-assure">
      {d.founding && <>
        <p className="tm-seal"><LockKeyhole aria-hidden="true" />{CARD.seal[d.lang]}</p>
        {d.step === "price" && <p data-testid="founding-rate-deadline">{CARD.deadline[d.lang]}</p>}
      </>}
      <p><ShieldCheck aria-hidden="true" />{CARD.guarantee[d.lang]}</p>
    </div>
    {footer}
  </div>;
}

/** The card itself. `face` defaults to the statement on the price and reserve steps (real figures only) and the front elsewhere. */
export function MembershipCard({ d, face, className = "", footer }: { d: MembershipCardData; face?: "front" | "back"; className?: string; /** Shown under the statement (the desktop summary carries the reserve button). */ footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useSheen(ref);
  const side = face ?? (d.step === "price" || d.step === "reserve" ? "back" : "front");
  return <div ref={ref} className={`tm-card ${d.step === "done" ? "is-done" : ""} ${className}`} data-testid="member-card" data-side={side}>
    <div className="tm-flip" key={side}>{side === "back" ? <Back d={d} footer={footer} /> : <Front d={d} />}</div>
  </div>;
}

/** Phones: a compact card pinned under the progress bar, collapsed by default; tap to see the whole card. */
export function MembershipCardBar({ d }: { d: MembershipCardData }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    // Never sits over a field: it closes as soon as the visitor scrolls on or starts typing.
    const start = window.scrollY;
    const onScroll = () => { if (Math.abs(window.scrollY - start) > 48) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onFocus = (e: FocusEvent) => { if ((e.target as Element | null)?.matches?.("input, select, textarea")) setOpen(false); };
    window.addEventListener("scroll", onScroll, { passive: true }); window.addEventListener("keydown", onKey); window.addEventListener("focusin", onFocus);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("keydown", onKey); window.removeEventListener("focusin", onFocus); };
  }, [open]);
  return <div className={`tm-bar ${open ? "is-open" : ""}`} data-testid="member-card-bar">
    <button type="button" className="tm-bar-button" aria-expanded={open} aria-controls="tm-bar-panel" aria-label={open ? CARD.close[d.lang] : CARD.open[d.lang]} onClick={() => setOpen(v => !v)}>
      <img src={logo} alt="" width={212} height={177} decoding="async" />
      <span className="tm-bar-copy"><b>{d.founding ? CARD.founding[d.lang] : CARD.member[d.lang]}</b><small>{d.first?.trim() || d.hood || d.zip}</small></span>
      <span className="tm-bar-chips" aria-hidden="true">{d.lines.map(l => { const Icon = ICON[l.service]; return <i key={l.service} data-service={l.service}><Icon /></i>; })}</span>
      <span className="tm-bar-total">{d.totalText ? d.totalText.value : d.total === null ? "—" : <><AnimatedNumber value={d.total} duration={600} format={money} /><i>{d.per}</i></>}</span>
      <ChevronDown aria-hidden="true" />
    </button>
    {open && <><div className="tm-bar-backdrop" onClick={() => setOpen(false)} aria-hidden="true" /><div id="tm-bar-panel" className="tm-bar-panel"><MembershipCard d={d} /></div></>}
  </div>;
}
