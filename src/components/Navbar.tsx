import { useState, useEffect } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import "@/styles/art-direction.css";
import TidyLogo from "./TidyLogo";
import LanguageToggle from "./LanguageToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageOpen } from "@/hooks/usePageOpen";
import { useCarBooking } from "@/hooks/useCarBooking";
import { pushEvent } from "@/lib/tracking";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import { ArrowRight } from "lucide-react";

interface NavbarProps {
  onOpenPopup: () => void;
  /** Overrides the button label (Car Care priority list). */
  ctaLabel?: string;
  /** Floating light glass header (home page, Dec 19 2026). */
  glass?: boolean;
  /** Hide the header button (service pages: the hero's own "See my price" is the one CTA). The menu keeps its button. */
  hideCta?: boolean;
  /** Service pages (owner desktop boards, Jan 1 2027): logo, language and the menu only, on every screen size. */
  minimal?: boolean;
}

type Copy = { en: string; es: string };
/** One primary nav on every page: the services, then the two home-page anchors. */
export const NAV_ITEMS: { label: Copy; to: string; soon?: boolean }[] = [
  { label: { en: "House Cleaning", es: "Limpieza del Hogar" }, to: "/house-cleaning" },
  { label: { en: "Lawn Care", es: "Cuidado de la Grama" }, to: "/lawn-care" },
  { label: { en: "Car Care", es: "Cuidado del carro" }, to: "/car-detailing", soon: true },
  { label: { en: "How it works", es: "Cómo funciona" }, to: "/#how-it-works" },
  { label: { en: "Tidy difference", es: "La diferencia Tidy" }, to: "/#tidy-difference" },
];
const COPY = {
  care: { en: "Customer Care", es: "Atención al Cliente" },
  cta: { en: "See my price", es: "Ver mi precio" },
  soon: { en: "Soon", es: "Pronto" },
  login: { en: "Member login", es: "Acceso de miembros" },
  bundle: { en: "Bundle", es: "Paquete" },
  open: { en: "Open menu", es: "Abrir menú" },
  close: { en: "Close menu", es: "Cerrar menú" },
  tail: { en: "call or text", es: "llama o escribe" },
};

const Navbar = ({ onOpenPopup, ctaLabel, glass, hideCta, minimal }: NavbarProps) => {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { language, t } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  const location = useLocation();
  const isOpen = usePageOpen();
  const carLive = useCarBooking();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the menu on navigation; lock the page behind it while open.
  useEffect(() => { setOpen(false); }, [location.pathname, location.hash]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);

  const ctaText = ctaLabel ? t(ctaLabel) : COPY.cta[lang];
  const items = NAV_ITEMS.filter(i => i.to.startsWith("/#") ? isOpen("/") : isOpen(i.to));
  const cta = (id: string) => () => { setOpen(false); pushEvent("cta_click", { cta_id: id, cta_text: ctaText }); onOpenPopup(); };
  const active = (to: string) => to.startsWith("/#") ? location.pathname === "/" && location.hash === to.slice(1) : false;
  const link = (item: (typeof NAV_ITEMS)[number], cls: string, i: number) => {
    const body = <>{item.label[lang]}{item.soon && !carLive && <span className="site-nav-soon">{COPY.soon[lang]}</span>}</>;
    return item.to.startsWith("/#")
      ? <Link key={item.to} to={item.to} className={`${cls} ${active(item.to) ? "is-active" : ""}`} style={{ ["--i" as string]: i }}>{body}</Link>
      : <NavLink key={item.to} to={item.to} className={({ isActive }) => `${cls} ${isActive ? "is-active" : ""}`} style={{ ["--i" as string]: i }}>{body}</NavLink>;
  };

  return (
    <>
      <nav className={`tidy-site-nav site-nav fixed top-0 left-0 right-0 z-50 ${glass ? "is-glass" : ""} ${scrolled ? "is-scrolled" : ""} ${open ? "is-menu-open" : ""} ${minimal ? "is-minimal" : ""}`} data-testid="site-nav">
        <div className="site-nav-inner">
          <Link to="/" aria-label="Tidy home" className="site-nav-logo"><TidyLogo size="nav" /></Link>
          <div className="site-nav-links">{items.map((item, i) => link(item, "site-nav-link", i))}</div>
          <div className="site-nav-actions">
            <a href={`tel:${PHONE_TEL}`} className="site-nav-care" data-testid="site-nav-care"><small>{COPY.care[lang]}</small><strong>{PHONE_DISPLAY}</strong></a>
            <LanguageToggle />
            <Link to="/login" className="site-nav-login">{COPY.login[lang]}</Link>
            {!hideCta && <button type="button" id="cta-navbar" data-track="cta_navbar" onClick={cta("navbar")} className="site-nav-cta">{ctaText}</button>}
            <button type="button" className="site-nav-toggle" aria-expanded={open} aria-controls="site-menu" aria-label={open ? COPY.close[lang] : COPY.open[lang]} onClick={() => setOpen(o => !o)}><span /><span /></button>
          </div>
        </div>
      </nav>
      <div id="site-menu" className={`site-menu ${open ? "is-open" : ""}`} aria-hidden={!open} data-testid="site-menu">
        <div className="site-menu-links">
          {items.map((item, i) => link(item, "site-menu-link", i))}
          {isOpen("/bundle") && <NavLink to="/bundle" className={({ isActive }) => `site-menu-link ${isActive ? "is-active" : ""}`} style={{ ["--i" as string]: items.length }}>{COPY.bundle[lang]}</NavLink>}
        </div>
        <div className="site-menu-foot" style={{ ["--i" as string]: items.length + 1 }}>
          <a href={`tel:${PHONE_TEL}`} className="site-menu-care"><small>{COPY.care[lang]} · {COPY.tail[lang]}</small><strong>{PHONE_DISPLAY}</strong></a>
          <button type="button" id="cta-navbar-mobile" data-track="cta_navbar_mobile" onClick={cta("navbar_mobile")} className="site-menu-cta">{ctaText}<ArrowRight aria-hidden="true" /></button>
          <Link to="/login" className="site-menu-login">{COPY.login[lang]}</Link>
        </div>
      </div>
    </>
  );
};

export default Navbar;
