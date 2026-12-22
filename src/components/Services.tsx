import { Check, X as XIcon, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import cleaningImg from "@/assets/home-cards/card-cleaning-poster.webp";
import cleaningVideo from "@/assets/home-cards/card-cleaning.mp4";
import lawnImg from "@/assets/home-cards/card-lawn.webp";
import carImg from "@/assets/home-cards/card-car.webp";
import "@/styles/home-cards.css";
import FadeIn from "./FadeIn";
import { useLanguage } from "@/contexts/LanguageContext";
import { CUSTOMER_DASHBOARD_ENABLED } from "@/lib/dashboard-config";
import { useServiceGates, type GateService } from "@/hooks/useServiceGates";
import { ScopeSummary } from "@/components/scope/ServiceScope";
import { useServiceScope, txt, type ScopeGroup } from "@/lib/serviceScope";
import WaitlistCapture from "@/components/dashboard/WaitlistCapture";
import { useState } from "react";
import { useCarBooking } from "@/hooks/useCarBooking";
import CarWaitlist from "@/components/CarWaitlist";
import { servicePriceLines, CAR_CHIP, CAR_LATER, UPGRADE } from "@/lib/foundingTrust";
import { useFoundingHref } from "@/hooks/useFoundingHref";
import { usePageOpen } from "@/hooks/usePageOpen";
import { pushEvent } from "@/lib/tracking";

const services = [
  {
    gate: "cleaning" as GateService,
    title: "House Cleaning",
    subtitle: null as string | null,
    badge: null as string | null,
    image: cleaningImg,
    lpHref: "/house-cleaning",
    anchor: "Pairs with lawn care on one membership",
    priceMain: "From $139 a month",
    priceSub: "Biweekly from $256/mo",
    description: "Consistent interior care on a set schedule, by the same Tidy Pro every visit.",
    excludes: ["Deep carpet shampooing", "Window exterior washing", "Garage or attic cleaning"],
    addOns: "Inside oven, inside fridge, interior windows, kitchen cabinets",
    accent: "border-t-primary",
  },
  {
    gate: "lawn" as GateService,
    title: "Lawn Care",
    subtitle: null as string | null,
    badge: null,
    image: lawnImg,
    lpHref: "/lawn-care",
    anchor: "Pairs with cleaning on one membership",
    priceMain: "From $45 a month",
    priceSub: "Biweekly from $82/mo",
    description: "Professional lawn maintenance to keep your Miami home's exterior sharp year-round. No scheduling required, ever.",
    excludes: ["Tree trimming or removal", "Irrigation system repair", "Landscape design or planting"],
    addOns: "Weed removal, leaf & debris cleanup for beds and heavy buildup, bed edge reset",
    accent: "border-t-success",
  },
  {
    gate: "car_care" as GateService,
    title: "Car Care",
    subtitle: "Car Care",
    badge: null,
    image: carImg,
    lpHref: "/car-detailing",
    anchor: "Comes to your driveway · No drop-off needed",
    priceMain: "From $89/mo",
    priceSub: "2 washes a month, inside and out",
    description: "Driveway-ready car care at your door. We come to you — hand wash, interior vacuum, surfaces wiped down.",
    excludes: ["Paint correction", "Engine bay"],
    addOns: "Pet hair removal, interior protect & condition, clay bar & ceramic coat",
    accent: "border-t-violet-500",
  },
];

const Services = () => {
  const { t, language } = useLanguage();
  const { data: scopeRows = [] } = useServiceScope();
  const { live } = useServiceGates();
  const carEnabled = useCarBooking();
  const [carListOpen, setCarListOpen] = useState(false);
  const es = language === 'es';
  const foundingHref = useFoundingHref();
  const isOpen = usePageOpen();
  return (
    <section id="services" className="bg-background py-20 px-4">
      <div className="max-w-6xl mx-auto">
        <FadeIn className="text-center mb-12">
          <span className="text-xs uppercase tracking-widest text-primary font-semibold">{t("What's Included")}</span>
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mt-3">{t("Everything your home needs. One plan.")}</h2>
        </FadeIn>

        <FadeIn className="mb-12" delay={100}>
          <div className="bg-gradient-to-r from-primary/10 to-success/10 border border-primary/20 rounded-xl px-6 py-4 text-center">
            <span className="text-sm font-medium text-foreground" dangerouslySetInnerHTML={{ __html: t("💡 Bundle 2+ services and you pick <strong>one free premium add-on every month</strong> — your choice from our add-on list").replace(/^💡\s*/, "") }} />
          </div>
        </FadeIn>

        <div className="grid md:grid-cols-3 gap-8">
          {services.map((s) => s.gate === 'car_care' && !carEnabled ? (
            <div key={s.title} data-testid="home-car-soon" aria-disabled="true" className="bg-card border rounded-xl overflow-hidden border-t-4 border-t-muted h-full flex flex-col">
              <div className="hc-media relative overflow-hidden"><img data-brand-edit="true" src={s.image} alt={t(s.title)} width={1200} height={675} loading="lazy" decoding="async" className="w-full h-48 object-cover grayscale opacity-60" /></div>
              <div className="p-6 flex-1 flex flex-col">
                <h3 className="text-xl font-bold text-muted-foreground mb-3">{t(s.title)}</h3>
                <div className="mb-4"><span data-testid="home-car-chip" className="bg-muted text-muted-foreground text-xs font-semibold px-3 py-1 rounded-full">{CAR_CHIP[es ? 'es' : 'en']} · {CAR_LATER[es ? 'es' : 'en'].toLowerCase()}</span></div>
                <p className="text-sm text-text-mid mb-4">{es ? 'Car Care: próximamente. Únete a la lista prioritaria y te avisamos primero.' : 'Car Care is coming soon. Join the priority list and you hear first.'}</p>
                <div className="mt-auto pt-4"><button type="button" onClick={() => setCarListOpen(true)} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-deep transition-colors">{es ? 'Unirme a la lista prioritaria' : 'Join the priority list'}<ArrowRight className="w-4 h-4" /></button></div>
              </div>
            </div>
          ) : (
            <div key={s.title} className={`hc-card bg-card border rounded-xl overflow-hidden border-t-4 ${s.accent} h-full flex flex-col hover-lift`}>
              <div className="hc-media relative overflow-hidden">
                {s.gate === "cleaning"
                  ? <video src={cleaningVideo} poster={s.image} autoPlay muted loop playsInline preload="metadata" aria-label={t(s.title)} width={960} height={540} className="w-full h-48 object-cover" />
                  : <img data-brand-edit="true" src={s.image} alt={t(s.title)} width={1200} height={675} loading="lazy" decoding="async" className="w-full h-48 object-cover" />}
                {s.badge && (
                  <span className="absolute top-3 left-3 bg-gold text-gold-foreground text-xs font-semibold px-3 py-1 rounded-full">{t(s.badge)}</span>
                )}
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <h3 className="text-xl font-bold text-foreground mb-1">{t(s.title)}</h3>
                {s.subtitle && <p className="text-sm font-semibold text-muted-foreground mb-1">{t(s.subtitle)}</p>}
                <p className="text-xs italic text-text-light mb-3">{t(s.anchor)}</p>
                {s.gate !== "car_care" ? (() => {
                  const lines = servicePriceLines(s.gate === "lawn" ? "lawn" : "cleaning", es ? "es" : "en");
                  return (
                    <div className="mb-4" data-testid={`home-price-${s.gate}`}>
                      <p className="text-2xl font-extrabold text-foreground leading-none">{lines.from}</p>
                      <p className="mt-1.5 text-sm text-text-mid" data-testid="home-from-detail">{lines.detail}</p>
                      <span data-testid="home-founding-open" className="mt-3 inline-block bg-primary/10 text-primary text-xs font-semibold px-3 py-1 rounded-full">{es ? "Precio fundador abierto" : "Founding pricing open"}</span>
                    </div>
                  );
                })() : (live[s.gate] || carEnabled) ? (
                <div className="mb-4">
                <div className="inline-flex gap-2">
                  <span className="bg-primary/10 text-primary text-xs font-semibold px-3 py-1 rounded-full">{t(s.priceMain)}</span>
                  <span className="bg-muted text-muted-foreground text-xs font-medium px-3 py-1 rounded-full">{t(s.priceSub)}</span>
                </div>
                </div>
                ) : (
                  <div className="mb-4">
                    <span className="bg-muted text-muted-foreground text-xs font-semibold px-3 py-1 rounded-full">
                      {t("Waitlist open — join the list")}
                    </span>
                  </div>
                )}
                <p className="text-sm text-text-mid mb-4">{t(s.description)}</p>

                {/* Included - always shown */}
                {CUSTOMER_DASHBOARD_ENABLED ? (
                  <p className="text-xs font-semibold text-foreground/60 uppercase tracking-wide mb-2">{t("Included")}</p>
                ) : null}
                <div className="mb-4"><ScopeSummary compact group={(s.gate === 'car_care' ? 'car_care' : s.gate) as ScopeGroup} /></div>

                {/* Not Included & Add-ons - only when dashboard ON */}
                {CUSTOMER_DASHBOARD_ENABLED && (
                  <>
                    <p className="text-xs font-semibold text-foreground/60 uppercase tracking-wide mb-2">{t("Not Included")}</p>
                    <ul className="space-y-1.5 mb-4">
                      {(s.gate === 'car_care' ? s.excludes.map(c => t(c)) : scopeRows.filter(row => row.service === s.gate && row.section === 'not_included').slice(0, 3).map(row => txt(row, language))).map((c) => (
                        <li key={c} className="flex items-start gap-2 text-xs text-muted-foreground">
                          <XIcon className="w-3.5 h-3.5 text-muted-foreground/50 flex-shrink-0 mt-0.5" />
                          {c}
                        </li>
                      ))}
                    </ul>

                    <div className="pt-3 border-t">
                      <p className="text-xs text-text-light">
                        <span className="font-semibold text-foreground/70">{t("Add-ons:")}</span> {t(s.addOns)}
                      </p>
                    </div>
                  </>
                )}

                <div className="mt-auto pt-4">
                  {s.gate !== "car_care" ? (
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      <Link to={foundingHref} data-testid={`home-card-cta-${s.gate}`} onClick={() => pushEvent("cta_click", { cta_id: `home_card_${s.gate}`, cta_text: "See my price" })} className="[--btn-px:var(--space-4)] inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-gold px-5 text-sm font-bold text-gold-foreground hover:bg-gold/90 transition-colors">{UPGRADE.cta[es ? "es" : "en"]}<ArrowRight className="w-4 h-4" /></Link>
                      {isOpen(s.lpHref) && <Link to={s.lpHref} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:text-primary-deep transition-colors">{es ? "Planes y detalles" : "Plans and details"}</Link>}
                    </div>
                  ) : (live[s.gate] || carEnabled) ? (
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      <Link to={foundingHref} data-testid="home-card-cta-car_care" onClick={() => pushEvent("cta_click", { cta_id: "home_card_car_care", cta_text: "See my price" })} className="[--btn-px:var(--space-4)] inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-gold px-5 text-sm font-bold text-gold-foreground hover:bg-gold/90 transition-colors">{UPGRADE.cta[es ? "es" : "en"]}<ArrowRight className="w-4 h-4" /></Link>
                      {isOpen(s.lpHref) && <Link to={s.lpHref} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:text-primary-deep transition-colors">{es ? "Planes y detalles" : "Plans and details"}</Link>}
                    </div>
                  ) : (
                    <WaitlistCapture zip="" source={`service_card_${s.gate}`} onReset={() => undefined} />
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        <CarWaitlist open={carListOpen} onOpenChange={setCarListOpen} language={language} page="home" />
      </div>
    </section>
  );
};

export default Services;
