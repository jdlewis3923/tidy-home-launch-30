import TidyLogo from "./TidyLogo";
import { Link } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageOpen } from "@/hooks/usePageOpen";
import LegalRow from "@/components/trust/LegalRow";
import { useCarBooking } from "@/hooks/useCarBooking";
import { CUSTOMER_CARE } from "@/lib/brand";
import { Instagram, Facebook, Mail, MapPin, ArrowUpRight, Phone } from "lucide-react";

const ZIPS = [
  { code: "33156", area: "Pinecrest" },
  { code: "33183", area: "Kendall" },
  { code: "33186", area: "Kendall West" },
];

const Footer = () => {
  const { t, language } = useLanguage();
  // Links to switched-off pages are hidden so the footer never dead-ends.
  const isOpen = usePageOpen();
  const carEnabled = useCarBooking();

  return (
    <footer className="relative bg-navy-deep text-primary-foreground overflow-hidden">
      {/* Ambient brand glows */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-40 -left-32 h-[420px] w-[420px] rounded-full opacity-25 blur-3xl"
             style={{ background: "radial-gradient(circle, hsl(var(--primary)/0.6), transparent 60%)" }} />
        <div className="absolute -bottom-32 -right-32 h-[360px] w-[360px] rounded-full opacity-20 blur-3xl"
             style={{ background: "radial-gradient(circle, hsl(var(--gold)/0.55), transparent 60%)" }} />
      </div>

      {/* Top hairline accent */}
      <div className="relative h-px w-full bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-10">
        {/* TOP: brand + columns */}
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12">
          {/* Brand block */}
          <div className="lg:col-span-5">
            <TidyLogo size="md" withBackground />
            <p className="mt-5 text-primary-foreground/65 text-sm leading-relaxed max-w-md">
              {language === "es" ? "Limpieza del Hogar y Cuidado de la Grama en una sola membresía. Servimos Pinecrest, Kendall y Kendall West." : "House Cleaning and Lawn Care on one Membership. Serving Pinecrest, Kendall and Kendall West."}
            </p>

            {/* Service-area chips */}
            <div className="mt-5 flex flex-wrap gap-2">
              {ZIPS.map((z) => (
                <span
                  key={z.code}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/10 px-3 py-1 text-xs text-primary-foreground/70"
                >
                  <MapPin className="h-3 w-3 text-gold" />
                  <span className="font-semibold text-primary-foreground/85">{z.code}</span>
                  <span className="text-primary-foreground/45">· {t(z.area)}</span>
                </span>
              ))}
            </div>

            {/* Contact */}
            <div className="mt-6 space-y-1.5 text-sm">
              <a
                href="mailto:hello@jointidy.co"
                className="inline-flex items-center gap-2 text-primary-foreground/70 hover:text-gold transition"
              >
                <Mail className="h-4 w-4" /> hello@jointidy.co
              </a>
              <a
                href="tel:+17868291141"
                className="flex items-center gap-2 text-primary-foreground/70 hover:text-gold transition"
              >
                <Phone className="h-4 w-4" /> {CUSTOMER_CARE.name[language === "es" ? "es" : "en"]} · (786) 829-1141 · {CUSTOMER_CARE.tail[language === "es" ? "es" : "en"]}
              </a>
              <a
                href="https://jointidy.co"
                className="flex items-center gap-2 text-primary-foreground/70 hover:text-gold transition"
              >
                <ArrowUpRight className="h-4 w-4" /> jointidy.co
              </a>
              <p className="text-primary-foreground/45 text-xs pt-1">{t("Miami, Florida")}</p>
            </div>

            {/* Social */}
            <div className="mt-6 flex gap-2 items-center">
              <a
                href="https://instagram.com/jointidy"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Tidy on Instagram"
                className="h-9 w-9 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-primary-foreground/70 hover:text-gold hover:border-gold/40 hover:bg-white/[0.1] transition"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href="https://www.facebook.com/profile.php?id=1070497002814326"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Tidy on Facebook"
                className="h-9 w-9 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-primary-foreground/70 hover:text-gold hover:border-gold/40 hover:bg-white/[0.1] transition"
              >
                <Facebook className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Services column */}
          <div className="lg:col-span-3">
            <h4 className="text-[11px] font-bold tracking-[0.16em] uppercase text-gold/90 mb-5">
              {t("Services")}
            </h4>
            <ul className="space-y-3 text-sm text-primary-foreground/60">
              {isOpen("/house-cleaning") && <li><Link to="/house-cleaning" className="hover:text-primary-foreground transition-colors">{t("House Cleaning")}</Link></li>}
              {isOpen("/lawn-care") && <li><Link to="/lawn-care" className="hover:text-primary-foreground transition-colors">{t("Lawn Care")}</Link></li>}
              {isOpen("/bundle") && <li><Link to="/bundle" className="hover:text-primary-foreground transition-colors">{language === "es" ? "Combo de servicios" : "Bundle"}</Link></li>}
              <li data-testid="footer-car">{isOpen("/car-detailing")
                ? <Link to="/car-detailing" className="hover:text-primary-foreground transition-colors">{t("Car Care")}{!carEnabled && <span className="text-primary-foreground/40"> · {language === "es" ? "próximamente" : "coming soon"}</span>}</Link>
                : <span className="text-primary-foreground/40">{t("Car Care")} · {language === "es" ? "próximamente" : "coming soon"}</span>}</li>
              <li><Link to="/refer" className="hover:text-primary-foreground transition-colors">{t("Referral Program")}</Link></li>
            </ul>
          </div>

          {/* Company column */}
          <div className="lg:col-span-4">
            <h4 className="text-[11px] font-bold tracking-[0.16em] uppercase text-gold/90 mb-5">
              {t("Company")}
            </h4>
            <ul className="space-y-3 text-sm text-primary-foreground/60">
              <li><a href="#how-it-works" className="hover:text-primary-foreground transition-colors">{t("How It Works")}</a></li>
              <li><a href="#faq" className="hover:text-primary-foreground transition-colors">{t("FAQ")}</a></li>
              <li className="text-primary-foreground/45">{t("Service Areas")}: {t("Kendall & Pinecrest")}</li>
              <li><Link to="/terms" className="hover:text-primary-foreground transition-colors">{t("Terms of Service")}</Link></li>
              <li><Link to="/privacy" className="hover:text-primary-foreground transition-colors">{t("Privacy Policy")}</Link></li>
              <li><Link to="/service-guarantee" className="hover:text-primary-foreground transition-colors">{language === "es" ? "Garantía de Servicio" : "Service Guarantee"}</Link></li>
              <li><Link to="/accessibility" className="hover:text-primary-foreground transition-colors">{language === "es" ? "Accesibilidad" : "Accessibility"}</Link></li>
              <li><a href="mailto:hello@jointidy.co" className="hover:text-primary-foreground transition-colors">{CUSTOMER_CARE.name[language === "es" ? "es" : "en"]}</a></li>
              <li>
                <Link
                  to="/apply"
                  className="group inline-flex items-center gap-1.5 text-gold/90 hover:text-gold font-semibold transition"
                >
                  {t("Join our team")}
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom rule */}
        <div className="mt-14 pt-6 border-t border-white/[0.08]">

          <LegalRow tone="dark" />
        </div>
      </div>
    </footer>
  );
};

export default Footer;
