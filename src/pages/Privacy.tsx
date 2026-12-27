import { useLanguage } from "@/contexts/LanguageContext";
import SitePage from "@/components/site/SitePage";
import LegalDoc from "@/components/site/LegalDoc";
import { LEGAL_UPDATED, PRIVACY } from "@/lib/legal";

export default function Privacy() {
  const { language } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  return <SitePage
    seo={{ title: lang === "es" ? "Política de Privacidad | Tidy Home Concierge" : "Privacy Policy | Tidy Home Concierge", description: "How Tidy Home Concierge LLC collects, uses and protects your information, including SMS and payment data.", canonical: "https://jointidy.co/privacy" }}
    hero={{ eyebrow: "TIDY® / LEGAL", a: lang === "es" ? "Política de" : "Privacy", b: lang === "es" ? "Privacidad." : "Policy.", sub: lang === "es" ? "Qué información recopila Tidy, cómo la usa y cómo la protege." : "What Tidy collects, how it's used and how it's protected.", meta: LEGAL_UPDATED[lang] }}>
    <LegalDoc sections={PRIVACY} lang={lang} />
  </SitePage>;
}
