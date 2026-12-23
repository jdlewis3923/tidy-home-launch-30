import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, MapPin, Gift, ShieldCheck, Users, LockKeyhole, Leaf, Plus, House, ArrowRight, Clock3 } from "lucide-react";
import exteriorPhoto from "@/assets/founding-exterior-reference-1536.webp";
import exAvifLarge from "@/assets/founding-exterior-1536.avif.asset.json";
import exMob1080Avif from "@/assets/founding-exterior-mobile-1080.avif.asset.json";
import exMob1536Avif from "@/assets/founding-exterior-mobile-1536.avif.asset.json";
import exMob1080Webp from "@/assets/founding-exterior-mobile-1080.webp.asset.json";
import exMob1536Webp from "@/assets/founding-exterior-mobile-1536.webp.asset.json";
import tileHome from "@/assets/member-center/mc-home.webp";
import tileLawn from "@/assets/member-center/mc-lawn.webp";
import tileCar from "@/assets/member-center/mc-car.webp";
import "@/styles/service-flow.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SeoHead from "@/components/landing/SeoHead";
import Reveal from "@/components/landing/Reveal";
import StickyBookBar from "@/components/landing/StickyBookBar";

import NeighborhoodTrust from "@/components/landing/NeighborhoodTrust";
import SectionDecor from "@/components/landing/SectionDecor";
import LpFinalCta from "@/components/landing/LpFinalCta";
import { SERVICE_AREA_TRUST } from "@/lib/landing";
import { pushEvent } from "@/lib/tracking";
import { track } from "@/lib/track";
import { PrimaryCtaProvider, usePrimaryCta } from "@/hooks/usePrimaryCta";
import { useLanguage } from "@/contexts/LanguageContext";
import { BUNDLE_GIFT_COPY, SERVICE_NAMES, SIZE_PRICES, hasFreeAddonEntitlement } from "@/lib/pricing-canon";
import bundleDesktop from "@/assets/brand/bundle-home-car-desktop.webp.asset.json";
import bundleMobile from "@/assets/brand/bundle-home-car-mobile.webp.asset.json";
import cleaningImage from "@/assets/brand/services-cleaning.webp.asset.json";
import lawnImage from "@/assets/brand/lawn-florida-card-800.webp.asset.json";
import { HelpCompare, AfterReserve, ConciergeLine, BrandTrustBar } from "@/components/trust/SiteTrust";
import { CAR_CHIP } from "@/lib/foundingTrust";
import { useCarBooking } from "@/hooks/useCarBooking";

type ServiceSlug = "cleaning" | "lawn" | "detailing";

// Headline figures are size 1 for each service. Cleaning and lawn care are
// priced per visit; Car Care is a flat monthly price.
const SERVICES: { slug: ServiceSlug; label: string; basePrice: number }[] = [
  { slug: "cleaning", label: SERVICE_NAMES.cleaning, basePrice: SIZE_PRICES.cleaning[1] },
  { slug: "lawn", label: SERVICE_NAMES.lawn, basePrice: SIZE_PRICES.lawn[1] },
  { slug: "detailing", label: SERVICE_NAMES.detailing, basePrice: SIZE_PRICES.detailing[1] },
];

const Bundle = () => (
  <PrimaryCtaProvider>
    <BundleInner />
  </PrimaryCtaProvider>
);

