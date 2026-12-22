import { ScopeSummary } from "@/components/scope/ServiceScope";
import { groupsFor, GROUP_SCOPES, SCOPE_HEADLINE, useServiceScope, txt } from "@/lib/serviceScope";
import { Link } from "react-router-dom";
import { Check, MapPin, Sparkles, ShieldCheck, BadgeCheck, Camera, Clock3, LockKeyhole, Star } from "lucide-react";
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
import { useState } from "react";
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
  /** Optional looping hero video (muted). heroImage stays the poster and the share image fallback. */
  heroVideo?: string;
  heroVideoMobile?: string;
  heroVideoPoster?: string;
  heroVideoPosterMobile?: string;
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
      <ServiceLandingPageInner config={shown} onPriorityList={carSoon ? open : undefined} />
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

      {/* HERO */}
      <section className="service-showcase-hero relative min-h-[calc(100svh-1rem)] flex pt-24 overflow-hidden">
        {/*
          One <picture>: WebP first with a jpg fallback, the portrait mobile crop
          below the 768px phone breakpoint, intrinsic width/height to stop layout
          shift, and fetchpriority=high because this is the LCP element.
        */}
        {config.heroVideo ? <HeroVideo config={config} /> : <picture>
          {config.heroImageMobile && (
            <>
              {config.heroImageMobileWebp && (
                <source media="(max-width: 767px)" srcSet={config.heroImageMobileWebp} type="image/webp" />
              )}
              <source media="(max-width: 767px)" srcSet={config.heroImageMobile} />
            </>
          )}
          {config.heroImageWebp && <source srcSet={config.heroImageWebp} type="image/webp" />}
          <img data-brand-edit="true"
            src={config.heroImage}
            alt={config.heroAlt}
            className="absolute inset-0 w-full h-full object-cover"
            width={config.heroDimensions?.[0] ?? 1600}
            height={config.heroDimensions?.[1] ?? 900}
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        </picture>}

        <div className="absolute inset-0 service-editorial-scrim" />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 pt-12 md:pt-16 pb-36 md:pb-40 flex items-start">
          <div className="max-w-xl text-left">
            <span className="text-xs md:text-sm uppercase tracking-[0.28em] text-gold font-bold">{t(config.eyebrow)}</span>
            {carLater && <span data-testid="service-car-chip" className="ml-3 inline-block rounded-full border border-primary-foreground/40 px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground/85">{CAR_CHIP[lang]} · {CAR_LATER[lang].toLowerCase()}</span>}
            <h1 className="service-hero-headline mt-4 text-[2.6rem] sm:text-5xl lg:text-6xl font-extrabold text-primary-foreground leading-[0.98] text-balance">
              {t(config.h1)}
            </h1>
            <p className="mt-4 text-lg md:text-xl font-medium text-primary-foreground/85 max-w-lg leading-snug">
              {t(config.subhead)}
            </p>

            <div className="mt-6 grid grid-cols-3 gap-2 md:gap-4 text-primary-foreground">
              <div className="flex items-center gap-2 min-w-0">
                <span className="service-trust-icon"><MapPin className="w-5 h-5 text-gold" /></span>
                <span className="text-[11px] md:text-sm font-semibold leading-tight">{t("Serving")}<br />33156 · 33183 · 33186</span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="service-trust-icon"><ShieldCheck className="w-5 h-5" /></span>
                <span className="text-[11px] md:text-sm font-semibold leading-tight">{t("Background-checked Tidy Pros")}</span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="service-trust-icon"><Star className="w-5 h-5 fill-gold text-gold" /></span>
                <span className="text-[11px] md:text-sm font-semibold leading-tight">{t("The same Tidy Pro for each service, every visit")}</span>
              </div>
            </div>

            {carLater ? <p className="mt-7 text-xl md:text-2xl font-semibold text-primary-foreground" data-testid="car-pricing-later">{CAR_PRICING_LATER[lang]}</p> : <p className="mt-7 text-xl md:text-2xl font-semibold text-primary-foreground">
              {t("From")} <strong className="text-3xl md:text-4xl text-gold">{config.priceAnchor.replace(/^From\s*/i, "").replace(/(?:\s+a month|\/mo)$/i, "")}</strong>{" "}
              <span>{config.priceAnchor.toLowerCase().includes("month") ? t("a month") : t("/mo")}</span>
            </p>}
            {lead && <p className="mt-1 text-sm text-primary-foreground/85" data-testid="service-from-detail">{fromPriceDetail(lead, lang)}</p>}
            <div className="mt-3 max-w-md">
              <Link
                to={heroCta.to}
                onClick={heroCta.onClick}
                className="cta-arrow cta-press flex w-full items-center justify-center animate-pulse-gold bg-gold hover:bg-gold/90 text-gold-foreground font-bold text-lg px-7 py-4 rounded-xl transition-colors"
              >
                {t(config.ctaPrimaryLabel ?? "Book my Tidy")} <span className="arrow ml-1">→</span>
              </Link>
              <p className={`mt-2 text-[11px] md:text-xs text-primary-foreground/85 ${lead ? "" : "whitespace-nowrap"}`}>
                {t("No card, no account")}{lead ? ` · ${FIRST_VISITS_LINE[lang]}` : carVisitsLine(launchCfg, lang) ? ` · ${carVisitsLine(launchCfg, lang)}` : ""}
              </p>
            </div>
          </div>
        </div>

        <div className="absolute z-20 bottom-5 md:bottom-7 left-4 right-4 max-w-6xl md:mx-auto service-benefit-bar">
          <div><span className="service-benefit-icon"><Camera /></span><strong>{t("Photo-verified visits")}</strong></div>
          <div><span className="service-benefit-icon"><Clock3 /></span><strong>{t("48-hour guarantee")}</strong></div>
          <div><span className="service-benefit-icon"><LockKeyhole /></span><strong>{t("Locked monthly price")}</strong></div>
        </div>
      </section>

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
          <figure className="sf-pro-photo"><img src={TEAM_PHOTO[config.serviceSlug]} alt={lang === "es" ? "Un Tidy Pro con uniforme" : "A uniformed Tidy Pro"} width={720} height={900} loading="lazy" decoding="async" /></figure>
          <div className="sf-pro-copy">
            <p className="sf-kick">{lang === "es" ? "TU TIDY PRO" : "YOUR TIDY PRO"}</p>
            <h2 className="sf-pro-h">{lang === "es" ? <>El mismo Pro.<br /><span>En cada visita.</span></> : <>Same Pro.<br /><span>Every visit.</span></>}</h2>
            <ul className="sf-pro-points">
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

/** Muted looping hero video: phone gets the portrait cut, reduced motion gets the still poster. */
const HeroVideo = ({ config }: { config: ServiceLandingConfig }) => {
  const mq = (q: string) => typeof window !== "undefined" && window.matchMedia?.(q).matches;
  const mobile = mq("(max-width: 767px)");
  const poster = (mobile && config.heroVideoPosterMobile) || config.heroVideoPoster || config.heroImage;
  const cls = "absolute inset-0 w-full h-full object-cover";
  if (mq("(prefers-reduced-motion: reduce)")) return <img src={poster} alt={config.heroAlt} className={cls} loading="eager" fetchPriority="high" />;
  return (
    <video key={mobile ? "m" : "d"} className={`${cls} sf-hero-video`} src={(mobile && config.heroVideoMobile) || config.heroVideo}
      poster={poster} autoPlay muted loop playsInline preload="auto" aria-label={config.heroAlt} />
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
