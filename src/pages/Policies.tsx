import { Link } from "react-router-dom";
import TidyLogo from "@/components/TidyLogo";
import SeoHead from "@/components/landing/SeoHead";
import LegalRow from "@/components/trust/LegalRow";
import { useLanguage } from "@/contexts/LanguageContext";
import { ACCESSIBILITY_PAGE, POLICY_PAGE, customerCareLine } from "@/lib/brand";
import { PHONE_TEL } from "@/lib/landing";

/** /service-guarantee (named policy blocks) and /accessibility share one quiet document layout. */
export default function Policies({ page = "policies" }: { page?: "policies" | "accessibility" }) {
  const { language } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  const title = page === "policies" ? POLICY_PAGE.title[lang] : ACCESSIBILITY_PAGE.title[lang];
  return (
    <div className="min-h-screen bg-background">
      <SeoHead
        title={`${title} | Tidy Home Concierge`}
        description={page === "policies" ? POLICY_PAGE.intro[lang] : ACCESSIBILITY_PAGE.p[0][lang]}
        canonical={`https://jointidy.co/${page === "policies" ? "service-guarantee" : "accessibility"}`}
      />
      <main className="mx-auto max-w-3xl px-4 py-16">
        <div className="mb-8 flex items-center gap-4">
          <Link to="/" aria-label="Tidy Home Concierge"><TidyLogo size="sm" /></Link>
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        </div>
        {page === "policies" ? (
          <>
            <p className="mb-8 text-sm text-text-mid">{POLICY_PAGE.intro[lang]}</p>
            <div className="space-y-5">
              {POLICY_PAGE.blocks.map(b => (
                <section key={b.id} id={b.id} className="scroll-mt-24 rounded-xl border border-border bg-card px-6 py-6 shadow-sm">
                  <h2 className="text-lg font-bold text-foreground">{b.h[lang]}</h2>
                  {b.p.map((p, i) => <p key={i} className="mt-3 text-sm leading-relaxed text-foreground/80">{p[lang]}</p>)}
                </section>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-4">{ACCESSIBILITY_PAGE.p.map((p, i) => <p key={i} className="text-sm leading-relaxed text-foreground/80">{p[lang]}</p>)}</div>
        )}
        <p className="mt-8 rounded-xl border border-border bg-card px-5 py-4 text-center text-sm text-text-mid">
          <a href={`tel:${PHONE_TEL}`} className="font-semibold text-primary">{customerCareLine(lang)}</a>
        </p>
        <LegalRow tone="light" className="mt-12" />
      </main>
    </div>
  );
}
