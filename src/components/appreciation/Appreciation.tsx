import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck } from "lucide-react";
import { useFeatureSwitch } from "@/hooks/useFeatureSwitch";
import { APPR, APPR_V2, APPRECIATION_SWITCH, SENIOR_V2_SWITCH, appreciationOff, appreciationPreview, seniorV2Preview, type AppreciationCategory, type Lang } from "@/lib/appreciation";
import { openTidyChat } from "@/lib/chatLauncher";
// Stand-in photo until the owner approves the appreciation photograph (swap this one import).
import photo1536 from "@/assets/home-v5/family-1536.webp";
import photo900 from "@/assets/home-v5/family-900.webp";
import "@/styles/appreciation.css";

/** Hidden everywhere until the owner launches the appreciation_benefits switch (owner devices: ?appreciation_preview=1). */
export function useAppreciationLive(): boolean {
  const on = useFeatureSwitch(APPRECIATION_SWITCH);
  return on || appreciationPreview();
}

const T = (v: Record<Lang, string>, lang: Lang) => v[lang];

/** Revised senior wording, dark until the owner flips appreciation_senior_v2 (owner devices: ?senior_v2=1). */
export function useSeniorV2(): boolean {
  const on = useFeatureSwitch(SENIOR_V2_SWITCH);
  return on || seniorV2Preview();
}
/** Choice label and confirmation line for the picked category. Military wording is unchanged. */
function choiceLabel(k: AppreciationCategory, lang: Lang, v2: boolean): string {
  return v2 && k === "senior_55" ? T(APPR_V2.senior, lang) : APPR.choices[k][lang];
}
function confirmLine(pick: AppreciationCategory | null, lang: Lang, v2: boolean, family = false): string {
  if (v2 && pick === "senior_55") return family ? T(APPR_V2.confirmFamily, lang) : T(APPR_V2.confirmSenior, lang);
  return T(APPR.attest, lang);
}
/** A family member or caregiver confirms for the 55+ member who lives at the home (owner rule Dec 27 2026). */
function FamilyToggle({ lang, on, set }: { lang: Lang; on: boolean; set: (v: boolean) => void }) {
  return <label className="ap-confirm" data-testid="appreciation-family"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />{T(APPR_V2.family, lang)}</label>;
}

/** Homepage: full-bleed photo with an angled navy band. No cards, no list — one line and one button. */
export function AppreciationBand({ lang, to, onStart }: { lang: Lang; to: string; onStart?: () => void }) {
  const cta = <>{T(APPR.cta, lang)}<ArrowRight aria-hidden="true" /></>;
  return (
    <section className="ap-band" aria-labelledby="ap-head">
      <img className="ap-photo" src={photo1536} srcSet={`${photo900} 900w, ${photo1536} 1536w`} sizes="100vw" alt="" loading="lazy" width={1536} height={1024} />
      <div className="ap-panel">
        <span className="ap-spark" aria-hidden="true">✦</span>
        <p className="ap-label"><b>TIDY®</b> / {T(APPR.label, lang).replace("TIDY® / ", "")}</p>
        <h2 id="ap-head"><span>{T(APPR.head1, lang)}</span><span className="ap-y">{T(APPR.head2, lang)}</span></h2>
        <p className="ap-offer"><b>{T(APPR.offer, lang)}</b></p>
        <p className="ap-who">{T(APPR.who, lang)}</p>
        <p className="ap-line">{T(APPR.line, lang)}</p>
        {onStart ? <button type="button" className="ap-btn" onClick={onStart}>{cta}</button> : <Link className="ap-btn" to={to}>{cta}</Link>}
      </div>
    </section>
  );
}

/** /founding: a slim image-led strip outside the booking steps. */
export function AppreciationStrip({ lang }: { lang: Lang }) {
  return (
    <aside className="ap-strip" aria-label={T(APPR.stripHead, lang)}>
      <img src={photo900} alt="" loading="lazy" width={900} height={600} />
      <div><b>{T(APPR.stripHead, lang)}</b><p>{T(APPR.stripLine, lang)}</p></div>
    </aside>
  );
}

