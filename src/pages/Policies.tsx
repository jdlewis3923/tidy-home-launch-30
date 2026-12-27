import { ShieldCheck, RefreshCw, BadgeCheck, Accessibility, Phone } from "lucide-react";
import SitePage from "@/components/site/SitePage";
import { useLanguage } from "@/contexts/LanguageContext";
import { ACCESSIBILITY_PAGE, POLICY_PAGE, customerCareLine } from "@/lib/brand";
import { PHONE_TEL } from "@/lib/landing";

const ICONS = [ShieldCheck, RefreshCw, BadgeCheck];

/** /service-guarantee (named policy blocks) and /accessibility, in the site design. */
export default function Policies({ page = "policies" }: { page?: "policies" | "accessibility" }) {
  const { language } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  const policies = page === "policies";
  const care = <div className="sp-card navy sp-center">
    <div className="sp-icon" style={{ margin: "0 auto 12px" }}><Phone aria-hidden /></div>
    <h3>{lang === "es" ? "Atención al Cliente Tidy" : "Tidy Customer Care"}</h3>
    <a className="sp-btn" href={`tel:${PHONE_TEL}`}>{customerCareLine(lang)}</a>
  </div>;
  return <SitePage
    seo={{ title: `${policies ? POLICY_PAGE.title[lang] : ACCESSIBILITY_PAGE.title[lang]} | Tidy Home Concierge`, description: policies ? POLICY_PAGE.intro[lang] : ACCESSIBILITY_PAGE.p[0][lang], canonical: `https://jointidy.co/${policies ? "service-guarantee" : "accessibility"}` }}
    hero={policies
      ? { eyebrow: "TIDY® / " + (lang === "es" ? "GARANTÍA" : "GUARANTEE"), a: lang === "es" ? "Respaldamos" : "We stand behind", b: lang === "es" ? "cada visita." : "every visit.", sub: POLICY_PAGE.intro[lang] }
      : { eyebrow: "TIDY® / " + (lang === "es" ? "ACCESIBILIDAD" : "ACCESSIBILITY"), a: lang === "es" ? "Hecho para" : "Built for", b: lang === "es" ? "todos." : "everyone.", sub: ACCESSIBILITY_PAGE.p[0][lang] }}>
    {policies ? <div className="sp-grid">
      {POLICY_PAGE.blocks.map((b, i) => { const Icon = ICONS[i % ICONS.length]; return <section key={b.id} id={b.id} className={`sp-card sp-sec${i === 0 ? " navy" : ""}`}>
        <div className="sp-icon"><Icon aria-hidden /></div>
        <h2>{b.h[lang]}</h2>
        {b.p.map((p, k) => <p key={k} style={{ marginTop: 10 }}>{p[lang]}</p>)}
      </section>; })}
      {care}
    </div> : <div className="sp-grid c2">
      <section className="sp-card"><div className="sp-icon"><Accessibility aria-hidden /></div>{ACCESSIBILITY_PAGE.p.map((p, i) => <p key={i} style={{ marginTop: i ? 10 : 0 }}>{p[lang]}</p>)}</section>
      {care}
    </div>}
  </SitePage>;
}
