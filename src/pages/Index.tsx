import { useState, useEffect, useCallback, lazy, Suspense, useRef, Children, type ReactNode } from "react";
import { RESERVATIONS_MODE } from "@/lib/launch";
import { initScrollTracking } from "@/lib/tracking";
import Navbar from "@/components/Navbar";
import AnnouncementTicker from "@/components/AnnouncementTicker";
import Hero from "@/components/Hero";
import ProofBar from "@/components/ProofBar";
import { useNavigate, useLocation } from "react-router-dom";
import { foundingCtaHref } from "@/lib/landing";
import { CUSTOMER_DASHBOARD_ENABLED } from "@/lib/dashboard-config";
import SeoHead from "@/components/landing/SeoHead";

// Lazy-load below-fold sections
const TrustBar = lazy(() => import("@/components/TrustBar"));
const Services = lazy(() => import("@/components/Services"));
const GuaranteeSection = lazy(() => import("@/components/GuaranteeSection"));
const HowItWorks = lazy(() => import("@/components/HowItWorks"));
const NeighborReviews = lazy(() => import("@/components/reviews/NeighborReviews"));
const BeforeAfter = lazy(() => import("@/components/BeforeAfter"));
const WhoItsFor = lazy(() => import("@/components/WhoItsFor"));
const Testimonials = lazy(() => import("@/components/Testimonials"));
const WhyTidy = lazy(() => import("@/components/WhyTidy"));
const PricingTable = lazy(() => import("@/components/PricingTable"));
const FAQ = lazy(() => import("@/components/FAQ"));
const ZipChecker = lazy(() => import("@/components/ZipChecker"));
const FinalCTA = lazy(() => import("@/components/FinalCTA"));
const Footer = lazy(() => import("@/components/Footer"));
const HelpCompare = lazy(() => import("@/components/trust/SiteTrust").then(m => ({ default: m.HelpCompare })));
const AfterReserve = lazy(() => import("@/components/trust/SiteTrust").then(m => ({ default: m.AfterReserve })));
const ConciergeLine = lazy(() => import("@/components/trust/SiteTrust").then(m => ({ default: m.ConciergeLine })));
const LeadPopup = lazy(() => import("@/components/LeadPopup"));

const POPUP_DISMISS_KEY = "tidy_popup_dismissed";
const DISMISS_DURATION = 24 * 60 * 60 * 1000; // 24 hours

function BelowFold({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: '600px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className="min-h-48">{visible && <Suspense fallback={null}>{Children.map(children, (child, i) => <div key={i} className="home-cv-section">{child}</div>)}</Suspense>}</div>;
}

const Index = () => {
  const [popupOpen, setPopupOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const canShowPopup = useCallback(() => {
    const dismissed = localStorage.getItem(POPUP_DISMISS_KEY);
    if (!dismissed) return true;
    return Date.now() - parseInt(dismissed) > DISMISS_DURATION;
  }, []);

  // When dashboard is enabled, CTA actions navigate to login (signup view) instead of opening popup
  const handleCTA = useCallback(() => {
    if (CUSTOMER_DASHBOARD_ENABLED) {
      navigate(foundingCtaHref("/", location.search));
    } else {
      setPopupOpen(true);
    }
  }, [navigate, location.search]);

  // The instant-paint /founding placeholder must not sit over the home hero.
  useEffect(() => { document.getElementById("tidy-static-hero")?.remove(); }, []);

  // Scroll depth tracking
  useEffect(() => {
    const cleanup = initScrollTracking();
    return cleanup;
  }, []);

  // page_view is now fired globally by <RouteTracker> in App.tsx — no per-page push needed.

  // Auto-fire popup on page load (only when dashboard is OFF)
  useEffect(() => {
    if (RESERVATIONS_MODE) return; // the reservation flow replaces the email popup
    if (canShowPopup()) setPopupOpen(true);
  }, [canShowPopup]);

  // Exit intent (only when dashboard is OFF)
  useEffect(() => {
    if (RESERVATIONS_MODE) return;
    const handleMouseLeave = (e: MouseEvent) => {
      if (!RESERVATIONS_MODE && e.clientY <= 0 && canShowPopup() && !popupOpen) {
        setPopupOpen(true);
      }
    };
    document.addEventListener("mouseleave", handleMouseLeave);
    return () => document.removeEventListener("mouseleave", handleMouseLeave);
  }, [canShowPopup, popupOpen]);

  return (
    <div className="min-h-screen">
      {/* index.html no longer hardcodes any head tags — every route owns its own. */}
      <SeoHead
        title="Tidy Home Concierge | Miami Subscription Home Services"
        description="Miami's all-in-one home services subscription. House cleaning and lawn care on one monthly plan. Serving ZIPs 33156, 33183 and 33186."
        canonical="https://jointidy.co/"
        priceRange="$45–$916"
      />
      <Navbar onOpenPopup={handleCTA} />
      <AnnouncementTicker />
      <Hero onOpenPopup={handleCTA} />
      <ProofBar />
      <BelowFold>
        <TrustBar />
        <Services />
        <HelpCompare tone="alt" />
        <GuaranteeSection />
        <HowItWorks onOpenPopup={handleCTA} />
        <NeighborReviews />
        <BeforeAfter />
        <WhoItsFor />
        <Testimonials onOpenPopup={handleCTA} />
        <WhyTidy />
        <PricingTable />
        <FAQ />
        <ZipChecker onStart={handleCTA} />
        <AfterReserve><ConciergeLine /></AfterReserve>
        <FinalCTA onOpenPopup={handleCTA} />
        <Footer />
      </BelowFold>
      <Suspense fallback={null}>
        {popupOpen && (
          <LeadPopup
            isOpen={popupOpen}
            onClose={() => setPopupOpen(false)}
            onSuccess={() => {
              setPopupOpen(false);
              navigate("/thank-you");
            }}
          />
        )}
      </Suspense>
    </div>
  );
};

export default Index;
