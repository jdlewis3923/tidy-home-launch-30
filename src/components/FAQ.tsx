import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight } from "lucide-react";
import FadeIn from "./FadeIn";
import FaqList, { faqAnswer } from "./FaqList";
import { useLanguage } from "@/contexts/LanguageContext";
import { FAQ_ITEMS } from "@/lib/faq";
import { useServiceScope } from "@/lib/serviceScope";
import { useFoundingHref } from "@/hooks/useFoundingHref";

/** Home page: ten questions, one open at a time, with FAQPage structured data. */
const FAQ = () => {
  const { language, t } = useLanguage();
  const es = language === "es";
  const foundingHref = useFoundingHref();
  const { data: rows = [] } = useServiceScope();
  const schema = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map(item => ({ "@type": "Question", name: item.q[es ? 1 : 0], acceptedAnswer: { "@type": "Answer", text: faqAnswer(item, es, rows) } })).filter(q => q.acceptedAnswer.text),
  };
  return (
    <section id="faq" className="bg-background py-20 px-4">
      <Helmet><script type="application/ld+json">{JSON.stringify(schema)}</script></Helmet>
      <div className="max-w-3xl mx-auto">
        <FadeIn className="text-center mb-10">
          <span className="text-xs uppercase tracking-widest text-primary font-semibold">{es ? "Preguntas frecuentes" : "FAQ"}</span>
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mt-3">{es ? "Preguntas, respondidas" : "Questions, answered"}</h2>
          <p className="mt-3 text-sm text-text-mid">{es ? "Respuestas a lo que más preguntan nuestros Miembros." : "Answers to what Members ask most."}</p>
        </FadeIn>
        <FadeIn>
          <FaqList language={language} className="rounded-xl border bg-card px-5" />
          <div className="mt-8 text-center">
            <Link to={foundingHref} data-testid="faq-see-price" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-gold px-8 text-base font-extrabold text-navy shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/60">
              {es ? "Ver mi precio" : "See my price"}<ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>
        </FadeIn>
      </div>
    </section>
  );
};

export default FAQ;