const BundleInner = () => {
  const [picked, setPicked] = useState<Set<ServiceSlug>>(new Set(["cleaning", "lawn"]));
  const { getCtaProps, openPopup, popupMode } = usePrimaryCta();
  const { t, language } = useLanguage();
  const carLater = !useCarBooking();
  const carChip = CAR_CHIP[language === "es" ? "es" : "en"];

  const togglePick = (slug: ServiceSlug) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const twoBundle = useMemo(() => {
    const chosen = SERVICES.filter((s) => picked.has(s.slug));
    const valid = chosen.length === 2;
    const subtotal = chosen.reduce((sum, s) => sum + s.basePrice, 0);
    const earnsFreeAddon = hasFreeAddonEntitlement(2);
    return {
      valid,
      earnsFreeAddon,
      chosen,
      subtotal,
      services: chosen.map((c) => c.slug).join(","),
    };
  }, [picked]);

  const threeBundle = useMemo(() => {
    const subtotal = SERVICES.reduce((sum, s) => sum + s.basePrice, 0);
    return { subtotal, earnsFreeAddon: hasFreeAddonEntitlement(3) };
  }, []);

  const handleNavCta = () => {
    pushEvent("cta_click", { cta_id: "bundle_nav", cta_text: "Book in about 2 minutes" });
    track("book_cta_click", { service: "bundle", location: "hero" });
    if (popupMode) openPopup();
    else {
      window.location.href = getCtaProps({
        trackingId: "bundle_nav_redirect",
        ctaText: "Book in about 2 minutes",
      }).to;
    }
  };

  const heroCta = getCtaProps({
    trackingId: "bundle_hero",
    ctaText: "Book my Tidy",
    bundle: "true",
    services: "cleaning,lawn",
  });

  const twoBundleCta = getCtaProps({
    trackingId: "bundle_2_service",
    ctaText: "Build my 2-service bundle",
    bundle: "true",
    services: twoBundle.services,
    trackingMeta: { services: twoBundle.services },
  });

  const threeBundleCta = getCtaProps({
    trackingId: "bundle_3_service",
    ctaText: "Build my 3-service bundle",
    bundle: "true",
    services: "cleaning,lawn,detailing",
  });

  const customCta = getCtaProps({
    trackingId: "bundle_custom",
    ctaText: "Request a custom plan",
    custom: "true",
  });

  return (
    <div className="offer-page art sf min-h-screen bg-background flex flex-col">
      <SeoHead
        title={t("Bundle Your Services in Pinecrest, Kendall & Kendall West | Tidy Home Concierge")}
        description={t(
          "One flat price set by the size of your home, lawn or vehicle. Hold two or more services and you pick one free premium add-on every month — Pinecrest, Kendall and Kendall West (33156, 33183, 33186).",
        )}
        canonical="https://jointidy.co/bundle"
        priceRange="$45–$916"
      />
      <Navbar onOpenPopup={handleNavCta} />
      <StickyBookBar
        label={t("Bundle your services · free monthly add-on")}
        surface="lp_bundle"
        bundle="true"
        services={carLater ? "cleaning,lawn" : "cleaning,lawn,detailing"}
      />

      {/* HERO — same family as the service pages (Dec 22 2026 mockup pack) */}
      <section className="sh" data-testid="bundle-hero">
        <div className="sh-media">
          <picture>
            <source media="(max-width: 767px)" type="image/avif" srcSet={`${exMob1080Avif.url} 1080w, ${exMob1536Avif.url} 1536w`} sizes="100vw" />
            <source media="(max-width: 767px)" type="image/webp" srcSet={`${exMob1080Webp.url} 1080w, ${exMob1536Webp.url} 1536w`} sizes="100vw" />
            <source type="image/avif" srcSet={exAvifLarge.url} />
            <img data-brand-edit="true" src={exteriorPhoto} alt={t("A modern Miami home with a manicured lawn at dusk")} className="sh-img" width={1536} height={1024} loading="eager" fetchPriority="high" decoding="async" />
          </picture>
          <div className="sh-fade" aria-hidden="true" />
          <div className="bx-offer">
            <p className="bx-kick">{language === "es" ? "Combina 2 o más servicios" : "Bundle 2+ services"}</p>
            <p className="bx-big" aria-hidden="true">{language === "es" ? <>1 extra <b>GRATIS</b><br />cada mes.</> : <>1 <b>FREE</b> add-on.<br />Every month.</>}</p>
          </div>
        </div>
        <div className="sh-body">
          <div className="sh-inner">
            <h1 className="sr-only">{language === "es" ? "Combina 2 o más servicios: 1 extra gratis cada mes" : "Bundle 2+ services: 1 free premium add-on every month"}</h1>
            <div className="sh-left">
              <p className="sh-sub">{language === "es" ? "Ten dos o más servicios Tidy elegibles. Recibe un extra premium cada mes." : "Hold two or more eligible Tidy services. Get one premium add-on every month."}</p>
              <p className="bx-refer"><strong>{language === "es" ? "Regala $50. Recibe $50." : "Give $50. Get $50."}</strong> {language === "es" ? "Refiere a un vecino: recibe $50 de descuento y tú $50, más $10 cada mes que se quede." : "Refer a neighbor: they get $50 off, you get $50, plus $10 every month they stay."}</p>
            </div>
            <div className="sh-right">
              <Link to={heroCta.to} onClick={heroCta.onClick} className="sh-cta cta-press">{language === "es" ? "Reserva mi Tidy" : "Book my Tidy"} <span aria-hidden="true">→</span></Link>
              <p className="sh-fine">{language === "es" ? "$0 hoy. Sin tarjeta. Sin cuenta." : "$0 today. No card. No account."}<br />Pinecrest · Kendall · Kendall West</p>
            </div>
          </div>
        </div>
        <div className="sh-trust">
          <div><ShieldCheck /><strong>{language === "es" ? "Pros con verificación de antecedentes" : "Background-checked Tidy Pros"}</strong></div>
          <div><Users /><strong>{language === "es" ? "El mismo Tidy Pro en cada visita" : "Same Tidy Pro every visit"}</strong></div>
          <div><Clock3 /><strong>{language === "es" ? "Garantía de 48 horas" : "48-hour guarantee"}</strong></div>
        </div>
      </section>

      {/* ONE MEMBERSHIP — the three services and the free monthly extra */}
      <section className="bx" data-testid="bundle-one-membership">
        <div className="bx-inner">
          <div>
            <h2 className="bx-h">{language === "es" ? "Casa. Grama. Carro." : "House. Lawn. Car."}<br /><span>{language === "es" ? "Una membresía." : "One membership."}</span></h2>
            <p className="bx-sub">{language === "es" ? "Elige dos o más servicios elegibles." : "Choose two or more eligible services."}</p>
            <div className="bx-tiles">
              <Link to="/house-cleaning" className="bx-tile home"><strong>{language === "es" ? "Casa" : "Home"}</strong><img src={tileHome} alt="" loading="lazy" /><small>{language === "es" ? "Desde" : "From"} ${SIZE_PRICES.cleaning[1]}{language === "es" ? "/mes" : "/mo"}</small></Link>
              <Link to="/lawn-care" className="bx-tile lawn"><strong>{language === "es" ? "Grama" : "Lawn"}</strong><img src={tileLawn} alt="" loading="lazy" /><small>{language === "es" ? "Desde" : "From"} ${SIZE_PRICES.lawn[1]}{language === "es" ? "/mes" : "/mo"}</small></Link>
              <Link to="/car-detailing" className="bx-tile car"><strong>{language === "es" ? "Carro" : "Car"}</strong><img src={tileCar} alt="" loading="lazy" /><small>{carLater ? carChip : `${language === "es" ? "Desde" : "From"} $${SIZE_PRICES.detailing[1]}${language === "es" ? "/mes" : "/mo"}`}</small></Link>
            </div>
          </div>
          <div className="bx-gift">
            <span className="bx-star" aria-hidden="true">✦</span>
            <p className="bx-gh">{language === "es" ? "Tu extra gratis del mes." : "Your free monthly extra."}</p>
            <ul>{(language === "es" ? [!carLater && "Lavado y detallado de carro", "Limpieza de ventanas", "Lavado a presión"] : [!carLater && "Car wash & detail", "Window cleaning", "Pressure washing"]).filter(Boolean).map((x) => <li key={String(x)}>{x}</li>)}</ul>
            <p className="bx-gfine">{language === "es" ? "Solo ejemplos; sujeto a servicios elegibles y disponibilidad local." : "Examples only; subject to eligible services and local availability."}</p>
            <a href="#bundle-builder" className="bx-gcta">{language === "es" ? "Ver mi precio" : "See my price"} <ArrowRight aria-hidden="true" /></a>
          </div>
        </div>
      </section>

      {/* TIERS */}
      <section id="bundle-builder" className="relative bg-background py-20 px-4 overflow-hidden scroll-mt-24">
        <SectionDecor tone="primary" />
        <div className="relative max-w-5xl mx-auto">
          <div className={carLater ? "grid md:grid-cols-[1.25fr_1fr] gap-6 items-stretch max-w-4xl mx-auto" : "grid md:grid-cols-3 gap-6 items-stretch"}>
            {/* Cleaning + Lawn leads; the picker returns when Car Care booking is on. */}
            <Reveal>
              <div data-testid="bundle-lead" className={carLater ? "bg-card border-2 border-primary rounded-xl p-6 md:p-8 h-full flex flex-col shadow-[0_0_28px_-8px_hsl(var(--primary)/0.3)]" : "bg-card border rounded-xl p-6 h-full flex flex-col hover-lift"}>
                <h3 className="text-lg font-bold text-foreground">{carLater ? t("House Cleaning + Lawn Care") : t("2-Service Bundle")}</h3>
                <div className="mt-2 text-3xl font-extrabold text-primary">{t("1 free premium add-on a month")}</div>
                <p className="text-sm text-text-mid mt-3">
                  {carLater ? t("One Membership, one monthly bill, and one free premium add-on every month.") : t(BUNDLE_GIFT_COPY.two)}
                </p>

                <div className={carLater ? "hidden" : "mt-4 flex flex-wrap gap-2"}>
                  {SERVICES.map((s) => {
                    const active = picked.has(s.slug);
                    if (s.slug === "detailing" && carLater) return <span key={s.slug} data-testid="bundle-car-chip" className="text-xs font-medium px-3 py-1.5 rounded-full border border-border bg-muted text-muted-foreground">{t(s.label)} · {carChip}</span>;
                    return (
                      <button
                        key={s.slug}
                        type="button"
                        onClick={() => togglePick(s.slug)}
                        aria-pressed={active}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-all ${
                          active
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-card text-text-mid border-border hover:border-primary/50 hover:text-foreground"
                        }`}
                      >
                        {active && <Check className="inline w-3 h-3 mr-1 -mt-0.5" />}
                        {t(s.label)}
                      </button>
                    );
                  })}
                </div>

                {carLater && <p data-testid="bundle-car-chip" className="mt-4 self-start rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">{t("Car Care")} · {carChip} · {language === "es" ? "próximamente" : "coming soon"}</p>}
                <div className="mt-4 min-h-[44px]">
                  {twoBundle.valid ? (
                    <>
                      <p className="text-sm text-text-mid">
                        <span className="text-text-light mr-1">{t("from")}</span>
                        <span className="font-bold text-foreground">${twoBundle.subtotal}</span>
                        <span className="text-text-light">
                          {" "}
                          {t("plus one free premium add-on every month, your pick")}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-text-light">
                        {t(
                          "Size 1 prices. Your size is set by the size of your home, lawn or vehicle — cleaning and lawn care are priced per visit, so how often we come is up to you.",
                        )}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-text-light italic">
                      {t("Pick exactly 2 services to see your plan.")}
                    </p>
                  )}
                </div>


                {twoBundle.valid ? (
                  <Link
                    to={twoBundleCta.to}
                    onClick={(e) => {
                      track("bundle_build_click", {
                        location: "lp_bundle_2_service",
                        service: "bundle",
                        services: twoBundle.services,
                      });
                      track("book_cta_click", { service: "bundle", plan: "2-service", location: "plans" });
                      twoBundleCta.onClick(e);
                    }}
                    className="cta-arrow cta-press mt-auto block text-center bg-primary hover:bg-primary-deep text-primary-foreground font-semibold px-5 py-3 rounded-lg text-sm transition-colors"
                  >
                    {carLater ? t("Build my bundle") : t("Build my 2-service bundle")} <span className="arrow">→</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="mt-auto block w-full text-center bg-muted text-muted-foreground font-semibold px-5 py-3 rounded-lg text-sm cursor-not-allowed"
                  >
                    {t("Pick 2 services to continue")}
                  </button>
                )}
              </div>
            </Reveal>

            {/* 3-Service — only while Car Care can be booked; its total includes Car Care. */}
            {!carLater && <Reveal delay={80}>
              <div data-testid="bundle-three" className={carLater ? "relative bg-muted/40 border rounded-xl p-6 h-full flex flex-col opacity-80" : "relative bg-card border-2 border-primary rounded-xl p-6 h-full flex flex-col hover-lift shadow-[0_0_28px_-8px_hsl(var(--primary)/0.3)] md:scale-[1.04] md:-my-1 z-10"}>
                {carLater ? <span className="mb-2 self-start rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">{t("Car Care")} · {carChip}</span> : <span className="most-popular-ribbon">{t("Free add-on every month")}</span>}
                <h3 className="text-lg font-bold text-foreground">{t("3-Service Bundle")}</h3>
                <div className="mt-2 text-3xl font-extrabold text-primary">{t("1 free premium add-on a month")}</div>
                <p className="text-sm text-text-mid mt-3 flex-1">
                  {t("Every service on one bill — and you still pick one free premium add-on every month.")}
                </p>
                <p className="text-sm text-text-mid mt-3">
                  <span className="text-text-light mr-1">{t("from")}</span>
                  <span className="font-bold text-foreground">${threeBundle.subtotal}</span>
                  <span className="text-text-light"> {t("plus one free premium add-on every month, your pick")}</span>
                </p>
                <p className="mt-1 text-xs text-text-light">
                  {t(
                    "Size 1 prices, one visit each for cleaning and lawn care. Your total changes with the visit frequency you choose.",
                  )}
                </p>

                <Link
                  to={threeBundleCta.to}
                  onClick={(e) => {
                    track("bundle_build_click", {
                      location: "lp_bundle_3_service",
                      service: "bundle",
                      services: "cleaning,lawn,detailing",
                    });
                    track("book_cta_click", { service: "bundle", plan: "3-service", location: "plans" });
                    threeBundleCta.onClick(e);
                  }}
                  className={`cta-arrow cta-press mt-5 block text-center font-semibold px-5 py-3 rounded-lg text-sm transition-colors ${carLater ? "border border-border text-text-mid hover:text-foreground" : "bg-primary hover:bg-primary-deep text-primary-foreground"}`}
                >
                  {t("Build my 3-service bundle")} <span className="arrow">→</span>
                </Link>
              </div>
            </Reveal>}

            {/* CUSTOM */}
            <Reveal delay={160}>
              <div className="bg-card border rounded-xl p-6 h-full flex flex-col hover-lift">
                <h3 className="text-lg font-bold text-foreground">{t("Custom")}</h3>
                <div className="mt-2 text-3xl font-extrabold text-primary">{t("Tailored")}</div>
                <p className="text-sm text-text-mid mt-3 flex-1">
                  {carLater ? t("Larger home or oversized lawn? We price it individually and send a written quote.") : t(
                    "Larger home, oversized lawn, or a fleet of vehicles? We price it by hand and send you a personal quote.",
                  )}
                </p>
                <Link
                  to={customCta.to}
                  onClick={customCta.onClick}
                  className="cta-arrow cta-press mt-5 block text-center bg-primary hover:bg-primary-deep text-primary-foreground font-semibold px-5 py-3 rounded-lg text-sm transition-colors"
                >
                  {t("Request a custom plan")} <span className="arrow">→</span>
                </Link>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* WHY BUNDLE */}
      <section className="relative bg-section-alt py-16 px-4 overflow-hidden">
        <SectionDecor tone="gold" />
        <div className="relative max-w-3xl mx-auto">
          <Reveal className="text-center">
            <h2 className="text-2xl md:text-3xl font-bold text-foreground">{t("Why bundle?")}</h2>
          </Reveal>
          <Reveal>
            <ul className="mt-8 grid sm:grid-cols-2 gap-3 bg-card border rounded-xl p-6">
              {[
                "Two or more services — you pick 1 free premium add-on every month",
                "Your choice from the add-on list, applied automatically at checkout",
                "One subscription, one bill — the same Tidy Pro for each service, every visit",
                "Same locked price every month",
                "Cancel or adjust anytime",
                "Serving 33156 · 33183 · 33186 only",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2 text-sm text-foreground/85">
                  <Check className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
                  {t(line)}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <BrandTrustBar />
      <HelpCompare />

      <NeighborhoodTrust />

      {/* GOOGLE GUARANTEED SLOT */}
      <section className="bg-background py-12 px-4">
        <div id="lsa-badge" className="max-w-3xl mx-auto" aria-label="Google Local Services badge slot" />
      </section>

      {/* FINAL CTA — rich navy with bouncing logo + sparkles */}
      <AfterReserve tone="alt"><ConciergeLine /></AfterReserve>

      <LpFinalCta
        headline={t("Ready to bundle?")}
        subhead={t("About 2 minutes to sign up. Locked price. Cancel anytime.")}
        ctaLabel={t("Build my plan")}
        trackingId="bundle_final_cta"
        bundle="true"
        services={carLater ? "cleaning,lawn" : "cleaning,lawn,detailing"}
      />

      <Footer />
    </div>
  );
};

export default Bundle;
