import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import SitePage from "@/components/site/SitePage";
import { useLanguage } from "@/contexts/LanguageContext";

export default function NotFound() {
  const location = useLocation();
  const { language } = useLanguage();
  const es = language === "es";
  useEffect(() => { console.error("404 Error: User attempted to access non-existent route:", location.pathname); }, [location.pathname]);
  return <SitePage seo={{ title: `${es ? "Página no encontrada" : "Page not found"} · Tidy Home Concierge`, description: "Page not found." }}
    hero={{ eyebrow: "TIDY® / 404", a: es ? "Esta página" : "This page", b: es ? "no existe." : "isn't here.", sub: es ? "Tu casa, tu grama y tu carro, sí. Sigue por aquí." : "Your home, lawn and car are. Keep going from here." }}>
    <div className="sp-grid c2">
      <div className="sp-card yellow"><h2>{es ? "Ve tu precio." : "See your price."}</h2><p style={{ marginTop: 8 }}>{es ? "$0 hoy. Sin tarjeta." : "$0 today. No card."}</p><Link className="sp-btn dark" style={{ marginTop: 14 }} to="/founding">{es ? "Ver mi precio" : "See my price"} <ArrowRight aria-hidden /></Link></div>
      <div className="sp-card"><h2>{es ? "Volver al inicio." : "Back to home."}</h2><p style={{ marginTop: 8 }}>{es ? "Todo sobre Tidy en un lugar." : "Everything about Tidy in one place."}</p><Link className="sp-btn ghost" style={{ marginTop: 14 }} to="/">{es ? "Ir al inicio" : "Go home"} <ArrowRight aria-hidden /></Link></div>
    </div>
  </SitePage>;
}
