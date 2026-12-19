import { useEffect, useState } from "react";
import { RESERVATIONS_MODE, FOUNDING_CAP } from "@/lib/launch";
import { fromPrice } from "@/lib/foundingTrust";
import heroVideo from "@/assets/homepage-mobile-hero-20261004b.mp4.asset.json";
import heroPoster from '@/assets/home-mobile-1080.webp.asset.json';
import mobileSmall from '@/assets/home-mobile-600.webp.asset.json';
import mobileAvif from '@/assets/home-mobile-1080.avif.asset.json';
import mobileAvifSmall from '@/assets/home-mobile-600.avif.asset.json';
import heroWideVideo from "@/assets/homepage-desktop-hero-20261004b.mp4.asset.json";
import heroWidePoster from '@/assets/home-desktop-1920.webp.asset.json';
import wideSmall from '@/assets/home-desktop-1000.webp.asset.json';
import wideAvif from '@/assets/home-desktop-1920.avif.asset.json';
import wideAvifSmall from '@/assets/home-desktop-1000.avif.asset.json';
import { useLanguage } from "@/contexts/LanguageContext";
import { pushEvent } from "@/lib/tracking";
import { CUSTOMER_DASHBOARD_ENABLED } from "@/lib/dashboard-config";
import ArrowText from "@/components/motion/ArrowText";
import "@/styles/home-v2.css";

interface HeroProps {
  onOpenPopup: () => void;
}

const Hero = ({ onOpenPopup }: HeroProps) => {
  const { t, language } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  // Reduced-motion visitors keep the still photo; everyone else gets the loop.
  const [motionOk, setMotionOk] = useState(false);
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const viewport = window.matchMedia('(max-width: 767px)');
    const change = () => setPhone(viewport.matches);
    viewport.addEventListener('change', change);
    const timer = window.setTimeout(() => setMotionOk(!window.matchMedia('(prefers-reduced-motion: reduce)').matches), 3500);
    return () => { clearTimeout(timer); viewport.removeEventListener('change', change); };
  }, []);

  return (
    <section className="home2-hero relative h-[88vh] md:h-auto md:min-h-[90vh] flex items-end overflow-hidden">
      <picture>
        <source media="(max-width: 767px)" type="image/avif" srcSet={`${mobileAvifSmall.url} 600w, ${mobileAvif.url} 1080w`} sizes="100vw" />
        <source media="(max-width: 767px)" type="image/webp" srcSet={`${mobileSmall.url} 600w, ${heroPoster.url} 1080w`} sizes="100vw" />
        <source type="image/avif" srcSet={`${wideAvifSmall.url} 1000w, ${wideAvif.url} 1920w`} sizes="100vw" />
        <img src={heroWidePoster.url} srcSet={`${wideSmall.url} 1000w, ${heroWidePoster.url} 1920w`} sizes="100vw" alt="Miami home at sunset" width={1920} height={1080} fetchPriority="high" decoding="async" className="absolute inset-0 w-full h-full object-cover object-center md:object-[center_55%]" />
      </picture>
      {motionOk && <video src={phone ? heroVideo.url : heroWideVideo.url} poster={phone ? heroPoster.url : heroWidePoster.url} autoPlay loop muted playsInline preload="metadata" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover object-center md:object-[center_55%]" />}

      <div className="home2-scrim absolute inset-0" />
      {/* Mobile scrims: keep the pill/headline and the launch lines readable over the video. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 md:hidden bg-[linear-gradient(to_bottom,rgba(0,30,60,0.55)_0%,rgba(0,30,60,0)_28%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 md:hidden bg-[linear-gradient(to_bottom,rgba(0,50,90,0)_55%,rgba(0,50,90,0.45)_100%)]"
      />




      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute top-20 left-[15%] animate-sparkle">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.4" />
          </svg>
        </div>
        <div className="absolute top-40 right-[20%] animate-sparkle" style={{ animationDelay: "1.5s" }}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.3" />
          </svg>
        </div>
        <div className="absolute bottom-32 left-[25%] animate-sparkle" style={{ animationDelay: "3s" }}>
          <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.35" />
          </svg>
        </div>
        {/* Added stars for richer movement */}
        <div className="absolute top-16 right-[10%] animate-sparkle" style={{ animationDelay: "0.6s" }}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.32" />
          </svg>
        </div>
        <div
          className="absolute top-[28%] left-[45%] animate-sparkle"
          style={{ animationDelay: "2.2s", animationDuration: "3.4s" }}
        >
          <svg width="9" height="9" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.3" />
          </svg>
        </div>
        <div
          className="absolute top-[60%] left-[8%] animate-sparkle"
          style={{ animationDelay: "1.2s", animationDuration: "4.6s" }}
        >
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.28" />
          </svg>
        </div>
        <div className="absolute top-[55%] right-[6%] animate-sparkle" style={{ animationDelay: "3.4s" }}>
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.3" />
          </svg>
        </div>
        <div className="absolute bottom-20 right-[30%] animate-sparkle" style={{ animationDelay: "2.6s" }}>
          <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.34" />
          </svg>
        </div>
        <div
          className="absolute bottom-[42%] left-[55%] animate-sparkle"
          style={{ animationDelay: "0.4s", animationDuration: "3.6s" }}
        >
          <svg width="8" height="8" viewBox="0 0 16 16" fill="none">
            <path d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z" fill="white" fillOpacity="0.26" />
          </svg>
        </div>
      </div>

      <div className="home2-hero-copy relative z-10" data-testid="home2-hero">
        <h1 className="home2-q">{lang === "es" ? <>¿Ya tienes<br /><span>Tidy?</span></> : <>Do you have<br /><span>Tidy?</span></>}</h1>
        <p className="home2-tag">{lang === "es" ? <>Más vida. <span>Menos tareas.</span></> : <>More life. <span>Less chores.</span></>}</p>
        <p className="home2-sub home2-defn">
          <span className="home2-pron">Tidy<sup>®</sup> {lang === "es" ? "/TÁI-di/ · sustantivo" : "/TY-dee/ · noun"}</span>
          {lang === "es" ? "El equipo propio de tu hogar: las personas que cuidan tu casa, tu grama y tu carro, para que tú no tengas que hacerlo." : "Your home's own team: the people who take care of your house, your lawn and your car, so you don't have to."}
        </p>
        <button
          id="cta-hero"
          data-track="cta_hero"
          onClick={() => {
            pushEvent("cta_click", { cta_id: "hero", cta_text: CUSTOMER_DASHBOARD_ENABLED ? "See my price" : "Request Early Access" });
            onOpenPopup();
          }}
          className="home2-cta"
        >
          <ArrowText text={CUSTOMER_DASHBOARD_ENABLED ? (lang === "es" ? "Ver mi precio →" : "See my price →") : t("Request Early Access →")} />
        </button>
        <p className="home2-fine" data-testid="hero-trust-line">
          {lang === "es" ? `Desde $${fromPrice("lawn")}/mes` : `From $${fromPrice("lawn")}/mo`} · Pinecrest · Kendall · Kendall West
          {RESERVATIONS_MODE && <> · {FOUNDING_CAP} {t("founding homes")}</>}
        </p>
      </div>
    </section>
  );
};

export default Hero;
