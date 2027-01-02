import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { hasPreviewAccess, redeemPreviewTokenFromUrl } from "@/lib/preview-access";
import { useEffect, useState, lazy, Suspense } from "react";
import { HelmetProvider } from "react-helmet-async";
import DeferredNotices from '@/components/DeferredNotices';
import { LanguageProvider } from "@/contexts/LanguageContext";
import { CUSTOMER_DASHBOARD_ENABLED } from "@/lib/dashboard-config";
import { capturePromoFromUrl } from "@/lib/promo";
import { captureUtmFromUrl } from "@/lib/utm";
import { captureLandingSourceFromUrl } from "@/lib/landing-source";
import { usePageViewTracking } from "@/hooks/usePageViewTracking";
import RouteFallback from "@/components/RouteFallback";
import { clearFoundingShell } from "@/lib/adFirstShell";
import SiteMotion from '@/components/motion/SiteMotion';
import { MetaPixel } from "@/components/marketing/MetaPixel";
import ChatbotMount from "@/components/chatbot/ChatbotMount";
import HomeButton from "@/components/HomeButton";
import AppInstallHead from "@/components/AppInstallHead";
const AdminServiceHandoff=lazy(()=>import('@/components/admin/AdminServiceHandoff'));
const ProOrientationPreview=lazy(()=>import('@/pages/pro/ProOrientationPreview'));
const AdminToday=lazy(()=>import('@/pages/AdminToday'));
const AdminMore=lazy(()=>import('@/pages/AdminMore'));
const AdminFunnel=lazy(()=>import('@/pages/AdminFunnel'));
const AdminPaperwork=lazy(()=>import('@/pages/AdminPaperwork'));
const AdminHiringTriggers=lazy(()=>import('@/pages/AdminHiringTriggers'));
const AdminWorkforce=lazy(()=>import('@/pages/AdminWorkforce'));
const AdminDigest=lazy(()=>import('@/pages/AdminDigest'));
const AdminAccounts=lazy(()=>import('@/pages/AdminAccounts'));
const AdminQr=lazy(()=>import('@/pages/AdminQr'));
const AdminChrome = lazy(() => import("@/components/admin/AdminChrome"));
import { useSiteLive } from "@/hooks/useSiteLive";
import { useHasRoleState } from "@/hooks/useHasRole";

