import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { hasPreviewAccess, redeemPreviewTokenFromUrl } from "@/lib/preview-access";
import { useEffect, useState, lazy, Suspense } from "react";
import { HelmetProvider } from "react-helmet-async";
import DeferredNotices from '@/components/DeferredNotices';
import { TooltipProvider } from "@/components/ui/tooltip";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { CUSTOMER_DASHBOARD_ENABLED } from "@/lib/dashboard-config";
import { capturePromoFromUrl } from "@/lib/promo";
import { captureUtmFromUrl } from "@/lib/utm";
import { captureLandingSourceFromUrl } from "@/lib/landing-source";
import { usePageViewTracking } from "@/hooks/usePageViewTracking";
import RouteFallback from "@/components/RouteFallback";
import SiteMotion from '@/components/motion/SiteMotion';
import { LazyMotion } from 'framer-motion';
import { MetaPixel } from "@/components/marketing/MetaPixel";
import ChatbotMount from "@/components/chatbot/ChatbotMount";
import HomeButton from "@/components/HomeButton";
import AppInstallHead from "@/components/AppInstallHead";
const AdminServiceHandoff=lazy(()=>import('@/components/admin/AdminServiceHandoff'));
const AdminToday=lazy(()=>import('@/pages/AdminToday'));
const AdminPaperwork=lazy(()=>import('@/pages/AdminPaperwork'));
const AdminHiringTriggers=lazy(()=>import('@/pages/AdminHiringTriggers'));
const AdminDigest=lazy(()=>import('@/pages/AdminDigest'));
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
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const SignupRedirect = lazy(() => import("./pages/SignupRedirect.tsx"));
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
const Neighbor = lazy(() => import("./pages/Neighbor.tsx"));

// Start the requested public route in parallel with visibility reads, not after them.
// This warms code only; the existing gate still decides whether anything is displayed.
if (typeof window !== 'undefined') {
  const path = window.location.pathname;
  if (path === '/' || path === '/founding') void import('./pages/Founding.tsx');
  else if (path === '/dashboard/plan') void import('./pages/DashboardPlan.tsx');
}


