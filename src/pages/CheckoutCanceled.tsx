import { Link } from "react-router-dom";
import { ArrowRight, Phone } from "lucide-react";
import SitePage from "@/components/site/SitePage";
import { useLanguage } from "@/contexts/LanguageContext";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";

/** /checkout/canceled — Stripe redirects here when a customer abandons checkout. Always available. */
export default function CheckoutCanceled() {
  const { language } = useLanguage();
  const es = language === "es";
  return <SitePage seo={{ title: "Checkout canceled | Tidy", description: "No charge was made.", noindex: true }}
    hero={{ eyebrow: "TIDY® / CHECKOUT", a: es ? "No se hizo" : "No charge", b: es ? "ningún cobro." : "was made.", sub: es ? "Puedes seguir donde lo dejaste cuando quieras." : "You can pick up where you left off whenever you're ready." }}>
    <div className="sp-grid c2">
      <div className="sp-card yellow"><h2>{es ? "Retoma tu plan." : "Pick up your plan."}</h2><Link className="sp-btn dark" style={{ marginTop: 14 }} to="/dashboard">{es ? "Ir a mi cuenta" : "Go to my account"} <ArrowRight aria-hidden /></Link></div>
      <div className="sp-card navy"><h2>{es ? "¿Preguntas?" : "Questions?"}</h2><p style={{ marginTop: 8 }}>{es ? "Atención al Cliente Tidy, llamada o texto." : "Tidy Customer Care, call or text."}</p><a className="sp-btn" style={{ marginTop: 14 }} href={`tel:${PHONE_TEL}`}><Phone aria-hidden /> {PHONE_DISPLAY}</a></div>
    </div>
  </SitePage>;
}
