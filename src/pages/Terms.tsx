import { useLanguage } from "@/contexts/LanguageContext";
import SitePage from "@/components/site/SitePage";
import LegalDoc from "@/components/site/LegalDoc";
import { LEGAL_UPDATED, TERMS } from "@/lib/legal";

export default function Terms() {
  const { language } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  return <SitePage
    seo={{ title: lang === "es" ? "Términos de Servicio | Tidy Home Concierge" : "Terms of Service | Tidy Home Concierge", description: "Terms of Service for Tidy Home Concierge LLC — house cleaning, lawn care and car care memberships in Miami ZIPs 33156, 33183 and 33186.", canonical: "https://jointidy.co/terms" }}
    hero={{ eyebrow: "TIDY® / LEGAL", a: lang === "es" ? "Términos de" : "Terms of", b: lang === "es" ? "Servicio." : "Service.", sub: lang === "es" ? "Cómo funciona tu membresía Tidy: planes, cobros, visitas, garantías y tus opciones." : "How your Tidy membership works: plans, billing, visits, guarantees and your choices.", meta: LEGAL_UPDATED[lang] }}>
    <LegalDoc sections={TERMS} lang={lang} />
  </SitePage>;
}