const CustomerLogin = lazy(() => import("./pages/CustomerLogin.tsx"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword.tsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.tsx"));
const DashboardIndex = lazy(() => import("./pages/DashboardIndex.tsx"));
const DashboardPlan = lazy(() => import("./pages/DashboardPlan.tsx"));
const DashboardServices = lazy(() => import("./pages/DashboardServices.tsx"));
const DashboardSchedule = lazy(() => import("./pages/DashboardSchedule.tsx"));
const DashboardVisit = lazy(() => import("./pages/DashboardVisit.tsx"));
const DashboardConfirmation = lazy(() => import("./pages/DashboardConfirmation.tsx"));
const Account = lazy(() => import("./pages/Account.tsx"));
const Billing = lazy(() => import("./pages/Billing.tsx"));
const Help = lazy(() => import("./pages/Help.tsx"));
const CheckoutSuccess = lazy(() => import("./pages/CheckoutSuccess.tsx"));
const CheckoutCanceled = lazy(() => import("./pages/CheckoutCanceled.tsx"));
const Welcome = lazy(() => import("./pages/Welcome.tsx"));
const AdminSetupCatalog = lazy(() => import("./pages/AdminSetupCatalog.tsx"));
const AdminTestZapier = lazy(() => import("./pages/AdminTestZapier.tsx"));
const ProRetired = lazy(() => import("./pages/ProRetired.tsx"));
const AdminProPay = lazy(() => import("./pages/AdminProPay.tsx"));
const AdminHealth = lazy(() => import("./pages/AdminHealth.tsx"));
const AdminChatbotKnowledge = lazy(() => import("./pages/AdminChatbotKnowledge.tsx"));
const AdminInbox = lazy(() => import("./pages/AdminInbox.tsx"));
const AdminCalendar = lazy(() => import("./pages/AdminCalendar.tsx"));
const AdminReschedules = lazy(() => import("./pages/AdminReschedules.tsx"));
const AdminPhotos = lazy(() => import("./pages/AdminPhotos.tsx"));
const ProMessages = lazy(() => import("./pages/pro/ProMessages.tsx"));
const AdminSchedule = lazy(() => import("./pages/AdminSchedule.tsx"));
const AdminKpis = lazy(() => import("./pages/AdminKpis.tsx"));
const AdminReservations = lazy(() => import("./pages/AdminReservations.tsx"));
const AdminLawnVerification = lazy(() => import("./pages/AdminLawnVerification.tsx"));
const LawnSizeConfirm = lazy(() => import("./pages/LawnSizeConfirm.tsx"));
const CleaningSizeConfirm = lazy(() => import("./pages/CleaningSizeConfirm.tsx"));
const MemberGuide = lazy(() => import("./pages/MemberGuide.tsx"));
const AdminFounding = lazy(() => import("./pages/AdminFounding.tsx"));
const AdminPipeline = lazy(() => import("./pages/AdminPipeline.tsx"));
const AdminPipelineRecord = lazy(() => import("./pages/AdminPipelineRecord.tsx"));
const AdminPipelineArchive = lazy(() => import("./pages/AdminPipelineArchive.tsx"));
const AdminEntitlements = lazy(() => import("./pages/AdminEntitlements.tsx"));
const Reserved = lazy(() => import("./pages/Reserved.tsx"));
const ReserveConfirm = lazy(() => import("./pages/ReserveConfirm.tsx"));
const AdminCommand = lazy(() => import("./pages/AdminCommand.tsx"));
const AdminAlertRules = lazy(() => import("./pages/AdminAlertRules.tsx"));
const AdminAlerts = lazy(() => import("./pages/AdminAlerts.tsx"));
const AdminOnboarding = lazy(() => import("./pages/AdminOnboarding.tsx"));
const AdminAgents = lazy(() => import("./pages/AdminAgents.tsx"));
const AdminProTracker = lazy(() => import("./pages/AdminProTracker.tsx"));
const SigningDay = lazy(() => import("./pages/admin/SigningDay"));
const AdminNotificationSettings = lazy(() => import("./pages/AdminNotificationSettings.tsx"));
const AdminCosts = lazy(() => import("./pages/AdminCosts.tsx"));
const AdminSiteStatus = lazy(() => import("./pages/AdminSiteStatus.tsx"));
const AdminLaunchDates = lazy(() => import("./pages/AdminLaunchDates.tsx"));
const AdminRoadmap = lazy(() => import("./pages/AdminRoadmap.tsx"));
const AdminServiceScope = lazy(() => import("./pages/AdminServiceScope.tsx"));
const AdminSizeReview = lazy(() => import("./pages/AdminSizeReview.tsx"));
const AdminEvidencePack = lazy(() => import("./pages/AdminEvidencePack.tsx"));
const AdminSocial = lazy(() => import("./pages/AdminSocial.tsx"));
const AdminDemand = lazy(() => import("./pages/AdminDemand.tsx"));
const AdminDocuments = lazy(() => import("./pages/AdminDocuments.tsx"));
const AdminLivingDocument = lazy(() => import("./pages/AdminLivingDocument.tsx"));
const AdminApplicants = lazy(() => import("./pages/AdminApplicants.tsx"));
const AdminEmailHealth = lazy(() => import("./pages/AdminEmailHealth.tsx"));
const AdminEmailGallery = lazy(() => import("./pages/AdminEmailGallery.tsx"));
const AdminSetupCheck = lazy(() => import("./pages/AdminSetupCheck.tsx"));
const AdminLeads = lazy(() => import("./pages/AdminLeads.tsx"));
const AdminReviews = lazy(() => import("./pages/AdminReviews.tsx"));
const AdminReviewsImport = lazy(() => import("./pages/AdminReviewsImport.tsx"));
const AdminCapacity = lazy(() => import("./pages/AdminCapacity.tsx"));
const AdminOrientations = lazy(() => import("./pages/AdminOrientations.tsx"));
const AdminNextdoorVerify = lazy(() => import("./pages/AdminNextdoorVerify.tsx"));
const Apply = lazy(() => import("./pages/Apply.tsx"));
const ApplyForm = lazy(() => import("./pages/apply/ApplyForm.tsx"));
const AdminApplications = lazy(() => import("./pages/AdminApplications.tsx"));
const AdminApplication = lazy(() => import("./pages/AdminApplication.tsx"));
const ProJobView = lazy(() => import("./pages/ProJobView.tsx"));
const AddonApproval = lazy(() => import("./pages/AddonApproval.tsx"));
const ProTierProgression = lazy(() => import("./pages/ProTierProgression.tsx"));
const ProReviewBonuses = lazy(() => import("./pages/ProReviewBonuses.tsx"));
const ProUploadCoi = lazy(() => import("./pages/ProUploadCoi.tsx"));
const ProInsuranceGuide = lazy(() => import("./pages/pro/ProInsuranceGuide.tsx"));
const ProOnboarding = lazy(() => import("./pages/ProOnboarding.tsx"));
const ProTraining = lazy(() => import("./pages/ProTraining.tsx"));
const ProOrientation = lazy(() => import("./pages/pro/ProOrientation.tsx"));
const ProOrientationSection = lazy(() => import("./pages/pro/ProOrientationSection.tsx"));
const ProOrientationPreview = lazy(() => import("./pages/pro/ProOrientationPreview.tsx"));
const ProEquipment = lazy(() => import("./pages/ProEquipment.tsx"));
const AdminCoiReview = lazy(() => import("./pages/AdminCoiReview.tsx"));
const AdminInsurance = lazy(() => import("./pages/AdminInsurance.tsx"));
const AdminTierProgression = lazy(() => import("./pages/AdminTierProgression.tsx"));
const CustomerNotifications = lazy(() => import("./pages/CustomerNotifications.tsx"));
const AddTokenLanding = lazy(() => import("./pages/AddTokenLanding.tsx"));
const QrRedirect = lazy(() => import("./pages/QrRedirect.tsx"));
const Rate = lazy(() => import("./pages/Rate.tsx"));
const VerifyPro = lazy(() => import("./pages/VerifyPro.tsx"));
const ProIntake = lazy(() => import("./pages/ProIntake.tsx"));
const BadgePhoto = lazy(() => import("./pages/BadgePhoto.tsx"));
const ContractSign = lazy(() => import("./pages/ContractSign.tsx"));
const CoiTokenUpload = lazy(() => import("./pages/CoiTokenUpload.tsx"));

/* Tidy Pro Portal — the installable app Pros work from day to day. */
const ProLanding = lazy(() => import("./pages/pro/ProLanding.tsx"));
const ProProof = lazy(() => import("./pages/pro/ProProof"));
const ProBook = lazy(() => import("./pages/pro/ProBook"));
const HiringDashboard = lazy(() => import("./pages/admin/HiringDashboard"));
const HiringFitReport = lazy(() => import("./pages/admin/HiringFitReport"));
const HiringScorecard = lazy(() => import("./pages/admin/HiringScorecard"));
const HiringSlots = lazy(() => import("./pages/admin/HiringSlots"));
const HiringOutbox = lazy(() => import("./pages/admin/HiringOutbox"));
const CandidateTextOrganizer = lazy(() => import("./pages/admin/CandidateTextOrganizer"));
const HiringInvite = lazy(() => import("./pages/admin/HiringInvite"));
const AdminMessages = lazy(() => import("./pages/admin/AdminMessages"));
const LifecycleSimulator = lazy(() => import("./pages/admin/LifecycleSimulator"));
const HiringContent = lazy(() => import("./pages/admin/HiringContent"));
const ProLogin = lazy(() => import("./pages/pro/ProLogin.tsx"));
const ProFirstRun = lazy(() => import("./pages/pro/ProFirstRun.tsx"));
const ProHome = lazy(() => import("./pages/pro/ProHome.tsx"));
const ProSchedule = lazy(() => import("./pages/pro/ProSchedule.tsx"));
const ProVisit = lazy(() => import("./pages/pro/ProVisit.tsx"));
const ProChecklist = lazy(() => import("./pages/pro/ProChecklist.tsx"));
const ProPhotos = lazy(() => import("./pages/pro/ProPhotos.tsx"));
const ProEarnings = lazy(() => import("./pages/pro/ProEarnings.tsx"));
const ProPayoutWeek = lazy(() => import("./pages/pro/ProPayoutWeek.tsx"));
const ProStatus = lazy(() => import("./pages/pro/ProStatus.tsx"));
const ProProfile = lazy(() => import("./pages/pro/ProProfile.tsx"));
const ProNotifications = lazy(() => import("./pages/pro/ProNotifications.tsx"));
const AdminProKits = lazy(() => import("./pages/AdminProKits.tsx"));
const AdminBadges = lazy(() => import("./pages/AdminBadges.tsx"));
const AdminProAssignments = lazy(() => import("./pages/AdminProAssignments.tsx"));

const queryClient = new QueryClient();
const loadMotionFeatures = () => import('@/components/motion/features').then(module => module.default);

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

const ALWAYS_OPEN_PREFIXES = ["/admin", "/apply", "/careers", "/login", "/forgot-password", "/reset-password", "/coming-soon", "/pro", "/pro/proof", "/add/", "/addon/", "/q/", "/neighbor", "/refer", "/rate", "/verify/", "/intake", "/coi", "/contract/", "/photo/", "/badge/", "/reserve/confirm/"];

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
  const isWhitelisted =
    publicProcessPathOpen(location.pathname) ||
    location.pathname === "/onboarding" || location.pathname.startsWith("/onboarding/") ||
    ALWAYS_OPEN_PREFIXES.some((p) => location.pathname.startsWith(p)) ||
    // Narrow carve-out: the conversion hops open for door-hanger arrivals only.
    doorhangerGateAllows(location.pathname, location.search, getLandingSource()) ||
    (hasReservationClaim() && DOORHANGER_OPEN_PREFIXES.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`)));
  if (isLoading || vis.isLoading || !previewChecked) return <RouteFallback />;
  // Paying members reach their dashboard and payment return pages while the site is off.
  if (MEMBER_OPEN_PREFIXES.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`))) {
    if (signedIn === null) return <RouteFallback />;
    if (memberPathOpen(location.pathname, signedIn)) return <>{children}</>;
  }
  const pageOn = pageAllowed(location.pathname, isLive, vis.data, vis.isError);
  if (location.pathname.startsWith("/founding")) return pageOn || hasPreview ? <>{children}</> : <AdminSiteGate>{children}</AdminSiteGate>;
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