// Route screens are all split so opening the dashboard or Pro Portal does not
// download the public homepage and its media first.
const Index = lazy(() => import("./pages/Index.tsx"));
const ComingSoon = lazy(() => import("./pages/ComingSoon.tsx"));
const Terms = lazy(() => import("./pages/Terms.tsx"));
const Privacy = lazy(() => import("./pages/Privacy.tsx"));
const Policies = lazy(() => import("./pages/Policies.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const SignupRedirect = lazy(() => import("./pages/SignupRedirect.tsx"));
const PersonalReferral = lazy(() => import("./pages/PersonalReferral"));
const ReferralRedirect = lazy(() => import("./pages/ReferralRedirect.tsx"));
const ThankYou = lazy(() => import("./pages/ThankYou.tsx"));
const Redo = lazy(() => import("./pages/Redo.tsx"));
const GoAsk = lazy(() => import("./pages/GoAsk.tsx"));

// Lazy: landing pages, auth, dashboard, checkout flows
const HouseCleaning = lazy(() => import("./pages/HouseCleaning.tsx"));
const LawnCare = lazy(() => import("./pages/LawnCare.tsx"));
const CarDetailing = lazy(() => import("./pages/CarDetailing.tsx"));
const Bundle = lazy(() => import("./pages/Bundle.tsx"));
const Refer = lazy(() => import("./pages/Refer.tsx"));
const Founding = lazy(() => import("./pages/Founding.tsx"));
const AuthConfirm = lazy(() => import("./pages/AuthConfirm"));
const Neighbor = lazy(() => import("./pages/Neighbor.tsx"));

// Start the requested public route in parallel with visibility reads, not after them.
// This warms code only; the existing gate still decides whether anything is displayed.
if (typeof window !== 'undefined') {
  const path = window.location.pathname;
  if (path === '/' || path === '/founding') void import('./pages/Founding.tsx');
  else if (path === '/dashboard/plan') void import('./pages/DashboardPlan.tsx');
  else if (path === '/dashboard') {
    void import('./pages/DashboardIndex.tsx');
    // Member reads start with the screen's code instead of after it mounts.
    void import('./lib/dashboard-data').then((m) => m.prefetchDashboard());
  }
  if (path === '/dashboard' || path === '/dashboard/plan') {
    // Fetch the actual first-screen typography alongside auth/visibility, not
    // after the member screen mounts and its fallback text has already painted.
    for (const face of ['400 14px Poppins', '600 14px Poppins', '800 34px Poppins']) {
      void document.fonts?.load(face).catch(() => {});
    }
  }
}


const CustomerLogin = lazy(() => import("./pages/CustomerLogin.tsx"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword.tsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.tsx"));
const DashboardIndex = lazy(() => import("./pages/DashboardIndex.tsx"));
const DashboardPlan = lazy(() => import("./pages/DashboardPlan.tsx"));
const DashboardServices = lazy(() => import("./pages/DashboardServices.tsx"));
const DashboardSchedule = lazy(() => import("./pages/DashboardSchedule.tsx"));
const DashboardCenter = lazy(() => import("./pages/DashboardCenter.tsx"));
const DashboardVisit = lazy(() => import("./pages/DashboardVisit.tsx"));
const DashboardConfirmation = lazy(() => import("./pages/DashboardConfirmation.tsx"));
const Account = lazy(() => import("./pages/Account.tsx"));
const Billing = lazy(() => import("./pages/Billing.tsx"));
const Help = lazy(() => import("./pages/Help.tsx"));
const CheckoutSuccess = lazy(() => import("./pages/CheckoutSuccess.tsx"));
const CheckoutCanceled = lazy(() => import("./pages/CheckoutCanceled.tsx"));
const Welcome = lazy(() => import("./pages/Welcome.tsx"));
const Activate = lazy(() => import("./pages/Activate.tsx"));
const ProRetired = lazy(() => import("./pages/ProRetired.tsx"));
const AdminProPay = lazy(() => import("./pages/AdminProPay.tsx"));
const AdminHealth = lazy(() => import("./pages/AdminHealth.tsx"));
const AdminChatbotKnowledge = lazy(() => import("./pages/AdminChatbotKnowledge.tsx"));
const AdminInbox = lazy(() => import("./pages/AdminInbox.tsx"));
const AdminMapInbox = lazy(() => import("./pages/AdminMapInbox.tsx"));
const AdminSalesAssist = lazy(() => import("./pages/AdminSalesAssist.tsx"));
const AdminMapPreviews = lazy(() => import("./pages/AdminMapPreviews.tsx"));
const AdminKpis = lazy(() => import("./pages/AdminKpis.tsx"));
const AdminReservations = lazy(() => import("./pages/AdminReservations.tsx"));
const AdminLawnVerification = lazy(() => import("./pages/AdminLawnVerification.tsx"));
const LawnSizeConfirm = lazy(() => import("./pages/LawnSizeConfirm.tsx"));
const CleaningSizeConfirm = lazy(() => import("./pages/CleaningSizeConfirm.tsx"));
const MemberGuide = lazy(() => import("./pages/MemberGuide.tsx"));
const AdminFounding = lazy(() => import("./pages/AdminFounding.tsx"));
const AdminEntitlements = lazy(() => import("./pages/AdminEntitlements.tsx"));
const Reserved = lazy(() => import("./pages/Reserved.tsx"));
const ReserveConfirm = lazy(() => import("./pages/ReserveConfirm.tsx"));
const ReservePhoneConfirm = lazy(() => import("./pages/ReservePhoneConfirm.tsx"));
const AdminQuote = lazy(() => import("./pages/AdminQuote.tsx"));
const AdminAlertRules = lazy(() => import("./pages/AdminAlertRules.tsx"));
const AdminAlerts = lazy(() => import("./pages/AdminAlerts.tsx"));
const AdminAgents = lazy(() => import("./pages/AdminAgents.tsx"));
const AdminNotificationSettings = lazy(() => import("./pages/AdminNotificationSettings.tsx"));
const AdminCosts = lazy(() => import("./pages/AdminCosts.tsx"));
const AdminSiteStatus = lazy(() => import("./pages/AdminSiteStatus.tsx"));
const AdminReferralPreviews = lazy(() => import("./pages/AdminReferralPreviews.tsx"));
const AdminLaunchDates = lazy(() => import("./pages/AdminLaunchDates.tsx"));
const AdminRoadmap = lazy(() => import("./pages/AdminRoadmap.tsx"));
const AdminServiceScope = lazy(() => import("./pages/AdminServiceScope.tsx"));
const AdminProChecklists = lazy(() => import("./pages/AdminProChecklists.tsx"));
const AdminSizeReview = lazy(() => import("./pages/AdminSizeReview.tsx"));
const AdminEvidencePack = lazy(() => import("./pages/AdminEvidencePack.tsx"));
const AdminSocial = lazy(() => import("./pages/AdminSocial.tsx"));
const AdminSocialPreviews = lazy(() => import("./pages/AdminSocialPreviews.tsx"));
const AdminSocialApproval = lazy(() => import("./pages/AdminSocialApproval.tsx"));
const AdminCreativePreviews = lazy(() => import("./pages/AdminCreativePreviews.tsx"));
const AdminDemand = lazy(() => import("./pages/AdminDemand.tsx"));
const AdminDocuments = lazy(() => import("./pages/AdminDocuments.tsx"));
const AdminLivingDocument = lazy(() => import("./pages/AdminLivingDocument.tsx"));
const AdminEmailHealth = lazy(() => import("./pages/AdminEmailHealth.tsx"));
const AdminSyncHealth = lazy(() => import("./pages/AdminSyncHealth.tsx"));
const AdminEmailGallery = lazy(() => import("./pages/AdminEmailGallery.tsx"));
const AdminLeads = lazy(() => import("./pages/AdminLeads.tsx"));
const AdminReviews = lazy(() => import("./pages/AdminReviews.tsx"));
const AdminReviewsImport = lazy(() => import("./pages/AdminReviewsImport.tsx"));
const AdminNextdoorVerify = lazy(() => import("./pages/AdminNextdoorVerify.tsx"));
const Apply = lazy(() => import("./pages/Apply.tsx"));
const ApplyForm = lazy(() => import("./pages/apply/ApplyForm.tsx"));
const PartnerJoin = lazy(() => import("./pages/PartnerJoin.tsx"));
const AdminApplications = lazy(() => import("./pages/AdminApplications.tsx"));
const AdminApplication = lazy(() => import("./pages/AdminApplication.tsx"));
const AddonApproval = lazy(() => import("./pages/AddonApproval.tsx"));
const ProInsuranceGuide = lazy(() => import("./pages/pro/ProInsuranceGuide.tsx"));
const CustomerNotifications = lazy(() => import("./pages/CustomerNotifications.tsx"));
const AddTokenLanding = lazy(() => import("./pages/AddTokenLanding.tsx"));
const QrRedirect = lazy(() => import("./pages/QrRedirect.tsx"));
const Rate = lazy(() => import("./pages/Rate.tsx"));
const VerifyPro = lazy(() => import("./pages/VerifyPro.tsx"));
const ProIntake = lazy(() => import("./pages/ProIntake.tsx"));
const BadgePhoto = lazy(() => import("./pages/BadgePhoto.tsx"));
const ContractSign = lazy(() => import("./pages/ContractSign.tsx"));

/* Tidy Pro Portal — the installable app Pros work from day to day. */
const AdminProKits = lazy(() => import("./pages/AdminProKits.tsx"));
const AdminBadges = lazy(() => import("./pages/AdminBadges.tsx"));

const queryClient = new QueryClient();

// Captures `?promo=CODE` (first-wins) and UTM/gclid params on every route change.
const PromoCaptureWatcher = () => {
  const location = useLocation();
  useEffect(() => {
    capturePromoFromUrl();
    captureUtmFromUrl();
    captureLandingSourceFromUrl();
  }, [location.pathname, location.search]);
  return null;
};

// Query-preserving redirect used for short-slug aliases like /cleaning → /house-cleaning.
const QueryPreservingRedirect = ({ to }: { to: string }) => {
  const location = useLocation();
  return <Navigate to={to + location.search} replace />;
};

// Single source of truth for SPA page_view dataLayer events.
const RouteTracker = ({ children }: { children: React.ReactNode }) => {
  usePageViewTracking();
  return <>{children}</>;
};



// Routes that remain accessible when an admin has toggled the site OFF.
// Admin can still log in and flip it back on; everything else shows ComingSoon.
import { shouldRedirectToFoundingOffer, hasSeenFoundingOfferThisSession, markFoundingOfferShown, doorhangerGateAllows, DOORHANGER_OPEN_PREFIXES } from "@/lib/doorhanger";
import { getLandingSource } from "@/lib/landing-source";
import { usePageVisibility, pageAllowed, offPageTarget, MEMBER_OPEN_PREFIXES, memberPathOpen, publicProcessPathOpen } from "@/lib/pageVisibility";
import { useMemberSession } from "@/hooks/useMemberSession";

const ALWAYS_OPEN_PREFIXES = ["/auth/confirm", "/admin", "/apply", "/careers", "/login", "/forgot-password", "/reset-password", "/coming-soon", "/pro", "/pro/proof", "/add/", "/addon/", "/q/", "/neighbor", "/refer", "/r/", "/rate", "/redo", "/verify/", "/intake", "/coi", "/contract/", "/photo/", "/badge/", "/reserve/confirm/", "/lawn-size/", "/cleaning-size/", "/service-guarantee", "/accessibility", "/partner"];

// A reservation holder who opened their personal Convert link carries a claim in
// this tab; the checkout hops open for them like they do for door-hanger visitors.
const hasReservationClaim = () => { try { return !!sessionStorage.getItem("tidy_reservation_claim"); } catch { return false; } };

// The printed door hangers point at /dashboard/plan?src=doorhanger_en — a
// neighbour with no account should see the founding offer first. Bounce them to
// /neighbor ONCE: the CTA there comes back with offer=seen, and a session marker
// backs it up, so this can never become a redirect loop.
const DoorhangerRescue = () => {
  const location = useLocation();
  const sessionSeen = hasSeenFoundingOfferThisSession();
  if (shouldRedirectToFoundingOffer(location.pathname, location.search, sessionSeen)) {
    markFoundingOfferShown();
    return <Navigate to={`/neighbor${location.search}`} replace />;
  }
  return null;
};


const SiteGate = ({ children }: { children: React.ReactNode }) => {
  const { isLive, isLoading } = useSiteLive();
  const location = useLocation();
  const vis = usePageVisibility();
  const signedIn = useMemberSession();
  // ?preview=TOKEN → validated server side, then held in a session cookie.
  const [previewChecked, setPreviewChecked] = useState(() => !location.search.includes("preview="));
  const [hasPreview, setHasPreview] = useState(hasPreviewAccess);
  useEffect(() => {
    if (previewChecked) return;
    let cancelled = false;
    redeemPreviewTokenFromUrl().then((ok) => {
      if (cancelled) return;
      setHasPreview(ok);
      setPreviewChecked(true);
    });
    return () => { cancelled = true; };
  }, [previewChecked]);
  useEffect(() => { if (!location.pathname.startsWith("/founding")) clearFoundingShell(); }, [location.pathname]);
  const isWhitelisted =
    publicProcessPathOpen(location.pathname) ||
    location.pathname === "/onboarding" || location.pathname.startsWith("/onboarding/") ||
    ALWAYS_OPEN_PREFIXES.some((p) => location.pathname.startsWith(p)) ||
    // Narrow carve-out: the conversion hops open for door-hanger arrivals only.
    doorhangerGateAllows(location.pathname, location.search, getLandingSource()) ||
    (hasReservationClaim() && DOORHANGER_OPEN_PREFIXES.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`)));
  // Paying members reach their dashboard and payment return pages while the site is off.
  // A signed-in member needs no site-wide visibility read before their own screens.
  const memberPath = MEMBER_OPEN_PREFIXES.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));
  if (memberPath && signedIn && memberPathOpen(location.pathname, signedIn)) return <>{children}</>;
  // Member emails link straight to My services: someone signed out signs in first, then lands there, never on a closed page.
  if (signedIn === false && location.pathname === "/dashboard/services" && new URLSearchParams(location.search).get("utm_campaign") === "member_expansion") return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  const onFounding = location.pathname.startsWith("/founding");
  // The founding page renders while the site-live and visibility reads are in flight (P1, Dec 22): its first
  // screen never waits on them. A closed page still falls through to the gate below once they answer, and the
  // reservation itself is checked server side.
  if (onFounding && previewChecked && (isLoading || vis.isLoading)) return <>{children}</>;
  if (isLoading || vis.isLoading || !previewChecked) return <RouteFallback />;
  if (memberPath && signedIn === null) return <RouteFallback />;
  const pageOn = pageAllowed(location.pathname, isLive, vis.data, vis.isError);
  if (onFounding) return pageOn || hasPreview ? <>{children}</> : <AdminSiteGate>{children}</AdminSiteGate>;
  // The live site does not need an auth request before every page can render.
  if (pageOn || hasPreview || isWhitelisted) return <>{children}</>;
  return <AdminSiteGate>{children}</AdminSiteGate>;
};

const AdminSiteGate = ({ children }: { children: React.ReactNode }) => {
  const { hasRole: isAdmin, isLoading } = useHasRoleState("admin");
  const location = useLocation();
  if (isLoading) return <RouteFallback />;
  // A switched-off homepage sends visitors to the founding offer instead of the
  // coming-soon screen; the query string (e.g. ?src=magnet) rides along.
  if (!isAdmin && offPageTarget(location.pathname) === "/founding") {
    return <Navigate to={"/founding" + location.search} replace />;
  }
  if (!isAdmin) return <ComingSoon />;
  return <>{children}</>;
};

/** The admin shell is only needed on admin screens — visitors never download it. */
const AdminOnly = ({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();
  if (!pathname.startsWith("/admin")) return null;
  return <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <HelmetProvider>
      <Suspense fallback={<RouteFallback />}>
      <LanguageProvider>
        <>
          <DeferredNotices />
          <BrowserRouter>
            <PromoCaptureWatcher />
            <DoorhangerRescue />
            <AppInstallHead />

            <MetaPixel />
            <ChatbotMount />
            <HomeButton />
            <AdminOnly>
              <Suspense fallback={null}>
                <AdminChrome />
              </Suspense>
            </AdminOnly>
            <RouteTracker>
              <SiteMotion>
              <SiteGate>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                  <Route path="/" element={<Index />} />
                  {/* Google Ads landing pages */}
                  <Route path="/house-cleaning" element={<HouseCleaning />} />
                  <Route path="/lawn-care" element={<LawnCare />} />
                  <Route path="/car-detailing" element={<CarDetailing />} />
                  {/* Shine Complete is retired (Dec 21 2026): its old address forwards to car care. */}
                  <Route path="/shine-complete" element={<QueryPreservingRedirect to="/car-care" />} />

                  <Route path="/bundle" element={<Bundle />} />

                  {/* Short-slug aliases → canonical landing pages */}
                  <Route path="/cleaning" element={<QueryPreservingRedirect to="/house-cleaning" />} />
                  <Route path="/lawn" element={<QueryPreservingRedirect to="/lawn-care" />} />
                  <Route path="/detail" element={<QueryPreservingRedirect to="/car-detailing" />} />

                  <Route path="/signup" element={<SignupRedirect />} />
                  <Route path="/referral" element={<ReferralRedirect />} />
                  <Route path="/refer" element={<Refer />} />
                  <Route path="/r/:code" element={<PersonalReferral />} />
                  <Route path="/founding" element={<Founding />} />
                  <Route path="/car-care" element={<QueryPreservingRedirect to="/car-detailing" />} />
                  <Route path="/neighbor" element={<Neighbor />} />
                  <Route path="/thank-you" element={<ThankYou />} />
                  <Route path="/terms" element={<Terms />} />
                  <Route path="/privacy" element={<Privacy />} />
                  <Route path="/service-guarantee" element={<Policies />} />
                  <Route path="/accessibility" element={<Policies page="accessibility" />} />

                  {/* Customer Dashboard System */}
                  <Route path="/auth/confirm" element={<AuthConfirm />} />
                  <Route
                    path="/login"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <CustomerLogin /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/forgot-password"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <ForgotPassword /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/reset-password"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <ResetPassword /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardIndex /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/plan"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardPlan /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/services"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardServices /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/calendar"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardCenter /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/extras"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardCenter /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/reports"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardCenter /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/home"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardCenter /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/care"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardCenter /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/account"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardCenter /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/schedule"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardSchedule /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/visit/:id"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardVisit /> : <Navigate to="/" replace />}
                  />
                  <Route
                    path="/dashboard/confirmation"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <DashboardConfirmation /> : <Navigate to="/" replace />}
                  />

                  <Route path="/account" element={<Account />} />
                  <Route path="/billing" element={<Billing />} />
                  <Route
                    path="/help"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <Help /> : <Navigate to="/" replace />}
                  />
                  <Route path="/checkout/success" element={<CheckoutSuccess />} />
                  <Route path="/checkout/canceled" element={<CheckoutCanceled />} />
                  <Route path="/welcome" element={<Welcome />} />
                  <Route path="/activate" element={<Activate />} />

                  {/* Phase 2 one-time admin bootstrap. Remove after use. */}
                  <Route path="/admin/setup-catalog" element={<AdminServiceHandoff />} />
                  {/* Phase 6 Zapier event tester. Remove after wiring complete. */}
                  <Route path="/admin/test-zapier" element={<AdminServiceHandoff />} />
                  {/* Phase 8 integration health dashboard. */}
                  <Route path="/admin/members" element={<AdminServiceHandoff />} />
                  <Route path="/admin/digest" element={<AdminDigest />} />
                  <Route path="/admin/accounts" element={<AdminAccounts />} />
                  <Route path="/admin/quote" element={<AdminQuote />} />
                  <Route path="/admin/qr" element={<AdminQr />} />
                  <Route path="/admin/health" element={<AdminHealth />} />
                  <Route path="/admin/pro-pay" element={<AdminProPay />} />
                  <Route path="/admin/applications" element={<AdminApplications />} />
                  <Route path="/admin/applications/:id" element={<AdminApplication />} />
                  {/* Chatbot knowledge editor (admins only). */}
                  <Route path="/admin/chatbot-knowledge" element={<AdminChatbotKnowledge />} />
                  {/* Unified support inbox (SMS + web), admins only. */}
                  <Route path="/admin/inbox" element={<AdminInbox />} />
                  <Route path="/admin/map-inbox" element={<AdminMapInbox />} />
                  <Route path="/admin/sales-assist" element={<AdminSalesAssist />} />
                  <Route path="/admin/map-previews" element={<AdminMapPreviews />} />
                  <Route path="/admin/photos" element={<AdminServiceHandoff />} />
                  <Route path="/admin/calendar" element={<AdminServiceHandoff />} />
                  <Route path="/admin/reschedules" element={<AdminServiceHandoff />} />
                  {/* Social media auto-poster (IG + FB), admins only. */}
                  <Route path="/admin/schedule" element={<AdminServiceHandoff />} />
                  {/* Permanent KPI Command Center — admins only. */}
                  <Route path="/admin/kpis" element={<AdminKpis />} />
                  <Route path="/admin/reservations" element={<AdminReservations />} />
                  <Route path="/admin/lawn-verification" element={<AdminLawnVerification />} />
                  <Route path="/admin/founding" element={<AdminFounding />} />
                  <Route path="/admin/pipeline" element={<AdminServiceHandoff />} />
                  <Route path="/admin/pipeline/archive" element={<AdminServiceHandoff />} />
                  <Route path="/admin/pipeline/:id" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring/fit/:id" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring/phone/:id" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring/ref/:id" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring/interview/:id" element={<AdminServiceHandoff />} />
<Route path="/admin/hiring/slots" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring/invite" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring/outbox" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring/texts" element={<AdminServiceHandoff />} />
                  <Route path="/admin/messages" element={<AdminServiceHandoff />} />
                  <Route path="/admin/messages/simulator" element={<AdminServiceHandoff />} />
                  <Route path="/admin/hiring/content" element={<AdminServiceHandoff />} />
                  <Route path="/admin/entitlements" element={<AdminEntitlements />} />
                  {/* Command center — default admin landing view. */}
                  <Route path="/admin" element={<Navigate to="/admin/command" replace />} />
                  <Route path="/admin/command" element={<AdminToday />} />
                  <Route path="/admin/more" element={<AdminMore />} />
                  <Route path="/admin/funnel" element={<AdminFunnel />} />
                  <Route path="/admin/paperwork" element={<AdminPaperwork />} />
                  <Route path="/admin/hiring-triggers" element={<AdminHiringTriggers />} />
                  <Route path="/admin/workforce" element={<AdminWorkforce />} />
                  <Route path="/admin/alerts" element={<AdminAlerts />} />
                  <Route path="/admin/alert-rules" element={<AdminAlertRules />} />
                  <Route path="/admin/onboarding" element={<AdminServiceHandoff />} />
                  <Route path="/admin/pro-kits" element={<AdminProKits />} />
                  <Route path="/admin/badges" element={<AdminBadges />} />
                  <Route path="/admin/pro-assignments" element={<AdminServiceHandoff />} />
                  <Route path="/admin/agents" element={<AdminAgents />} />
                  <Route path="/admin/pro-tracker" element={<AdminServiceHandoff />} />
                  <Route path="/admin/signing-day" element={<AdminServiceHandoff />} />
                  <Route path="/admin/settings/notifications" element={<AdminNotificationSettings />} />
                  <Route path="/admin/costs" element={<AdminCosts />} />
                  <Route path="/admin/site-status" element={<AdminSiteStatus />} />
                  <Route path="/admin/launch-dates" element={<AdminLaunchDates />} />
                  <Route path="/admin/roadmap" element={<AdminRoadmap />} />
                  <Route path="/admin/referral-previews" element={<AdminReferralPreviews />} />
                  <Route path="/admin/service-scope" element={<AdminServiceScope />} />
                  <Route path="/admin/pro-checklists" element={<AdminProChecklists />} />
                  <Route path="/admin/size-review" element={<AdminSizeReview />} />
                  <Route path="/admin/evidence-pack" element={<AdminEvidencePack />} />
                  <Route path="/admin/documents" element={<AdminDocuments />} />
                  <Route path="/admin/documents/:slug" element={<AdminLivingDocument />} />
                  <Route path="/admin/applicants" element={<AdminServiceHandoff />} />
                  <Route path="/admin/orientations" element={<AdminServiceHandoff />} />
                  <Route path="/admin/orientations/preview" element={<ProOrientationPreview />} />
                  <Route path="/admin/social" element={<AdminSocial />} />
                  <Route path="/admin/social-previews" element={<AdminSocialPreviews />} />
                  <Route path="/admin/social-approval" element={<AdminSocialApproval />} />
                  <Route path="/admin/ad-previews" element={<AdminCreativePreviews />} />
                  <Route path="/admin/creative-previews" element={<AdminCreativePreviews />} />
                  <Route path="/admin/demand" element={<AdminDemand />} />
                  <Route path="/admin/social-launch" element={<Navigate to="/admin/social" replace />} />
                  <Route path="/admin/nextdoor-verify" element={<AdminNextdoorVerify />} />
                  <Route path="/admin/documenso-templates" element={<AdminServiceHandoff />} />
                  <Route path="/admin/email-health" element={<AdminEmailHealth />} />
                  <Route path="/admin/sync-health" element={<AdminSyncHealth />} />
                  <Route path="/admin/email-gallery" element={<AdminEmailGallery />} />
                  <Route path="/admin/setup-check" element={<AdminServiceHandoff />} />
                  {/* Leads & Requests — waitlist, support requests, chatbot leads. */}
                  <Route path="/admin/leads" element={<AdminLeads />} />
                  {/* Google review → Pro bonus queue. */}
                  <Route path="/admin/reviews" element={<AdminReviews />} />
                  <Route path="/admin/reviews/import" element={<AdminReviewsImport />} />
                  {/* Capacity & hiring — fill %, ceiling dates, when to post the job. */}
                  <Route path="/admin/capacity" element={<AdminServiceHandoff />} />
                  <Route path="/onboarding/*" element={<Navigate to={`/apply${window.location.search}`} replace />} />
                  <Route path="/partner" element={<PartnerJoin />} />
                  <Route path="/apply" element={<Apply />} />
                  <Route path="/apply/finish" element={<ApplyForm finish />} />
                  <Route path="/apply/:service/*" element={<ApplyForm />} />
                  <Route path="/careers" element={<Navigate to={`/apply${window.location.search}`} replace />} />
                  <Route path="/pro/insurance" element={<ProInsuranceGuide />} />
                  {/* On-site job view: before-photo gate + walkaround add-on request. */}
                  {/* Public, token-authenticated add-on approval from the SMS link. */}
                  <Route path="/addon/:token" element={<AddonApproval />} />
                  <Route path="/admin/coi-review" element={<AdminServiceHandoff />} />
                  <Route path="/admin/insurance" element={<AdminServiceHandoff />} />
                  <Route path="/admin/tier-progression" element={<Navigate to="/admin/pro-pay" replace />} />
                  <Route path="/coming-soon" element={<ComingSoon />} />
                  <Route
                    path="/dashboard/notifications"
                    element={CUSTOMER_DASHBOARD_ENABLED ? <CustomerNotifications /> : <Navigate to="/" replace />}
                  />
                  <Route path="/add/:token" element={<AddTokenLanding />} />
                  {/* Printed door-hanger QR target. Never 404s — see src/lib/qr-codes.ts. */}
                  <Route path="/q/:code" element={<QrRedirect />} />
                  <Route path="/q" element={<QrRedirect />} />

                  {/* Post-visit SMS rating link — no login, identifier optional. */}
                  <Route path="/rate" element={<Rate />} />
                  <Route path="/redo" element={<Redo />} />
                  <Route path="/reserved" element={<Reserved />} />
                  <Route path="/reserve/confirm/phone/:token" element={<ReservePhoneConfirm />} />
                  <Route path="/reserve/confirm/:token" element={<ReserveConfirm />} />
                  <Route path="/lawn-size/:token" element={<LawnSizeConfirm />} />
                  <Route path="/cleaning-size/:token" element={<CleaningSizeConfirm />} />
                  <Route path="/member-guide" element={<MemberGuide />} />
                  <Route path="/dashboard/referrals" element={<QueryPreservingRedirect to="/refer" />} />
                  <Route path="/dashboard/how-it-works" element={<MemberGuide />} />
                  <Route path="/go/:id" element={<GoAsk />} />

                  {/* Public Pro badge verification — no login, ever. */}
                  <Route path="/verify/:token" element={<VerifyPro />} />
                  <Route path="/intake/:token" element={<ProIntake />} />
                  {/* Badge photo upload from the kit confirmation email — token only. */}
                  <Route path="/badge/:token" element={<BadgePhoto />} />
                  <Route path="/photo/:token" element={<BadgePhoto />} />
                  <Route path="/contract/:token" element={<ContractSign />} />
                  {/* Insurance certificate upload from the onboarding email — token only. */}

                  {/* Tidy Pro Portal — its own app shell, no site chrome. */}



                  <Route path="/pro/*" element={<ProRetired />} />
                  <Route path="/pro" element={<ProRetired />} />
                  <Route path="/coi/:token" element={<ProRetired />} />
                  <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </SiteGate>
              </SiteMotion>
            </RouteTracker>
          </BrowserRouter>
        </>
      </LanguageProvider>
      </Suspense>
    </HelmetProvider>
  </QueryClientProvider>
);

export default App;