/** Quote: a quiet optional link. Never required to get a quote or book. */
export function AppreciationAsk({ lang, value, onChange, monthly, introCredit, startOpen = false }: {
  lang: Lang; value: AppreciationCategory | null; onChange: (v: AppreciationCategory | null) => void; monthly: number; introCredit: boolean; startOpen?: boolean;
}) {
  // A personal link with ?appr=1 opens the choices; the customer still picks and confirms eligibility themselves.
  const [open, setOpen] = useState(startOpen);
  const [pick, setPick] = useState<AppreciationCategory | null>(value);
  const [ok, setOk] = useState(false);
  const v2 = useSeniorV2();
  const [family, setFamily] = useState(false);
  const ask = v2 ? T(APPR_V2.ask, lang) : T(APPR.ask, lang);
  const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (value) {
    const off = appreciationOff(monthly);
    return (
      <div className="ap-ask ap-on" data-testid="appreciation-line">
        <p className="ap-item"><span><BadgeCheck aria-hidden="true" />{T(APPR.lineItem, lang)}{introCredit ? ` · ${T(APPR.monthTwo, lang)}` : ""}</span><b>−{money(off)}</b></p>
        <p className="ap-item ap-total"><span>{lang === "es" ? "Total mensual" : "Monthly total"}{introCredit ? ` · ${T(APPR.monthTwo, lang).toLowerCase()}` : ""}</span><b>{money(monthly - off)}</b></p>
        <p className="ap-rule">{T(APPR.startRule, lang)} {T(APPR.prepaid, lang)}</p>
        <button type="button" className="ap-link" onClick={() => { onChange(null); setOk(false); }}>{T(APPR.remove, lang)}</button>
      </div>
    );
  }
  return (
    <div className="ap-ask">
      <button type="button" className="ap-link" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="appreciation-ask">{ask}</button>
      {open && (
        <fieldset className="ap-panel-sm">
          <legend className="sr-only">{ask}</legend>
          {(Object.keys(APPR.choices) as AppreciationCategory[]).map((k) => (
            <label key={k}><input type="radio" name="ap-cat" checked={pick === k} onChange={() => { setPick(k); setOk(false); }} />{choiceLabel(k, lang, v2)}</label>
          ))}
          {v2 && pick === "senior_55" && <p className="ap-rule" data-testid="appreciation-helper">{T(APPR_V2.helper, lang)}</p>}
          {v2 && pick === "senior_55" && <FamilyToggle lang={lang} on={family} set={(v) => { setFamily(v); setOk(false); }} />}
          <label className="ap-confirm"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />{confirmLine(pick, lang, v2, family)}</label>
          <p className="ap-rule">{T(APPR.startRule, lang)} {T(APPR.prepaid, lang)}</p>
          <button type="button" className="ap-apply" disabled={!pick || !ok} onClick={() => { if (pick && ok) { onChange(pick); setOpen(false); } }}>{T(APPR.apply, lang)}</button>
        </fieldset>
      )}
    </div>
  );
}

/** Service pages: a different treatment on each page. */
export function AppreciationServiceLine({ lang, variant }: { lang: Lang; variant: "line" | "aqua" | "navy" }) {
  const text = variant === "navy" ? T(APPR.serviceCar, lang) : T(APPR.service, lang);
  return <p className={`ap-svc ap-svc-${variant}`} data-testid="appreciation-service">{variant !== "line" && <BadgeCheck aria-hidden="true" />}{text}</p>;
}

