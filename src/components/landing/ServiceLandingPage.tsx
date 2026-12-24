import ServiceExtrasStrip from "./ServiceExtrasStrip";
import { ScopeSummary } from "@/components/scope/ServiceScope";
import { groupsFor, GROUP_SCOPES, SCOPE_HEADLINE, useServiceScope, txt } from "@/lib/serviceScope";
import { Link } from "react-router-dom";
import { Check, Sparkles, ShieldCheck, BadgeCheck, Camera, Clock3, Star, UserRound } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SeoHead, { SeoService } from "@/components/landing/SeoHead";
import LandingFaq, { FaqItem } from "@/components/landing/LandingFaq";
import Reveal from "@/components/landing/Reveal";
import StickyBookBar from "@/components/landing/StickyBookBar";

import HowItWorksStrip from "@/components/landing/HowItWorksStrip";
import SavingsCallout from "@/components/landing/SavingsCallout";
import NeighborhoodTrust from "@/components/landing/NeighborhoodTrust";
import SectionDecor from "@/components/landing/SectionDecor";
import LandingTicker from "@/components/landing/LandingTicker";
import LpFinalCta from "@/components/landing/LpFinalCta";
import { SERVICE_AREA_TRUST } from "@/lib/landing";
import { startsLine, carVisitsLine } from "@/lib/launch";
import { useLaunchConfig } from "@/hooks/useLaunchConfig";
import { pushEvent, trackSelectPlan, useViewPricingObserver } from "@/lib/tracking";
import { track } from "@/lib/track";
import { PrimaryCtaProvider, usePrimaryCta } from "@/hooks/usePrimaryCta";
import { useLanguage } from "@/contexts/LanguageContext";
import CleaningPriceMenu from '@/components/CleaningPriceMenu';
import DeepCleanCard from '@/components/DeepCleanCard';
import FullDetailCard from '@/components/FullDetailCard';
import { HelpCompare, AfterReserve, ConciergeLine, ReviewExcerptRow, BrandTrustBar } from "@/components/trust/SiteTrust";
import { lazy, Suspense, useEffect, useState } from "react";
import { motionV2 } from "@/lib/motion-gate";
// Staged service-page redesign (owner boards, Dec 23 2026): preview only until approved; publishing makes it the default.
const ServicePageV2 = lazy(() => import("@/components/landing/ServicePageV2"));
import CarWaitlist, { CarWaitlistForm } from "@/components/CarWaitlist";
import { carPriorityConfig, CAR_PRICING_LATER, CAR_PRICING_LATER_SUB } from "@/lib/carPriority";
import { FIRST_VISITS_LINE, CAR_CHIP, CAR_LATER, fromPriceDetail } from "@/lib/foundingTrust";
import { useCarBooking } from "@/hooks/useCarBooking";
import "@/styles/founding-flow.css";
import "@/styles/service-flow.css";
import cloudA from "@/assets/founding-objects/cloud-a.webp";
import cloudB from "@/assets/founding-objects/cloud-b.webp";
import teamHouse from "@/assets/founding-objects/team-house.webp";
import teamLawn from "@/assets/founding-objects/team-lawn.webp";
import teamCar from "@/assets/founding-objects/team-car.webp";

const HERO_WORD = {
  "house-cleaning": { en: "Home", es: "Hogar" },
  "lawn-care": { en: "Lawn", es: "Grama" },
  "car-detailing": { en: "Car", es: "Carro" },
} as const;
const TEAM_PHOTO = { "house-cleaning": teamHouse, "lawn-care": teamLawn, "car-detailing": teamCar } as const;

export interface PlanTier {
  name: string;
  price: string;
  cadence: string;
  description: string;
  planSlug: string;
  highlighted?: boolean;
  /**
   * When true the price is the entry (size-1) price and the card renders
   * "From $X" — required on every cadence-priced card so a size-2 homeowner is
   * never shown a number they don't actually owe.
   */
  isFromPrice?: boolean;
  /** Size qualifier shown under the price, e.g. "size 1 home — see sizes below". */
  sizeNote?: string;
  /** Visits and per-visit figure under the monthly bill, e.g. "2 visits a month · $174 a visit". */
  visitNote?: string;

