/**
 * /founding reservation conversion pieces (Dec 9 2026): what the visitor is paying for, proof, a human to
 * talk to and a one-tap way to keep the price. Display only: wording lives in lib/foundingReserve, inclusions
 * in service_scope, reviews and counts are real or the piece renders nothing.
 */
import "@/styles/founding-conversion.css";
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import tidyLogo from "@/assets/tidy-official-logo-360.webp";
import { adFirstParts } from "@/lib/adFirstScreen";
import { CalendarDays, Camera, Check, Clock3, LockKeyhole, MessageCircle, Phone, Quote, ShieldCheck, Star, UserRoundCheck, Users } from "lucide-react";
import Expander from "@/components/motion/Expander";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { TRUST_BADGES } from "@/lib/brand";
import { openTidyChat } from "@/lib/chatLauncher";
import { track } from "@/lib/foundingTracker";
import StepPhoto from "@/components/founding/StepPhoto";
import { CONTACT, HOLD, INCLUDED_ITEMS, INCLUDED_TITLE, PRICE_FAQ, SECTION, afterHoursLine, careOpen } from "@/lib/foundingReserve";
import type { ReviewExcerpt } from "@/lib/foundingTrust";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import { GROUP_NAME, GROUP_SCOPES, txt, useServiceScope, type ScopeGroup } from "@/lib/serviceScope";

type Lang = "en" | "es";

type Head = { eyebrow: Record<Lang, string>; title: Record<Lang, string> };
function SectionHead({ head, lang }: { head: Head; lang: Lang }) {
  return <header className="fc-head"><p className="founding-eyebrow fc-eyebrow">{head.eyebrow[lang]}</p><h3>{head.title[lang]}</h3></header>;
}

/** Each selected service as one card: a real photo of that service beside its first included items; the first one starts open. */
export function PriceIncluded({ services, lang }: { services: readonly string[]; lang: Lang }) {
  const { data: rows = [] } = useServiceScope();
  const groups = services.filter((s): s is "cleaning" | "lawn" => s === "cleaning" || s === "lawn") as ScopeGroup[];
  const lists = groups.map(g => ({ g, items: rows.filter(r => r.service === GROUP_SCOPES[g][0] && r.section === "included").slice(0, INCLUDED_ITEMS) })).filter(x => x.items.length);
  if (!lists.length) return null;
  return (
    <section className="fc-sec fc-included" data-testid="founding-price-included" aria-label={INCLUDED_TITLE[lang]}>
      <SectionHead head={SECTION.included} lang={lang} />
      {lists.map(({ g, items }, i) => (
        <article key={g} className="fc-inc-card">
          <StepPhoto name={g === "cleaning" ? "cleaning" : "lawn"} sizes="(min-width: 768px) 260px, 92vw" />
          <Expander defaultOpen={i === 0} label={GROUP_NAME[g][lang === "es" ? 1 : 0]} className="fc-included-item" testId={`founding-price-included-${g}`}>
            <ul>{items.map(r => { const [head, ...rest] = txt(r, lang).split(": "); return <li key={r.id}><span className="fc-tick"><Check aria-hidden="true" /></span><p>{rest.length ? <><strong>{head}</strong><small>{rest.join(": ")}</small></> : <strong>{head}</strong>}</p></li>; })}</ul>
          </Expander>
        </article>
      ))}
    </section>
  );
}

const BADGE_ICON = { insured: ShieldCheck, vetted: UserRoundCheck, photo: Camera, guarantee: Clock3, cancel: CalendarDays };
/** "Who comes to your home": the five trust badges as icon rows beside a real photo. */
export function TrustBand({ lang }: { lang: Lang }) {
  return (
    <section className="fc-pros" data-testid="founding-trust-chips" aria-label={SECTION.pros.title[lang]}>
      <div className="fc-pros-copy">
        <SectionHead head={SECTION.pros} lang={lang} />
        <ul>{TRUST_BADGES.map(b => { const Icon = BADGE_ICON[b.key]; return <li key={b.key}><span><Icon aria-hidden="true" /></span>{b.label[lang]}</li>; })}</ul>
      </div>
      <StepPhoto name="pro" sizes="(min-width: 768px) 320px, 92vw" />
    </section>
  );
}