/** Customer Center billing: the savings line for eligible members, or a discreet link to confirm eligibility. */
export function AppreciationBillingCard({ lang, monthlyCents, userId }: { lang: Lang; monthlyCents: number; userId: string }) {
  const [row, setRow] = useState<{ status: string; starts: string | null; stripe_applied_at: string | null } | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<AppreciationCategory | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const v2 = useSeniorV2();
  const [family, setFamily] = useState(false);
  const ask = v2 ? T(APPR_V2.ask, lang) : T(APPR.ask, lang);
  useEffect(() => {
    let live = true;
    void (async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      // member_appreciation is new; typed loosely until the generated types include it.
      const { data } = await (supabase as unknown as { from: (t: string) => any }).from("member_appreciation").select("status,starts,stripe_applied_at").eq("user_id", userId).maybeSingle();
      if (live) setRow(data ?? null);
    })();
    return () => { live = false; };
  }, [userId]);
  if (row === undefined) return null;
  const saving = `$${(Math.round(monthlyCents * 0.1) / 100).toFixed(2)}`;
  const help = v2 ? <button type="button" className="ap-link" onClick={() => openTidyChat({ kind: "appreciation_help" })}>{T(APPR_V2.help, lang)}</button> : null;
  if (row && (row.status === "revoked" || row.status === "not_eligible")) return <div className="ap-card"><b>{T(APPR.card, lang)}</b><p>{T(APPR.cardCare, lang)}</p>{help}</div>;
  if (row && row.status === "review_required" && v2) {
    return <div className="ap-card" data-testid="appreciation-card"><p className="ap-card-h"><BadgeCheck aria-hidden="true" /><b>{T(APPR.card, lang)}</b></p><p className="ap-rule" role="status">{T(APPR_V2.review, lang)}</p>{help}</div>;
  }
  if (row) {
    return (
      <div className="ap-card" data-testid="appreciation-card">
        <p className="ap-card-h"><BadgeCheck aria-hidden="true" /><b>{T(APPR.card, lang)}</b></p>
        <p className="ap-card-sub">{T(APPR.cardSub, lang)}</p>
        <p className="ap-card-row"><span>{T(APPR.cardSaving, lang)}</span><b>{saving}</b></p>
        {v2
          ? <p className="ap-rule">{row.stripe_applied_at ? T(APPR_V2.applied, lang) : row.starts === "month_2" ? T(APPR_V2.scheduled, lang) : T(APPR.cardPending, lang)}</p>
          : !row.stripe_applied_at && <p className="ap-rule">{row.starts === "month_2" ? T(APPR.cardMonthTwo, lang) : T(APPR.cardPending, lang)}</p>}
        {help}
      </div>
    );
  }
  const submit = async () => {
    if (!pick || !ok) return;
    setBusy(true); setMsg("");
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await supabase.functions.invoke("appreciation-attest", { body: { category: pick, confirm: true, lang, family: v2 && pick === "senior_55" && family } });
    setBusy(false);
    if (error || !data?.ok) { setMsg(T(APPR.cardCare, lang)); return; }
    setRow({ status: data.status ?? "attested", starts: data.starts ?? null, stripe_applied_at: data.starts === "month_1" ? new Date().toISOString() : null });
  };
  return (
    <div className="ap-card ap-ask">
      <button type="button" className="ap-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{ask}</button>
      {open && (
        <fieldset className="ap-panel-sm">
          <legend className="sr-only">{ask}</legend>
          <p className="ap-rule">{T(APPR.stripLine, lang)}</p>
          {(Object.keys(APPR.choices) as AppreciationCategory[]).map((k) => (
            <label key={k}><input type="radio" name="ap-bill" checked={pick === k} onChange={() => { setPick(k); setOk(false); }} />{choiceLabel(k, lang, v2)}</label>
          ))}
          {v2 && pick === "senior_55" && <p className="ap-rule">{T(APPR_V2.helper, lang)}</p>}
          {v2 && pick === "senior_55" && <FamilyToggle lang={lang} on={family} set={(v) => { setFamily(v); setOk(false); }} />}
          <label className="ap-confirm"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />{confirmLine(pick, lang, v2, family)}</label>
          <button type="button" className="ap-apply" disabled={!pick || !ok || busy} onClick={submit}>{T(APPR.apply, lang)}</button>
          {msg && <p className="ap-rule" role="status">{msg}</p>}
          {help}
        </fieldset>
      )}
    </div>
  );
}