/** The chat widget loads once the page is idle, so it never delays first paint. */
const DeferUntilIdle = ({ children }: { children: React.ReactNode }) => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let idleId = 0;
    const deferredWindow = window as Window & { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void };
    const timer = window.setTimeout(() => {
      if (deferredWindow.requestIdleCallback) idleId = deferredWindow.requestIdleCallback(() => setReady(true));
      else setReady(true);
    }, 8000);
    return () => { clearTimeout(timer); if (idleId) deferredWindow.cancelIdleCallback?.(idleId); };
  }, []);
  return ready ? <>{children}</> : null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <HelmetProvider>
      <Suspense fallback={<RouteFallback />}>
      <LanguageProvider>
        <LazyMotion features={loadMotionFeatures}>
        <TooltipProvider>
          <DeferredNotices />
          <BrowserRouter>
            <PromoCaptureWatcher />
            <DoorhangerRescue />
            <AppInstallHead />

            <DeferUntilIdle>
              <MetaPixel />
            </DeferUntilIdle>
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
                  {/* Car Care is the product name; /car-detailing stays the canonical URL. */}
                  <Route path="/shine-complete" element={<CarDetailing />} />

                  <Route path="/bundle" element={<Bundle />} />

                  {/* Short-slug aliases → canonical landing pages */}
                  <Route path="/cleaning" element={<QueryPreservingRedirect to="/house-cleaning" />} />
                  <Route path="/lawn" element={<QueryPreservingRedirect to="/lawn-care" />} />
                  <Route path="/detail" element={<QueryPreservingRedirect to="/car-detailing" />} />

                  <Route path="/signup" element={<SignupRedirect />} />
                  <Route path="/referral" element={<ReferralRedirect />} />
                  <Route path="/refer" element={<Refer />} />
                  <Route path="/founding" element={<Founding />} />
                  <Route path="/car-care" element={<QueryPreservingRedirect to="/car-detailing" />} />
                  <Route path="/neighbor" element={<Neighbor />} />
                  <Route path="/thank-you" element={<ThankYou />} />
                  <Route path="/terms" element={<Terms />} />
                  <Route path="/privacy" element={<Privacy />} />

                  {/* Customer Dashboard System */}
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

                  {/* Phase 2 one-time admin bootstrap. Remove after use. */}
                  <Route path="/admin/setup-catalog" element={<AdminServiceHandoff />} />
                  {/* Phase 6 Zapier event tester. Remove after wiring complete. */}
                  <Route path="/admin/test-zapier" element={<AdminServiceHandoff />} />
                  {/* Phase 8 integration health dashboard. */}
                  <Route path="/admin/members" element={<AdminServiceHandoff />} />
                  <Route path="/admin/digest" element={<AdminDigest />} />
                  <Route path="/admin/qr" element={<AdminQr />} />
                  <Route path="/admin/health" element={<AdminHealth />} />
                  <Route path="/admin/pro-pay" element={<AdminProPay />} />
                  <Route path="/admin/applications" element={<AdminApplications />} />
                  <Route path="/admin/applications/:id" element={<AdminApplication />} />
                  {/* Chatbot knowledge editor (admins only). */}
                  <Route path="/admin/chatbot-knowledge" element={<AdminChatbotKnowledge />} />
                  {/* Unified support inbox (SMS + web), admins only. */}
                  <Route path="/admin/inbox" element={<AdminInbox />} />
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
                  <Route path="/admin/paperwork" element={<AdminPaperwork />} />
                  <Route path="/admin/hiring-triggers" element={<AdminHiringTriggers />} />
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
                  <Route path="/admin/service-scope" element={<AdminServiceScope />} />
                  <Route path="/admin/size-review" element={<AdminSizeReview />} />
                  <Route path="/admin/evidence-pack" element={<AdminEvidencePack />} />
                  <Route path="/admin/documents" element={<AdminDocuments />} />
                  <Route path="/admin/documents/:slug" element={<AdminLivingDocument />} />
                  <Route path="/admin/applicants" element={<AdminServiceHandoff />} />
                  <Route path="/admin/orientations" element={<AdminServiceHandoff />} />
                  <Route path="/admin/orientations/preview" element={<AdminServiceHandoff />} />
                  <Route path="/admin/social" element={<AdminSocial />} />
                  <Route path="/admin/demand" element={<AdminDemand />} />
                  <Route path="/admin/social-launch" element={<Navigate to="/admin/social" replace />} />
                  <Route path="/admin/nextdoor-verify" element={<AdminNextdoorVerify />} />
                  <Route path="/admin/documenso-templates" element={<AdminServiceHandoff />} />
                  <Route path="/admin/email-health" element={<AdminEmailHealth />} />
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
                  <Route path="/reserve/confirm/:token" element={<ReserveConfirm />} />
                  <Route path="/lawn-size/:token" element={<LawnSizeConfirm />} />
                  <Route path="/cleaning-size/:token" element={<CleaningSizeConfirm />} />
                  <Route path="/member-guide" element={<MemberGuide />} />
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
        </TooltipProvider>
        </LazyMotion>
      </LanguageProvider>
      </Suspense>
    </HelmetProvider>
  </QueryClientProvider>
);

export default App;