/** Slim real-photo header above the reserve form. */
export function ReserveHeader({ line }: { line: string }) {
  return <div className="fc-rs-strip" data-testid="founding-reserve-header"><StepPhoto name="reserve" sizes="(min-width: 768px) 760px, 92vw" /><p>{line}</p></div>;
}

/** Real founding count for the visitor's ZIP plus the price-lock benefit. */
/** Under the monthly price: real spots left (hidden when unknown) and the rate lock. Nothing once founding is full. */
export function PriceScarcity({ line, lock }: { line: string | null; lock: string }) {
  return <div className="fc-scarcity fc-rate-lock" data-testid="founding-price-scarcity"><LockKeyhole aria-hidden="true" /><p>{line && <strong data-testid="founding-spots-left">{line}</strong>}<span>{lock}</span></p></div>;
}

/** Slim giveaway strip at the top of the funnel (not a modal, no dismiss). */
export function GiveawayBanner({ text, rules, href }: { text: string; rules: string; href: string }) {
  return <p className="fc-giveaway" data-testid="founding-giveaway-banner" role="note"><span>{text}</span> <a href={href} target="_blank" rel="noopener noreferrer">{rules}</a></p>;
}

/** Ad visitors' first screen: same markup the static page shell paints (lib/adFirstScreen), so nothing moves when the page mounts. */
export function AdFirstScreen({ lang, onPick, onOther, onLang, onCall, children }: { lang: Lang; onPick: (zip: string) => void; onOther: () => void; onLang: (lang: Lang) => void; onCall: () => void; children?: ReactNode }) {
  const parts = useMemo(() => { const p = adFirstParts(lang); return { top: p.top.replace("{{logo}}", tidyLogo), bottom: p.bottom }; }, [lang]);
  const click = (e: MouseEvent<HTMLElement>) => {
    const hit = (e.target as HTMLElement).closest<HTMLElement>("[data-ad-zip],[data-ad-other],[data-ad-lang],[data-ad-call]");
    if (!hit) return;
    if (hit.dataset.adZip) onPick(hit.dataset.adZip);
    else if (hit.dataset.adLang) onLang(hit.dataset.adLang as Lang);
    else if ("adOther" in hit.dataset) onOther();
    else onCall();
  };
  return (
    <section className="adv2" data-ad-first data-testid="founding-ad-first-v2" aria-labelledby="adv2-title" onClick={click}>
      <div className="adv2-in">
        <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: parts.top }} />
        <div data-ad-slot>{children}</div>
        <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: parts.bottom }} />
      </div>
    </section>
  );
}