  /** Numeric monthly price, used for select_plan / begin_checkout analytics. */
  priceValue?: number;
  /** Size this card is priced at, used for analytics. */
  size?: 1 | 2 | 3;
  /** Cadence for analytics; falls back to planSlug. */
  cadenceKey?: "monthly" | "biweekly" | "weekly";
}


export interface TrustCard {
  title: string;
  body: string;
}

export interface ServiceLandingConfig {
  serviceSlug: "house-cleaning" | "lawn-care" | "car-detailing";
  /** matches dashboard ServiceType, used for /signup?service= */
  signupServiceParam: "cleaning" | "lawn" | "detailing";
  eyebrow: string;
  h1: string;
  subhead: string;
  /** Optional intent-confirmation line shown directly under the subhead. */
  intentConfirm?: string;
  /** Optional system-bridge line: e.g. "Tidy isn't just cleaning — it's a system for your entire home." */
  systemBridge?: string;
  /** Optional CTA label override per page (e.g. "Book your cleaning"). */
  ctaPrimaryLabel?: string;
  /** Optional secondary plan-CTA label tying to the system (e.g. "Start your plan"). */
  ctaPlanLabel?: string;
  priceAnchor: string;
  /** Compact label for the sticky bar e.g. "House Cleaning · from $139/mo". */
  stickyLabel: string;
  /** Single line above the plans grid; wrap the price segment in **double asterisks**. */
  savingsCallout: string;
  heroImage: string;
  /** WebP variant of heroImage, emitted as the preferred <source>. */
  heroImageWebp?: string;
  /** Optional mobile-only hero image (used under 640px only). */
  heroImageMobile?: string;
  heroImageMobileWebp?: string;
  /** Intrinsic pixel size of heroImage — prevents layout shift. */
  heroDimensions?: [number, number];
  /** Intrinsic pixel size of heroImageMobile. */
  heroMobileDimensions?: [number, number];
  heroAlt: string;
  /** Phone-only looping hero video (muted) and its first frame. Desktop keeps the full-size photo. */
  heroVideoMobile?: string;
  heroVideoPosterMobile?: string;
  /** Desktop hero video — 4K only (3840 wide), never upscaled — and its first frame. */
  heroVideoDesktop?: string;
  heroVideoPosterDesktop?: string;
  /** Share image for link previews when the hero is a webp or video. */
  ogImage?: string;
  plans: PlanTier[];
  included: string[];
  /** Optional line listing paid add-ons, shown under the included list. */
  addOnsNote?: string;
  /**
   * Size-surcharge line. Per service — a cleaning page must never mention lawn
   * or vehicle surcharges.
   */
  surchargeNote?: string;
  trustCards: TrustCard[];
  faqs: FaqItem[];
  bundleCta: {
    title: string;
    body: string;
    /** Comma-separated dashboard service slugs to preselect on /signup */
    targetServices: string;
  };
  seo: {
    title: string;
    description: string;
    canonical: string;
    priceRange: string;
    /** Service + Offer JSON-LD carrying the three real size prices. */
    service?: SeoService;
  };

}

interface Props {
  config: ServiceLandingConfig;
  /** Car Care while booking is off: every button opens the priority list. */
  onPriorityList?: () => void;
}

/**
 * Outer wrapper — mounts the PrimaryCtaProvider so every CTA inside (hero,
 * plan cards, sticky bar, bundle cross-sell, final CTA, navbar) routes
 * through the same launch-toggle-aware handler.
 */
