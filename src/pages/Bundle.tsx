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
import "@/styles/bundle-page.css";
import tidyLogo from "@/assets/tidy-official-logo-132.webp";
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
  const ES = language === "es";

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
    <div className="offer-page art bn-root min-h-screen flex flex-col">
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

      {/* Bundle page — owner's Dec 22 2026 mockup, built as shown (hero text enters on load) */}
      <main className="bn" data-testid="bundle-page">
        <section className="bn-hero" data-testid="bundle-hero">
          <span className="bn-star bn-in" style={{ ["--d" as string]: "560ms" }} aria-hidden="true">✦</span>
          <p className="bn-eyebrow bn-in" style={{ ["--d" as string]: "0ms" }}>{ES ? "Combina tus servicios" : "Bundle your services"}</p>
          <h1 className="bn-h1"><span className="bn-in" style={{ ["--d" as string]: "90ms" }}>{ES ? "Dos servicios." : "Two services."}</span><span className="sky bn-in" style={{ ["--d" as string]: "200ms" }}>{ES ? "Un extra" : "One free"}</span><span className="yel bn-in bn-pop" style={{ ["--d" as string]: "320ms" }}>{ES ? "gratis." : "extra."}</span></h1>
          <p className="bn-sub bn-in" style={{ ["--d" as string]: "440ms" }}>{ES ? "Ten dos o más servicios Tidy elegibles. Recibe un extra premium gratis cada mes." : "Hold two or more eligible Tidy services. Get one free premium add-on every month."}</p>
          <Link to={heroCta.to} onClick={heroCta.onClick} className="bn-cta bn-in" style={{ ["--d" as string]: "560ms" }}>{ES ? "Ver mi precio" : "See my price"} <span aria-hidden="true">→</span></Link>
        </section>

        <section className="bn-pair">
          <p className="bn-kick">{ES ? "El equipo propio de tu hogar" : "Your home's own team"}</p>
          <h2 className="bn-h2">{ES ? "Elige tu pareja." : "Pick your pair."}</h2>
          <p className="bn-lead">{ES ? "Elige los servicios elegibles para tu hogar." : "Choose eligible services for your home."}</p>
          <div className="bn-tiles" data-tm-icon>
            <div className="bn-tile home"><span className="bn-check" aria-hidden="true"><Check /></span><p className="bn-tk">{ES ? "Limpieza del hogar" : "Home cleaning"}</p><p className="bn-tn">{ES ? "CASA." : "HOME."}</p><div className="bn-trow"><p className="bn-tp">{ES ? "Desde" : "From"} ${SIZE_PRICES.cleaning[1]}{ES ? "/mes" : "/mo"}</p><img src={tileHome} alt="" /></div><Link to="/house-cleaning" className="bn-tbtn">{ES ? "Explorar" : "Explore"}</Link></div>
            <div className="bn-tile lawn"><span className="bn-check" aria-hidden="true"><Check /></span><p className="bn-tk">{ES ? "Cuidado de la grama" : "Lawn care"}</p><p className="bn-tn">{ES ? "GRAMA." : "LAWN."}</p><div className="bn-trow"><p className="bn-tp">{ES ? "Desde" : "From"} ${SIZE_PRICES.lawn[1]}{ES ? "/mes" : "/mo"}</p><img src={tileLawn} alt="" /></div><Link to="/lawn-care" className="bn-tbtn">{ES ? "Explorar" : "Explore"}</Link></div>
            <div className="bn-tile car"><div><p className="bn-tk">{ES ? "Cuidado del carro" : "Car care"}</p><p className="bn-tn">{ES ? "CARRO." : "CAR."}</p><p className="bn-tp">{ES ? "Desde" : "From"} ${SIZE_PRICES.detailing[1]}{ES ? "/mes" : "/mo"}</p>{carLater ? <span className="bn-soon">{carChip}</span> : <Link to="/car-detailing" className="bn-tbtn sky">{ES ? "Explorar" : "Explore"}</Link>}</div><img src={tileCar} alt="" /></div>
          </div>
        </section>

        <section className="bn-benefit" data-tm-merge="home,lawn">
          <span className="bn-star dark" aria-hidden="true">✦</span>
          <p className="bn-eyebrow dark">{ES ? "El beneficio del paquete Tidy" : "The Tidy bundle benefit"}</p>
          <p className="bn-free" data-tm-merge-target>{ES ? "1 GRATIS" : "1 FREE"}</p>
          <p className="bn-free2">{ES ? "Extra premium." : "Premium extra."}<br />{ES ? "Cada mes." : "Every month."}</p>
          <p className="bn-free3">{ES ? "Con 2 o más servicios Tidy elegibles." : "With 2+ eligible Tidy services."}</p>
        </section>

        <section className="bn-yours">
          <h2 className="bn-h2">{ES ? "Hazlo tuyo." : "Make it yours."}</h2>
          <p className="bn-lead">{ES ? "Ejemplos de extras premium." : "Examples of premium add-ons."}</p>
          <ul className="bn-list" data-tm-icon>
            {(ES ? [!carLater && "Lavado y detallado de carro", "Limpieza de ventanas", "Lavado a presión"] : [!carLater && "Car wash & detail", "Window cleaning", "Pressure washing"]).filter(Boolean).map((x) => <li key={String(x)}><span className="bn-check" aria-hidden="true"><Check /></span>{x}</li>)}
          </ul>
          <p className="bn-fine">{ES ? "Los extras dependen del servicio y la disponibilidad local." : "Extras depend on service and local availability."}</p>
          <Link to={heroCta.to} onClick={heroCta.onClick} className="bn-cta">{ES ? "Ver mi precio" : "See my price"} <span aria-hidden="true">→</span></Link>
          <p className="bn-area">{ES ? "Servimos" : "Serving"} 33156 · 33183 · 33186</p>
        </section>

        <section className="bn-trust" data-tm-rows>
          {[[ES ? "Pros con verificación" : "Background-checked", ES ? "de antecedentes" : "Tidy Pros"], [ES ? "Pro habitual" : "Regular Pro for", ES ? "en cada servicio" : "each service"], [ES ? "Precio mensual" : "Locked monthly", ES ? "asegurado" : "price"], [ES ? "Cuidado seguro" : "Surface-safe", ES ? "de superficies" : "care"]].map(([x, y]) => <div key={x}><span className="bn-tcheck" aria-hidden="true"><Check /></span><p>{x}<br />{y}</p></div>)}
        </section>

        <footer className="bn-foot">
          <div className="bn-flogo"><img src={tidyLogo} alt="Tidy" width={90} height={76} /><p>{ES ? "Más vida." : "More life."}<br />{ES ? "Menos tareas." : "Less chores."}</p></div>
          <p className="bn-fco">Tidy Home Concierge LLC · Miami, FL</p>
          <p className="bn-flinks"><Link to="/terms">{ES ? "Términos" : "Terms"}</Link> · <Link to="/privacy">{ES ? "Privacidad" : "Privacy"}</Link> · <Link to="/service-guarantee">{ES ? "Garantía de servicio" : "Service Guarantee"}</Link> · <Link to="/accessibility">{ES ? "Accesibilidad" : "Accessibility"}</Link></p>
          <p className="bn-fsmall">{ES ? "Ofertas y servicios sujetos a elegibilidad y disponibilidad." : "Offers and services subject to eligibility and availability."}</p>
          <p className="bn-fsmall">© {new Date().getFullYear()} Tidy Home Concierge LLC</p>
        </footer>
      </main>
    </div>
  );
};

export default Bundle;
