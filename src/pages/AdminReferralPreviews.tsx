import "@/styles/area-utilities.css";
/**
 * /admin/referral-previews — every customer-facing piece of the three switched-off referral changes,
 * rendered with sample data in English and Spanish. Read-only: nothing here sends, saves or records.
 */
import { Link, Navigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import { useFeatureSwitch } from "@/hooks/useFeatureSwitch";
import { PriceScarcity } from "@/components/founding/ReserveConversion";
import NextdoorShareBlock, { RecommendAsk } from "@/components/founding/NextdoorShareBlock";
import { RATE_LOCK, SCARCITY_SWITCH, priceScarcityLine } from "@/lib/foundingReserve";
import { NEXTDOOR_SWITCH, RECOMMEND_SWITCH, recommendSms, type ShareLang } from "@/lib/referralShare";
import { FOUNDING_CAP } from "@/lib/launch";

const CODE = "TIDY-SAMPLE", ZIP = "33156", CLAIMED = 3;
const LANGS: { lang: ShareLang; label: string }[] = [{ lang: "en", label: "English" }, { lang: "es", label: "Español" }];
type Mail = { subject: string; html: string };
type Inventory = {key:string;channel:string;lang:string;active:boolean;live:boolean;hold:string;subject:string;body:string;html:string|null;unfilled:string[]};
type Server = { inventory:Inventory[]; photo:{en:Mail;es:Mail}; journey:{event:string;live:boolean;hold:string;templates:string[]}[]; zaps:{zap_id:string;name:string;events:string[]}[]; en: { confirm: Mail; ask_email: Mail }; es: { confirm: Mail; ask_email: Mail } };

function Phone({ label, children }: { label: string; children: React.ReactNode }) {
  return <figure className="m-0 w-full max-w-[390px]" data-testid="referral-preview-phone">
    <figcaption className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</figcaption>
    <div className="overflow-hidden rounded-2xl border border-border bg-white text-navy">{children}</div>
  </figure>;
}
function Section({ title, switchKey, note, children }: { title: string; switchKey: string; note: string; children: React.ReactNode }) {
  const on = useFeatureSwitch(switchKey);
  return <section className="mt-10" data-testid={`referral-preview-${switchKey}`}>
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="text-lg font-bold text-foreground">{title}</h2>
      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${on ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>{switchKey} · {on ? "ON" : "OFF"}</span>
    </div>
    <p className="mt-1 text-sm text-muted-foreground">{note}</p>
    <div className="mt-4 grid justify-items-center gap-6 md:grid-cols-2">{children}</div>
  </section>;
}
const MailFrame = ({ mail, title }: { mail?: Mail; title: string }) => mail
  ? <><p className="m-0 border-b border-border px-3 py-2 text-xs text-navy"><b>Subject:</b> {mail.subject}</p><iframe title={title} srcDoc={mail.html} sandbox="" className="block h-[760px] w-full border-0" /></>
  : <p className="m-0 p-4 text-sm text-navy">Loading the email…</p>;

export default function AdminReferralPreviews() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const client = useQueryClient();
  const confirmZap = useMutation({mutationFn:async(id:string)=>{const {error}=await supabase.rpc("admin_zap_confirm_off",{_zap_id:id});if(error)throw error;},onSuccess:()=>client.invalidateQueries({queryKey:["referral-previews"]})});
  const q = useQuery({
    queryKey: ["referral-previews"], enabled: !!hasRole, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("referral-previews", { body: {} });
      if (error || !data?.ok) throw new Error(error?.message ?? "preview failed");
      return data as Server;
    },
  });
  if (isLoading) return null;
  if (!hasRole) return <Navigate to="/" replace />;
  return <main className="mx-auto max-w-[880px] px-4 py-8">
    <Link to="/admin/roadmap" className="text-sm text-primary underline">Roadmap switches</Link>
    <h1 className="mt-2 text-2xl font-bold text-foreground">Referral previews</h1>
    <p className="mt-1 text-sm text-muted-foreground">Sample data only (ZIP {ZIP}, {CLAIMED} founding homes claimed, link {CODE}). Nothing on this page sends, saves or records anything. The journey below shows live messages and those waiting on Zapier off.</p>
    <p className="mt-4 rounded border p-4">Contractor referral bonuses are disabled. Pending contractor referrals stay unpaid.</p>
    {confirmZap.isError && <p role="alert">The Zap confirmation could not be saved. Messages remain held; try again.</p>}
    {q.isError && <p className="mt-3 text-sm text-destructive">The email previews could not load. The screen previews below are unaffected.</p>}

    <Section title="1. Price screen line" switchKey={SCARCITY_SWITCH} note={`Under the monthly price on /founding while fewer than 10 founding homes are claimed in the ZIP. From 10 on, the real count shows instead.`}>
      {LANGS.map(({ lang, label }) => <Phone key={lang} label={label}>
        <div className="p-4">
          <p className="m-0 text-center text-xs font-semibold uppercase tracking-wide">{lang === "es" ? "Total mensual" : "Monthly total"}</p>
          <p className="m-0 text-center text-3xl font-extrabold">$221</p>
          <PriceScarcity line={priceScarcityLine({ on: true, claimed: CLAIMED, cap: FOUNDING_CAP, zip: ZIP, lang })} lock={RATE_LOCK[lang]} />
        </div>
      </Phone>)}
    </Section>

    <Section title="2. Share block after reserving" switchKey={NEXTDOOR_SWITCH} note="Top of the reservation confirmation screen, and the same card inside the confirmation email.">
      {LANGS.map(({ lang, label }) => <Phone key={lang} label={`${label} · confirmation screen`}><div className="px-3"><NextdoorShareBlock code={CODE} lang={lang} preview /></div></Phone>)}
      {LANGS.map(({ lang, label }) => <Phone key={lang} label={`${label} · confirmation email`}><MailFrame mail={q.data?.[lang].confirm} title={`Confirmation email ${label}`} /></Phone>)}
    </Section>

    <Section title="3. Recommend ask after a 4–5 star visit" switchKey={RECOMMEND_SWITCH} note="Never after 1–3 stars. The $50 is the existing referral credit when a neighbor joins with the link, never a reward for posting.">
      {LANGS.map(({ lang, label }) => <Phone key={lang} label={`${label} · /rate thank-you screen`}>
        <div className="px-3 py-5 text-center"><h3 className="m-0 text-2xl font-bold">{lang === "es" ? "Gracias — eso ayuda." : "Thanks — that helps."}</h3><RecommendAsk code={CODE} lang={lang} preview /></div>
      </Phone>)}
      {LANGS.map(({ lang, label }) => <Phone key={lang} label={`${label} · text message`}>
        <div className="bg-[#f1f3f5] p-4"><p className="m-0 max-w-[85%] rounded-2xl rounded-bl-sm bg-white p-3 text-[15px] leading-snug" data-testid="referral-preview-sms">{recommendSms(lang, CODE)}</p></div>
      </Phone>)}
      {LANGS.map(({ lang, label }) => <Phone key={lang} label={`${label} · email`}><MailFrame mail={q.data?.[lang].ask_email} title={`Recommend email ${label}`} /></Phone>)}
    </Section>
    <section className="mt-10"><h2 className="text-xl font-bold">Photo report sharing</h2><div className="grid gap-6 md:grid-cols-2">{LANGS.map(({lang,label})=><Phone key={lang} label={label}><MailFrame mail={q.data?.photo?.[lang]} title={`Photo report ${label}`}/></Phone>)}</div></section>
    <section className="mt-10"><h2 className="text-xl font-bold">Journey · no-send inventory</h2><p>Every preview uses sample data. No customer is contacted. Emails cannot run scripts.</p>{q.data?.journey?.map(j=><p key={j.event}><b>{j.event}</b> · {j.live ? "Live" : j.hold || "Retired / direct sender"} · {j.templates.join(", ")}</p>)}</section>
    <section className="mt-10"><h2 className="text-xl font-bold">Waiting on Zapier off</h2>{q.data?.zaps?.map(z=><p key={z.zap_id}><b>{z.zap_id} · {z.name}</b> · {z.events.join(", ")} <button type="button" disabled={confirmZap.isPending} onClick={()=>{if(window.confirm(`Have you switched “${z.name}” OFF in Zapier? This enables eligible future messages only.`))confirmZap.mutate(z.zap_id);}} className="ml-2 rounded border px-3 py-1">Confirm switched off</button></p>)}</section>
    <section className="mt-10"><h2 className="text-xl font-bold">All message previews · EN / ES</h2>{q.data?.inventory?.map(t=><details key={`${t.key}-${t.lang}`} className="my-2 rounded border p-3"><summary>{t.key} · {t.channel} · {t.lang} · {t.active ? t.live ? "Live" : t.hold || "Held" : "Retired"}{t.unfilled.length ? " · Missing placeholders" : ""}</summary>{t.html ? <iframe title={`${t.key} ${t.lang}`} srcDoc={t.html} sandbox="" className="h-[900px] w-full border-0"/>:<p className="whitespace-pre-line">{t.body}</p>}</details>)}</section>
  </main>;
}
