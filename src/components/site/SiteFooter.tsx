import { Link } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import logo from "@/assets/tidy-official-logo-132.webp";
import "@/styles/site-page.css";

/** The one site footer (home page design, Dec 23 2026), used on every public page. */
export default function SiteFooter() {
  const { language } = useLanguage();
  const es = language === "es";
  const L = (en: string, sp: string) => es ? sp : en;
  const q = es ? "?lang=es" : "";
  const col = (title: string, links: [string, string][]) => <div><p className="hv-eyebrow sky">{title}</p><ul>{links.map(([label, to]) => <li key={to + label}>{to.startsWith("/") ? <Link to={to + (to.includes("#") ? "" : q)}>{label}</Link> : <a href={to}>{label}</a>}</li>)}</ul></div>;
  return <footer className="hv-footer">
    <div className="hv-foot-brand"><img src={logo} alt="TIDY®" width={64} height={64} loading="lazy" /><b>{L("More life.", "Más vida.")}<br /><span>{L("Less chores.", "Menos tareas.")}</span></b></div>
    <p>Tidy Home Concierge LLC · Miami, FL<br />Pinecrest · Kendall · Kendall West<br />33156 · 33183 · 33186<br /><a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a> · <a href="mailto:hello@jointidy.co">hello@jointidy.co</a></p>
    <div className="hv-foot-cols">
      {col(L("Services", "Servicios"), [[L("House cleaning", "Limpieza de casa"), "/house-cleaning"], [L("Lawn care", "Cuidado de grama"), "/lawn-care"], [L("Car care", "Cuidado del carro"), "/car-detailing"], [L("Bundles", "Bundles"), "/bundle"], [L("Referral program", "Programa de referidos"), "/refer"]])}
      {col(L("Company", "Compañía"), [[L("How it works", "Cómo funciona"), "/#how-it-works"], ["FAQ", "/#faq"], [L("Member Guide", "Guía del Miembro"), "/member-guide"], [L("Customer Center", "Centro de Clientes"), "/dashboard"], [L("Join our team", "Únete al equipo"), "/apply"]])}
      {col(L("Legal", "Legal"), [[L("Terms of Service", "Términos de Servicio"), "/terms"], [L("Privacy Policy", "Política de Privacidad"), "/privacy"], [L("Service Guarantee", "Garantía de Servicio"), "/service-guarantee"], [L("Accessibility", "Accesibilidad"), "/accessibility"]])}
    </div>
    <p className="hv-foot-legal">© {new Date().getFullYear()} Tidy Home Concierge LLC · {L("Licensed & Insured", "Con licencia y asegurados")}<br />{L("Offers subject to eligibility and availability.", "Ofertas sujetas a elegibilidad y disponibilidad.")}</p>
  </footer>;
}