const CAR_JOIN = "Join the priority list";
const ServiceLandingPage = ({ config }: Props) => {
  const { language } = useLanguage();
  const carSoon = !useCarBooking() && config.serviceSlug === "car-detailing";
  const [listOpen, setListOpen] = useState(false);
  const open = () => setListOpen(true);
  // No booking on Car Care until its switch is on: same page, every button joins the priority list.
  const shown = carSoon ? { ...carPriorityConfig(config), ctaPrimaryLabel: CAR_JOIN, ctaPlanLabel: CAR_JOIN } : config;
  return (
    <PrimaryCtaProvider intercept={carSoon ? open : undefined}>
      {motionV2() ? <Suspense fallback={<div className="min-h-screen" />}><ServicePageV2 config={shown} onPriorityList={carSoon ? open : undefined} /></Suspense> : <ServiceLandingPageInner config={shown} onPriorityList={carSoon ? open : undefined} />}
      {carSoon && <CarWaitlist open={listOpen} onOpenChange={setListOpen} language={language} page="car" />}
    </PrimaryCtaProvider>
  );
};

const ServiceLandingPageInner = ({ config, onPriorityList }: Props) => {
  const { getCtaProps, openPopup, popupMode } = usePrimaryCta();
  const { t, language } = useLanguage();
  const launchCfg = useLaunchConfig();
  const scope = useServiceScope();
  const lang = language === "es" ? "es" : "en";
  // Cleaning and lawn are the core services; Car Care is a priority list while its switch is off.
  const lead = config.serviceSlug === "lawn-care" ? "lawn" : config.serviceSlug === "house-cleaning" ? "cleaning" : null;
  const carLater = !useCarBooking() && !lead;
  const services = GROUP_SCOPES[groupsFor([config.signupServiceParam])[0]];
  const includedRows = (scope.data ?? []).filter(row => services.includes(row.service) && row.section === "included" && row.service !== "cleaning_deep_clean" && row.service !== "car_detail").filter((row, i, all) => all.findIndex(r => txt(r, "en") === txt(row, "en")) === i);
  // One line per add-on: the quarterly list repeats the same add-ons, and Deep Clean items have their own card.
  const addonRows = (scope.data ?? []).filter(row => services.includes(row.service) && row.section === "add_on" && row.service !== "cleaning_deep_clean" && !row.group_en).filter((row, i, all) => all.findIndex(r => txt(r, "en") === txt(row, "en")) === i);
  const includedText = includedRows.map(row => txt(row, language)).join(" ");
  const faqs = config.faqs.map(item => ({q: t(item.q), a: item.q.startsWith("What's actually included") ? includedText : t(item.a)}));
  // Fires view_pricing once per pageview when the plan cards scroll into view.
  const pricingRef = useViewPricingObserver({ service: config.signupServiceParam });



  const ctaForPlan = (planSlug: string | undefined, where: string) => {
    const base = getCtaProps({
      trackingId: `lp_${config.serviceSlug}_${where}`,
      ctaText: config.ctaPrimaryLabel ?? "Book my Tidy",
      service: config.signupServiceParam,
      plan: planSlug,
      trackingMeta: {
        service: config.signupServiceParam,
        plan: planSlug ?? "",
      },
    });

    // Normalize the surface to one of the 4 locations Google Ads cares about.
    const location: "hero" | "plans" | "sticky_bar" | "final_banner" = where.startsWith("plan_")
      ? "plans"
      : where === "final" || where === "final_banner"
        ? "final_banner"
        : where === "sticky_bar"
          ? "sticky_bar"
          : "hero";

    // Wrap the existing onClick so we ALSO emit the Google Ads conversion event.
    const onClick = (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
      track("book_cta_click", {
        service: config.serviceSlug,
        plan: planSlug,
        location,
      });
      base.onClick(e);
    };
    return { to: base.to, onClick };
  };

  // Navbar's primary CTA slot — same target as the hero CTA.
  const handleNavCta = () => {
    pushEvent("cta_click", {
      cta_id: `lp_${config.serviceSlug}_nav`,
      cta_text: config.ctaPrimaryLabel ?? "Book my Tidy",
      service: config.signupServiceParam,
    });
    track("book_cta_click", {
      service: config.serviceSlug,
      location: "hero",
    });
    if (onPriorityList) {
      onPriorityList();
    } else if (popupMode) {
      openPopup();
    } else {
      window.location.href = ctaForPlan(undefined, "nav").to;
    }
  };

  const heroCta = ctaForPlan(undefined, "hero");
  // Phones get the phone cut, desktop the 4K file; each screen downloads only its own.
  const [heroMode, setHeroMode] = useState<"phone" | "desktop" | "still">("still");
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const phone = window.matchMedia("(max-width: 767px)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setHeroMode(still.matches ? "still" : phone.matches ? "phone" : "desktop");
    update();
    phone.addEventListener?.("change", update);
    return () => phone.removeEventListener?.("change", update);
  }, []);

  return (
    <div className="art sf min-h-screen bg-background flex flex-col">
      <SeoHead
        {...config.seo}
        title={t(config.seo.title)}
        description={t(config.seo.description)}
        ogImage={config.ogImage ?? config.heroImage}
        /* Built from the same array the FAQ section renders — cannot drift. */
        faqs={faqs}
        breadcrumb={[
          { name: "Home", url: "https://jointidy.co/" },
          { name: t(config.eyebrow), url: config.seo.canonical },
        ]}
      />
      <Navbar onOpenPopup={handleNavCta} ctaLabel={onPriorityList ? config.ctaPrimaryLabel : undefined} />
      <StickyBookBar
        label={t(config.stickyLabel)}
        surface={`lp_${config.serviceSlug}`}
        service={config.signupServiceParam}
        ctaLabel={config.ctaPrimaryLabel}
      />

      {/* HERO — the video plays behind a fixed word; phones get the square phone cut, desktop the 4K file */}
      <section className="sh" data-testid="service-hero">
        <div className="sh-media">
          {heroMode === "phone" && config.heroVideoMobile ? (
            <video key="phone" className="sh-video" src={config.heroVideoMobile} poster={config.heroVideoPosterMobile} autoPlay muted loop playsInline preload="auto" aria-label={config.heroAlt} />
          ) : heroMode === "desktop" && config.heroVideoDesktop ? (
            <video key="desktop" className="sh-video" src={config.heroVideoDesktop} poster={config.heroVideoPosterDesktop} autoPlay muted loop playsInline preload="auto" aria-label={config.heroAlt} />
          ) : (
            <picture>
              {config.heroVideoPosterMobile ? <source media="(max-width: 767px)" srcSet={config.heroVideoPosterMobile} /> : config.heroImageMobile && (
                <>
                  {config.heroImageMobileWebp && <source media="(max-width: 767px)" srcSet={config.heroImageMobileWebp} type="image/webp" />}
                  <source media="(max-width: 767px)" srcSet={config.heroImageMobile} />
                </>
              )}
              {config.heroImageWebp && <source srcSet={config.heroImageWebp} type="image/webp" />}
              <img data-brand-edit="true" src={config.heroImage} alt={config.heroAlt} className="sh-img"
                width={config.heroDimensions?.[0] ?? 1600} height={config.heroDimensions?.[1] ?? 900}
                loading="eager" fetchPriority="high" decoding="async" />
            </picture>
          )}
          <div className="sh-fade" aria-hidden="true" />
          <p className="sh-word" aria-hidden="true">{HERO_WORD[config.serviceSlug][lang]}</p>
        </div>

        <div className="sh-body">
          <div className="sh-inner">
            <h1 className="sr-only">{t(config.h1)}</h1>
            <div className="sh-left">
              {carLater && <span data-testid="service-car-chip" className="sh-chip">{CAR_CHIP[lang]} · {CAR_LATER[lang].toLowerCase()}</span>}
              <p className="sh-sub">{t(config.subhead)}</p>
              {carLater ? <p className="sh-price" data-testid="car-pricing-later">{CAR_PRICING_LATER[lang]}</p> : <p className="sh-price">
                {t("From")} <strong>{config.priceAnchor.replace(/^From\s*/i, "").replace(/(?:\s+a month|\/mo)$/i, "")}</strong>
                <span>{lang === "es" ? "/mes" : "/mo"}</span>
              </p>}
              {lead && <p className="sh-detail" data-testid="service-from-detail">{fromPriceDetail(lead, lang)}</p>}
            </div>
            <div className="sh-right">
              <Link to={heroCta.to} onClick={heroCta.onClick} className="sh-cta cta-press">
                {t(config.ctaPrimaryLabel ?? "Book my Tidy")} <span aria-hidden="true">→</span>
              </Link>
              <p className="sh-fine">{lang === "es" ? "$0 hoy. Sin tarjeta. Sin cuenta." : "$0 today. No card. No account."}<br />Pinecrest · Kendall · Kendall West</p>
            </div>
          </div>
        </div>

        <div className="sh-trust">
          <div><ShieldCheck /><strong>{lang === "es" ? "Pros con verificación de antecedentes" : "Background-checked Tidy Pros"}</strong></div>
          <div><UserRound /><strong>{lang === "es" ? "El mismo Tidy Pro en cada visita" : "Same Tidy Pro every visit"}</strong></div>
          <div><Clock3 /><strong>{lang === "es" ? "Garantía de 48 horas" : "48-hour guarantee"}</strong></div>
        </div>
      </section>
      {/* MAKE IT YOURS — published extras for this service + the bundle benefit, below the first-screen CTA */}
      {!carLater && <ServiceExtrasStrip service={config.signupServiceParam} lang={lang} />}
      {/* SYSTEM BRIDGE — confirms intent then expands into Tidy's full-home system */}
      {config.systemBridge && (
        <section className="bg-section-alt border-y border-border/60 py-6 px-4">
          <p className="max-w-3xl mx-auto text-center text-sm md:text-base text-foreground/85 font-medium">
            {t(config.systemBridge)}
          </p>
        </section>
      )}

      {/* INFINITE TICKER (mirrors homepage energy) */}
      <LandingTicker />

      {/* YOUR PRO — the same uniformed Pro, every visit */}
      <section className="sf-pro" data-testid="service-pro-band">
        <Reveal className="sf-pro-inner">
          <figure className="sf-pro-photo" data-tm-photo={({ "house-cleaning": "finish", "lawn-care": "edge", "car-detailing": "reflection" } as Record<string, string>)[config.serviceSlug] ?? "finish"}><img src={TEAM_PHOTO[config.serviceSlug]} alt={lang === "es" ? "Un Tidy Pro con uniforme" : "A uniformed Tidy Pro"} width={720} height={900} loading="lazy" decoding="async" /></figure>
          <div className="sf-pro-copy">
            <p className="sf-kick">{lang === "es" ? "TU TIDY PRO" : "YOUR TIDY PRO"}</p>
            <h2 className="sf-pro-h">{lang === "es" ? <>El mismo Pro.<br /><span>En cada visita.</span></> : <>Same Pro.<br /><span>Every visit.</span></>}</h2>
            <ul className="sf-pro-points" data-tm-icon>
              <li><span><ShieldCheck /></span>{lang === "es" ? "Uniformado, asegurado y con verificación de antecedentes." : "Uniformed, insured and background-checked."}</li>
              <li><span><Star /></span>{lang === "es" ? "Conoce tu hogar y cómo te gusta." : "Knows your home and how you like it."}</li>
              <li><span><Camera /></span>{lang === "es" ? "Un reporte con fotos después de cada visita." : "A photo report after every visit."}</li>
            </ul>
          </div>
        </Reveal>
      </section>

      {/* WHAT'S INCLUDED — read from service_scope */}
      {(["cleaning", "lawn", "detailing"] as string[]).includes(config.signupServiceParam) && (
        <section className="bg-background pt-16 px-4" data-testid="service-scope">
          <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-5 md:p-6">
            <ScopeSummary compact group={groupsFor([config.signupServiceParam])[0]} />
          </div>
        </section>
      )}

      {/* PLANS — Car Care on the priority list shows no prices, only the form. */}
      {carLater ? <section className="bg-background py-20 px-4" data-testid="car-priority-section">
        <div className="mx-auto max-w-md text-center">
          <span className="text-xs uppercase tracking-widest text-primary font-semibold">{CAR_CHIP[lang]}</span>
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mt-3">{CAR_PRICING_LATER[lang]}</h2>
          <p className="mt-3 text-sm md:text-base text-text-mid">{CAR_PRICING_LATER_SUB[lang]}</p>
          <div className="founding-landing mt-6 rounded-2xl border border-border bg-card p-5 text-left"><CarWaitlistForm language={language} page="car" /></div>
        </div>
      </section> : <section className="relative bg-background py-20 px-4 overflow-hidden">
        <SectionDecor tone="primary" />
        <div className="relative max-w-5xl mx-auto">
          <Reveal className="text-center mb-6">
            <span className="text-xs uppercase tracking-widest text-primary font-semibold">{t("Plans")}</span>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mt-3">
              {t("Pick your plan.")}
            </h2>
            <p className="mt-3 text-sm md:text-base text-text-mid max-w-xl mx-auto">
              {t("Set it once. We handle the rest — scheduling, reminders, the same Tidy Pro for each service, every visit.")}
            </p>
            <p className="mt-2 text-xs text-text-light">{t("No contracts · Cancel, pause, or reschedule anytime")}</p>
          </Reveal>

          <SavingsCallout text={t(config.savingsCallout)} />

          <div
            ref={pricingRef}
            className={`grid gap-6 md:gap-5 items-stretch ${config.plans.length === 2 ? "md:grid-cols-2 md:max-w-3xl md:mx-auto" : "md:grid-cols-3"}`}
          >
            {config.plans.map((p, i) => {
              const planCta = ctaForPlan(p.planSlug, `plan_${p.planSlug}`);
              return (
                <Reveal key={`${p.planSlug}-${p.name}`} delay={i * 80}>
                  <div
                    className={`sf-plan relative overflow-hidden bg-card border rounded-xl p-6 h-full flex flex-col hover-lift transition-transform ${
                      p.highlighted
                        ? "border-2 border-primary shadow-[0_0_28px_-8px_hsl(var(--primary)/0.3)] md:scale-[1.04] md:-my-1 z-10"
                        : ""
                    }`}
                  >
                    <h3 className="text-lg font-bold text-foreground">{t(p.name)}</h3>
                    <div className="mt-2 flex items-baseline gap-1">
                      {/* Cadence-priced cards must say "From" — the number is the
                          size-1 price, not what every home pays. */}
                      {p.isFromPrice && <span className="text-sm font-semibold text-text-mid">{t("From")}</span>}
                      <span className="text-3xl font-extrabold text-foreground">{p.price}</span>
                      <span className="text-sm text-text-mid">{t(p.cadence)}</span>
                    </div>
                    {/* The card leads with the monthly bill; the per-visit figure sits under it. */}
                    {p.visitNote && (
                      <p className="mt-1 text-xs leading-snug text-text-mid">{t(p.visitNote)}</p>
                    )}
                    {p.sizeNote && (
                      <p className="mt-1 text-[11px] leading-snug text-text-light">{t(p.sizeNote)}</p>
                    )}

                    <p className="text-sm text-text-mid mt-3 flex-1">{t(p.description)}</p>
                    <Link
                      to={planCta.to}
                      onClick={(e) => {
                        trackSelectPlan({
                          service: config.signupServiceParam,
                          cadence: p.cadenceKey ?? p.planSlug,
                          size: p.size,
                          price: p.priceValue,
                        });
                        planCta.onClick(e);
                      }}
                      className="cta-arrow cta-press mt-5 block text-center bg-primary hover:bg-primary-deep text-primary-foreground font-semibold px-5 py-3 rounded-lg text-sm transition-colors"
                    >
                      {t(config.ctaPlanLabel ?? "Choose")} {!config.ctaPlanLabel && t(p.name)}{" "}
                      <span className="arrow">→</span>
                    </Link>
                  </div>
                </Reveal>
              );
            })}
          </div>

          {/* Trust signal row directly under pricing — one claim per slot. */}
          {config.serviceSlug === 'house-cleaning' && <CleaningPriceMenu />}
          {config.serviceSlug === 'house-cleaning' && <DeepCleanCard />}
          {config.serviceSlug === 'car-detailing' && <FullDetailCard />}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs md:text-sm text-text-mid">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary" />
              {t("Background-Checked Tidy Pros")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-primary" />
              {t("Photo Report After Every Visit")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BadgeCheck className="w-4 h-4 text-gold" />
              {t("Not right? We come back within 48 hours. Free.")}
            </span>
          </div>

        </div>
      </section>}

      {/* ALREADY HAVE HELP? + real Google reviews */}
      {lead && <BrandTrustBar />}
      {lead && <HelpCompare lead={lead}><ReviewExcerptRow /></HelpCompare>}

      {/* INCLUDED */}
      <section className="bg-section-alt py-20 px-4">
        <div className="max-w-3xl mx-auto">
          <Reveal className="text-center mb-10">
            <span className="text-xs uppercase tracking-widest text-primary font-semibold">{t("What's Included")}</span>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mt-3">{t("Every visit, every time.")}</h2>
          </Reveal>

          <Reveal>
            <ul className="sf-included grid sm:grid-cols-2 gap-3 bg-card border rounded-xl p-6">
              {includedRows.map((row) => (
                <li key={row.id} className="flex items-start gap-2 text-sm text-foreground/85">
                  <Check className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
                  {txt(row, language)}
                </li>
              ))}
            </ul>
          </Reveal>

          {SCOPE_HEADLINE[services[0]] && <p className="mt-5 text-center text-base font-semibold text-foreground" data-testid="scope-headline">{SCOPE_HEADLINE[services[0]]![language === "es" ? 1 : 0]}</p>}
          {scope.isError && <p role="alert" className="mt-4 text-sm text-destructive">{language === "es" ? "No se pudo cargar el alcance. Intenta de nuevo." : "Service scope could not load. Please try again."}</p>}
          {addonRows.length > 0 && !carLater && <p className="mt-4 text-xs text-text-light/90">{language === "es" ? "Servicios adicionales: " : "Available as add-ons: "}{addonRows.map(row => txt(row, language)).join(" · ")}</p>}

          {/* Per-service surcharge only — a cleaning page never mentions lawn
              or vehicle sizes. */}
          {config.surchargeNote && (
            <p className="mt-3 text-xs text-text-light/80">{t(config.surchargeNote)}</p>
          )}

        </div>
      </section>

      {/* HOW IT WORKS — Car Care only; cleaning and lawn show the four reserve steps by the final button. */}
      {!lead && <HowItWorksStrip />}

      {/* NEIGHBORHOOD TRUST */}
      <NeighborhoodTrust />

      {/* WHY TIDY / LOCAL TRUST */}
      <section className="relative bg-background py-20 px-4 overflow-hidden">
        <SectionDecor tone="gold" />
        <div className="relative max-w-5xl mx-auto">
          <Reveal className="text-center mb-10">
            <span className="text-xs uppercase tracking-widest text-primary font-semibold">{t("Why Tidy")}</span>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mt-3">
              {/* "Trusted" is unsupportable — we have zero customers. The ZIP
                  list is capped at 3 places per page, so use the area name. */}
              {t("Built for Pinecrest, Kendall & Kendall West")}
            </h2>

          </Reveal>

          {/* Mobile: snap-scroll carousel */}
          <div className="md:hidden snap-row flex overflow-x-auto gap-4 -mx-4 px-4 pb-2">
            {config.trustCards.map((card) => (
              <div key={card.title} className="bg-card border rounded-xl p-6 shrink-0" style={{ width: "85%" }}>
                <h3 className="text-sm font-semibold text-foreground mb-2">{t(card.title)}</h3>
                <p className="text-sm text-text-mid">{t(card.body)}</p>
              </div>
            ))}
          </div>

          {/* Desktop: 3-up grid with hover lift */}
          <div className="hidden md:grid md:grid-cols-3 gap-6">
            {config.trustCards.map((card, i) => (
              <Reveal key={card.title} delay={i * 80}>
                <div className="sf-why bg-card border rounded-xl p-6 h-full flex flex-col hover-lift">
                  <h3 className="text-sm font-semibold text-foreground mb-2">{t(card.title)}</h3>
                  <p className="text-sm text-text-mid flex-1">{t(card.body)}</p>
                </div>
              </Reveal>
            ))}
          </div>
          {/* The ZIP list intentionally stops here: hero chip, the
              service-area section above, and the footer are the only 3 places. */}

        </div>
      </section>

      {/* GOOGLE GUARANTEED SLOT */}
      <section className="bg-section-alt py-12 px-4">
        <div id="lsa-badge" className="max-w-3xl mx-auto" aria-label="Google Local Services badge slot" />
      </section>

      {/* FAQ */}
      <section className="relative bg-section-alt py-20 px-4 overflow-hidden">
        <SectionDecor tone="primary" />
        <div className="relative max-w-3xl mx-auto">
          <Reveal className="text-center mb-10">
            <span className="text-xs uppercase tracking-widest text-primary font-semibold">{t("FAQ")}</span>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mt-3">{t("Questions, answered.")}</h2>
          </Reveal>
          <Reveal>
            <LandingFaq items={faqs} />
          </Reveal>
        </div>
      </section>

      {/* BUNDLE CROSS-SELL */}
      {!carLater && <BundleCrossSell config={config} />}

      {/* WHAT HAPPENS AFTER YOU RESERVE + concierge line, directly above the final button */}
      {lead
        ? <AfterReserve lead={lead} tone="alt"><ConciergeLine /></AfterReserve>
        : <section className="bg-section-alt py-12 px-4"><ConciergeLine className="" /></section>}

      {/* FINAL CTA — rich navy with bouncing logo + sparkles */}
      <LpFinalCta
        headline={carLater ? (lang === "es" ? "Car Care: próximamente." : "Car Care is coming soon.") : t(`Ready to lock in your ${config.eyebrow.toLowerCase()}?`)}
        subhead={carLater ? (lang === "es" ? "Únete a la lista prioritaria y te avisamos primero." : "Join the priority list and you hear first.") : t("A quick form to sign up. The same Tidy Pro for each service, every visit. Locked price.")}
         ctaLabel={t(config.ctaPrimaryLabel ?? "Book my Tidy")}
        trackingId={`lp_${config.serviceSlug}_final`}
        service={config.signupServiceParam}
      />

      <div className="ff-end sf-end">
        <div className="ff-end-clouds" aria-hidden="true"><img src={cloudA} alt="" /><img src={cloudB} alt="" /></div>
        <p className="fh4-end">{lang === "es" ? <>Más vida. <span>Menos tareas.</span></> : <>More life. <span>Less chores.</span></>}</p>
      </div>

      <Footer />
    </div>
  );
};

const BundleCrossSell = ({ config }: Props) => {
  const { getCtaProps } = usePrimaryCta();
  const { t } = useLanguage();
  const cta = getCtaProps({
    trackingId: `lp_${config.serviceSlug}_bundle`,
    ctaText: "Bundle & save",
    bundle: "true",
    services: config.bundleCta.targetServices,
  });

  return (
    <section className="bg-background py-16 px-4">
      <div className="max-w-3xl mx-auto">
        <Reveal>
          <div className="relative bg-gradient-to-r from-primary/10 to-success/10 border-2 border-primary/30 rounded-2xl p-6 md:p-8 text-center overflow-hidden">
            <div className="absolute top-3 right-3 save-badge-rotate bg-gold text-gold-foreground text-xs font-bold px-3 py-1 rounded-full shadow-sm">
              {t("Free monthly add-on")}
            </div>
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/15 mb-3">
              <Sparkles className="w-5 h-5 text-primary" aria-hidden="true" />
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-foreground">{t(config.bundleCta.title)}</h3>
            <p className="text-sm text-text-mid mt-2">{t(config.bundleCta.body)}</p>
            <Link
              to={cta.to}
              onClick={(e) => {
                track("bundle_build_click", {
                  location: `lp_${config.serviceSlug}_bundle`,
                  service: "bundle",
                });
                cta.onClick(e);
              }}
              className="cta-arrow cta-press mt-5 inline-block bg-primary hover:bg-primary-deep text-primary-foreground font-semibold px-6 py-3 rounded-lg text-sm transition-colors"
            >
              {t("Bundle your services")} <span className="arrow">→</span>
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
};

export default ServiceLandingPage;
