import { Link } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";
import { LEGAL } from "@/lib/brand";

/** The one legal footer row: copyright, licence line, four policy links and the service area. */
export default function LegalRow({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  const { language } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  const q = lang === "es" ? "?lang=es" : "";
  return (
    <div className={`tidy-legal-row is-${tone} ${className}`} data-testid="legal-row">
      <p>{LEGAL.copyright[lang]} <span aria-hidden="true">·</span> {LEGAL.insured[lang]}</p>
      <nav aria-label={lang === "es" ? "Legal" : "Legal"}>
        {LEGAL.links.map(l => <Link key={l.to} to={`${l.to}${q}`}>{l.label[lang]}</Link>)}
      </nav>
      <p className="tidy-legal-serving">{LEGAL.serving[lang]}</p>
    </div>
  );
}
