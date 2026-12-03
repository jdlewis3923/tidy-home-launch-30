import { CalendarCheck, ShieldCheck, ClipboardList } from "lucide-react";
import FadeIn from "./FadeIn";
import { Button } from "@/components/ui/button";
import scanPhoto from "@/assets/founding-how-scan-600.webp";
import calendarPhoto from "@/assets/founding-how-calendar-600.webp";
import proPhoto from "@/assets/founding-pro-step-600.webp";
import { useLanguage } from "@/contexts/LanguageContext";
import { pushEvent } from "@/lib/tracking";

interface HowItWorksProps {
  onOpenPopup: () => void;
}

// Three steps carry the weight the hero subhead no longer does.
// Step 3 is the guarantee — it gets the gold treatment.
const steps = [
  {
    num: 1,
    title: "Pick your services and how often",
    desc: "Cleaning, lawn, car care — any one, any two, or all three.",
    icon: ClipboardList,
    photo: scanPhoto,
  },
  {
    num: 2,
    title: "We confirm your day and your Pro",
    desc: "Same person every visit. Background-checked and insured.",
    icon: CalendarCheck,
    photo: calendarPhoto,
  },
  {
    num: 3,
    title: "That's it",
    desc: "Photo-verified every visit. Not right? We come back within 48 hours, free.",
    icon: ShieldCheck,
    photo: proPhoto,
    highlight: true,
  },
];

const HowItWorks = ({ onOpenPopup }: HowItWorksProps) => {
  const { t } = useLanguage();

  return (
    <section id="how-it-works" className="bg-section-alt py-20 px-4">
      <div className="max-w-6xl mx-auto text-left">
        <FadeIn>
          <span className="text-xs uppercase tracking-widest text-primary font-semibold">{t("Simple process")}</span>
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mt-3">{t("Get 5–10 hours back every week")}</h2>
          <p className="text-text-mid mt-4 max-w-xl">{t("Three steps — then your home runs on autopilot.")}</p>
        </FadeIn>

        <div className="tidy-how-grid mt-12 grid md:grid-cols-3 gap-8 relative">
          <div className="tidy-how-connector" />

          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <FadeIn key={s.num} delay={i * 70} className="relative flex flex-col items-start text-left">
                <div
                  className={`${
                    s.highlight ? "" : ""
                  } w-full h-full`}
                >
                  <div className="tidy-how-photo mb-6">
                    <img src={s.photo} alt="" width={600} height={448} loading="lazy" />
                    <span className="tidy-how-number">{s.num}</span>
                    <Icon className="tidy-how-icon" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-bold text-foreground mb-1.5">{t(s.title)}</h3>
                  <p className={`text-sm ${s.highlight ? "text-foreground font-medium" : "text-text-mid"} max-w-xs`}>
                    {t(s.desc)}
                  </p>
                  {s.highlight && (
                    <span className="mt-4 inline-flex items-center rounded-full border border-gold/50 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold-foreground">
                      {t("Our 48-hour guarantee")}
                    </span>
                  )}
                </div>
              </FadeIn>
            );
          })}
        </div>

        <FadeIn delay={500}>
          <Button id="cta-how-it-works" data-track="cta_how_it_works" onClick={() => { pushEvent("cta_click", { cta_id: "how_it_works", cta_text: "See your price — 60 seconds" }); onOpenPopup(); }} className="mt-12 font-semibold px-8 py-3.5 h-auto text-base">
            {t("See your price — 60 seconds →")}
          </Button>
        </FadeIn>
      </div>
    </section>
  );
};

export default HowItWorks;
