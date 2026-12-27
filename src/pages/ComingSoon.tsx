import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ArrowRight, Phone } from "lucide-react";
import { clearFoundingShell } from "@/lib/adFirstShell";
import SitePage from "@/components/site/SitePage";
import { useLanguage } from "@/contexts/LanguageContext";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";

/** Shown for a page switched off for visitors (and unknown paths while the master switch is off). */
export default function ComingSoon() {
  useEffect(() => { document.getElementById("tidy-static-hero")?.remove(); clearFoundingShell(); }, []);
  const { language } = useLanguage();
  const es = language === "es";
  const { pathname } = useLocation();
  return <SitePage seo={{ title: "Tidy Home Concierge — Pinecrest & Kendall home care", description: "House cleaning, lawn care and car care memberships in Pinecrest and Kendall. Now booking.", canonical: `https://jointidy.co${pathname === "/" ? "" : pathname}`, noindex: true }}
    hero={{ eyebrow: "TIDY® / HOME CONCIERGE", a: es ? "Esta página" : "This page", b: es ? "viene pronto." : "is on its way.", sub: es ? "Mientras tanto, tu casa, tu grama y tu carro están a un toque. Ya puedes contratar tu membresía en Pinecrest y Kendall." : "Meanwhile, your home, lawn and car are one tap away. Memberships are now booking in Pinecrest and Kendall." }}>
    <div className="sp-grid c2">
      <div className="sp-card yellow"><h2>{es ? "Ve tu precio." : "See your price."}</h2><p style={{ marginTop: 8 }}>{es ? "$0 hoy. Sin tarjeta. Paga después de tu primera visita." : "$0 today. No card. Pay after your first visit."}</p><Link className="sp-btn dark" style={{ marginTop: 14 }} to="/founding">{es ? "Ver mi precio" : "See my price"} <ArrowRight aria-hidden /></Link></div>
      <div className="sp-card navy"><h2>{es ? "¿Preguntas?" : "Questions?"}</h2><p style={{ marginTop: 8 }}>{es ? "Atención al Cliente Tidy, llamada o texto." : "Tidy Customer Care, call or text."}</p><a className="sp-btn" style={{ marginTop: 14 }} href={`tel:${PHONE_TEL}`}><Phone aria-hidden /> {PHONE_DISPLAY}</a></div>
    </div>
  </SitePage>;
}