/** One or two real Google reviews, whole and unedited, as quote cards. */
export function PriceReviews({ reviews, lang }: { reviews: ReviewExcerpt[]; lang: Lang }) {
  if (!reviews.length) return null;
  return (
    <section className="fc-sec fc-reviews-sec" data-testid="founding-price-reviews" aria-label={SECTION.reviews.eyebrow[lang]}>
      <SectionHead head={SECTION.reviews} lang={lang} />
      <ul className="fc-reviews">
        {reviews.slice(0, 2).map(r => (
          <li key={r.id}>
            <Quote className="fc-quote-mark" aria-hidden="true" />
            <span className="fc-stars" role="img" aria-label={lang === "es" ? "5 de 5 estrellas" : "5 out of 5 stars"}>{[0, 1, 2, 3, 4].map(n => <Star key={n} aria-hidden="true" />)}</span>
            <q>{r.text}</q>
            <cite><b>{r.name}</b><span>Google</span></cite>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PriceFaq({ lang }: { lang: Lang }) {
  return <section className="fc-sec fc-faq" data-testid="founding-price-faq"><SectionHead head={SECTION.faq} lang={lang} />{PRICE_FAQ.map(f => <Expander key={f.id} label={f.q[lang]} testId={`founding-price-faq-${f.id}`}><p>{f.a[lang]}</p></Expander>)}</section>;
}

/** Re-checks the Customer Care hours every minute so the button swaps at 8 AM and 6 PM Eastern. */
export function useCareOpen() {
  const [open, setOpen] = useState(() => careOpen());
  useEffect(() => { const t = window.setInterval(() => setOpen(careOpen()), 60_000); return () => window.clearInterval(t); }, []);
  return open;
}

/** Mon–Sat 8 AM–6 PM ET: Call plus "or text us". Outside: "Text us — we reply by 8 AM". Both text buttons open the site chat with the reserve context. */
export function CareContact({ lang, step, source, open, onCall }: { lang: Lang; step: string; source: string; open: boolean; onCall?: () => void }) {
  // Deferred one tick: on a reload straight into this step the page sets the tracking context after this mounts.
  useEffect(() => { if (open) return; const id = window.setTimeout(() => track("after_hours_swap_shown", { source }), 0); return () => window.clearTimeout(id); }, [open, source]);
  const text = () => { track("text_tap", { source }); openTidyChat({ kind: "reserve", step }); };
  return (
    <div className="fc-contact" data-testid="founding-care-contact" data-open={open}>
      <p>{CONTACT.questions[lang]}</p>
      {open
        ? <div><a href={`tel:${PHONE_TEL}`} data-testid="founding-care-call" onClick={() => { track("call_tap", { source }); onCall?.(); }}><Phone aria-hidden="true" />{CONTACT.call[lang]} {PHONE_DISPLAY}</a><button type="button" data-testid="founding-care-text" onClick={text}>{CONTACT.orText[lang]}</button></div>
        : <div><button type="button" className="is-primary" data-testid="founding-care-text" onClick={text}><MessageCircle aria-hidden="true" />{afterHoursLine(lang)}</button></div>}
    </div>
  );
}

/** "Hold my price for 7 days": mobile number only and one tap; the server queues the price text (quiet hours respected) and one follow-up. */
export function HoldPrice({ session, zip, services, src, lang, step, total, startOpen = false, idPrefix = "hold", onSaved }: { session: string; zip: string; services: string[]; src?: string; lang: Lang; step: string; total: number; startOpen?: boolean; idPrefix?: string; onSaved?: () => void }) {
  const [open, setOpen] = useState(startOpen);
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "saved" | "error">("idle");
  const digits = phone.replace(/\D/g, "");
  const ok = digits.length === 10 || (digits.length === 11 && digits.startsWith("1"));
  if (state === "saved") return <p className="founding-text-price-done" role="status">{HOLD.done[lang]}</p>;
  if (!open) return <Button variant="link" type="button" className="founding-text-price-toggle" data-testid="founding-hold-toggle" onClick={() => { setOpen(true); track("hold_price_shown", { source: "price_link" }); }}>{HOLD.title[lang]}</Button>;
  return (
    <form className="founding-text-price fc-hold" data-testid="founding-hold-price" noValidate onSubmit={async e => {
      e.preventDefault(); if (!ok || state === "busy") return; setState("busy");
      const { data, error } = await supabase.rpc("founding_text_my_price", { _session: session, _first: "", _phone: digits, _zip: zip, _services: services, _step: `hold_price:${step}`, _src: src || null, _lang: lang, _price_cents: Math.round(total * 100) });
      if (error || !data) { setState("error"); track("text_my_price_failed", { reason: String(error?.message ?? "not saved").slice(0, 80) }); return; }
      void supabase.functions.invoke("price-text-send", { body: { session } });
      track("hold_price_saved", { source: startOpen ? "exit_prompt" : "price_link" }); setState("saved"); onSaved?.();
    }}>
      {!startOpen && <p className="fc-hold-lead">{HOLD.lead[lang]}</p>}
      <div className="fc-hold-field">
        <label htmlFor={`${idPrefix}-phone`} className="text-xs font-semibold">{HOLD.mobile[lang]}</label>
        <input id={`${idPrefix}-phone`} type="tel" inputMode="tel" autoComplete="tel-national" className="founding-text-price-input w-full" value={phone} onChange={e => setPhone(e.target.value)} />
      </div>
      {state === "error" && <p role="alert" className="text-xs text-destructive">{HOLD.error[lang]}</p>}
      <Button type="submit" variant="outline" disabled={!ok || state === "busy"}>{HOLD.title[lang]}</Button>
      <p className="fc-hold-consent">{HOLD.consent[lang]}</p>
    </form>
  );
}
