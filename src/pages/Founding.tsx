import { REFERRAL_COPY } from "@/lib/referralRewards";
import "@/styles/route-surfaces.css";
import "@/styles/art-direction.css";
import { isInternalDevice } from "@/lib/internalDevice";
import { pushEvent } from "@/lib/tracking";
import { fetchFoundingPrices, installFoundingTracker, setTrackerContext, setTrackerToken, track } from "@/lib/foundingTracker";
import { REFERRAL_CODE_PATTERN, FOUNDING_CREDIT } from "@/lib/referralShare";
import { isAdVisitor, isInAppBrowser, AD_FIRST_ENABLED, AD_FROM, CAR_FROM } from "@/lib/adFirstScreen";
import { FOUNDING_OFFER_V2, FOUNDING_OFFER_V2_COPY, FOUNDING_HERO_V3 } from "@/lib/foundingOffer";
import FoundingHeroV3 from "@/components/founding/FoundingHeroV3";
import { FvHeader, FvSubbar, FvTitle, FvFooter, FvServices, FvQuote, FvBookSummary, FvWelcome, FvTrust, type FvSvc } from "@/components/founding/FoundingV5";
import ReferralShareCard from "@/components/founding/ReferralShareCard";
import { NextdoorShareWhenOn } from "@/components/founding/NextdoorShareBlock";
import { clearFoundingShell, staticAdOtherTapped, staticAdShownMs, takeStaticAdPick } from "@/lib/adFirstShell";
import { BAR_TRUST, CONTACT, afterHoursLine, HIGHEST_VALUE, HOLD, highestValueKey, META_LINE, RESERVE_CTA, RESERVE_FORM, ZERO_TODAY, BOOKING_STEP, keepCoveredDay, isMetaSrc, nextSteps, perVisitLine, GIVEAWAY, RATE_LOCK, entersGiveaway, priceScarcityLine, SCARCITY_SWITCH } from "@/lib/foundingReserve";
import { useFeatureSwitch } from "@/hooks/useFeatureSwitch";
import { AppreciationAsk, useAppreciationLive } from "@/components/appreciation/Appreciation";
import type { AppreciationCategory } from "@/lib/appreciation";
import { splitFullName } from "@/lib/fullName";
import { DEFAULT_CADENCE, DEFAULT_SIZE, FLOW, bathNote, canSkipSizes, QUOTE_FROM_SIZE, reselectCounter } from "@/lib/foundingFlow";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScopeFull } from "@/components/scope/ServiceScope";
import { openTidyChat } from "@/lib/chatLauncher";
import { CareContact, HoldPrice, PriceFaq, PriceIncluded, PriceReviews, ReserveHeader, GiveawayBanner, AdFirstScreen, PriceScarcity, TrustBand, useCareOpen } from "@/components/founding/ReserveConversion";
import CheckoutComplete from '@/components/dashboard/CheckoutComplete';
import AccountActivationCard, { type AccountState } from '@/components/founding/AccountActivationCard';
import { MEMBER_PREFILL_KEY, MEMBER_ADD_SRC } from '@/lib/memberAdd';
import HeardFromField from '@/components/HeardFromField';
import { validHeardFrom } from '@/lib/heard-from';
/**
 * /founding — the door-hanger landing page. Price first, reserve second.
 * Mobile-first, bilingual through the shared t() layer, every load logged.
 */
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ScopeSummary, ScopeAcceptChecks, SpigotQuestion, OutletQuestion, allScopeChecked, checkboxText } from "@/components/scope/ServiceScope";
import { ConsentCheckbox, ConsentContinue } from "@/components/scope/ConsentCheckbox";
import { validateBookingConsents } from "@/lib/booking-consent";
import { groupsFor, recordScopeAcceptance, warmReserve, type ScopeGroup } from "@/lib/serviceScope";
import { Link, useSearchParams } from "react-router-dom";
import { bookingEventId, leadEventId, metaBrowserIds, metaFunnelStep, metaTags, metaTrack } from "@/lib/metaPixel";
import { Helmet } from "react-helmet-async";
import { useLanguage } from "@/contexts/LanguageContext";
import { useFoundingCounts } from "@/hooks/useFoundingCounts";
import { useGoogleListing, shortName, pickReview, formatRating } from "@/lib/googleReviews";
import { FOUNDING_ZIPS, FOUNDING_CAP, FOUNDING_BENEFITS, startsLine, carVisitsLine, publicLaunchDate } from "@/lib/launch";
import { useLaunchConfig } from "@/hooks/useLaunchConfig";
import { lookupKeyFor, cleaningSizeFromRange, cleaningAnnualCents, CLEANING_MONTHLY, cleaningBand, VISITS_PER_MONTH, BILLED_MONTHLY, SIZE_PRICES, type CleaningSize, type CanonCadence, type CanonSize, type SizeSelection } from "@/lib/pricing-canon";
import FoundingSizeEditor from '@/components/FoundingSizeEditor';
import { MembershipCard, MembershipCardBar, type MembershipCardData } from '@/components/founding/MembershipCard';
import { StepTitle } from '@/components/founding/FunnelParts';
import { CARD, STORY, stepTitle, welcomeLine } from '@/lib/membershipCard';
import '@/styles/founding-membership.css';
import '@/styles/brand-system.css';
import '@/styles/founding-flow.css';
import '@/styles/founding-layout.css';
import FoundingCompactHeader from '@/components/FoundingCompactHeader';
import { FOUNDING_STEPS, furthestOpenStep, canOpenStep, stepHash } from '@/lib/foundingSteps';
import { firstMissingSizeService } from '@/lib/foundingSizeEditor';
import CleaningWalkthroughSlots from '@/components/CleaningWalkthroughSlots';
import { Button } from '@/components/ui/button';
import { GIFT_ELIGIBLE_ADDONS } from "@/lib/addon-catalog";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import { supabase } from "@/integrations/supabase/client";
import { useBookingDays } from "@/hooks/useBookingDays";
import LanguageToggle from "@/components/LanguageToggle";
import TidyLogo from "@/components/TidyLogo";
import Reveal from "@/components/motion/Reveal";
import AnimatedNumber from "@/components/motion/AnimatedNumber";
import StarBurst from "@/components/motion/StarBurst";
import { Switch } from "@/components/ui/switch";
import mobile1536Avif from "@/assets/founding-exterior-mobile-1536.avif.asset.json";
import mobile1536Webp from "@/assets/founding-exterior-mobile-1536.webp.asset.json";
import mobile828Avif from "@/assets/founding-exterior-mobile-828.avif.asset.json";
import mobile1080Avif from "@/assets/founding-exterior-mobile-1080.avif.asset.json";
import mobile1080Webp from "@/assets/founding-exterior-mobile-1080.webp.asset.json";
import mobile1170Avif from "@/assets/founding-exterior-mobile-1170.avif.asset.json";
import mobile1290Avif from "@/assets/founding-exterior-mobile-1290.avif.asset.json";
import mobile828Webp from "@/assets/founding-exterior-mobile-828.webp.asset.json";
import mobile1170Webp from "@/assets/founding-exterior-mobile-1170.webp.asset.json";
import mobile1290Webp from "@/assets/founding-exterior-mobile-1290.webp.asset.json";
import exteriorPhoto from "@/assets/founding-exterior-reference-1536.webp";
import exteriorSmall from "@/assets/founding-exterior-reference-600.webp";
import exteriorAvifSmall from '@/assets/founding-exterior-600.avif.asset.json';
import exteriorAvifMedium from '@/assets/founding-exterior-1000.avif.asset.json';
import exteriorAvifLarge from '@/assets/founding-exterior-1536.avif.asset.json';
import livingRoomAsset from "@/assets/brand/cleaning-kitchen-desktop-1000.webp.asset.json";
import tropicalLawnAsset from "@/assets/brand/lawn-florida-card-800.webp.asset.json";
import planCleaning from "@/assets/founding-objects/plan-cleaning.webp";
import planCleaning600 from "@/assets/founding-objects/plan-cleaning-600.webp";
import planLawn from "@/assets/founding-objects/plan-lawn.webp";
import planLawn600 from "@/assets/founding-objects/plan-lawn-600.webp";
import planCar from "@/assets/founding-objects/plan-car.webp";
import planCar600 from "@/assets/founding-objects/plan-car-600.webp";
import objHouse from "@/assets/founding-objects/house-v2.webp";
import objLawn from "@/assets/founding-objects/lawn-v2.webp";
import objCar from "@/assets/founding-objects/car-v2.webp";
import suvThumbAsset from "@/assets/brand/car-detail-card-800.webp.asset.json";
import tileCleaningImg from "@/assets/hanger/hanger-house.webp";
import tileLawnImg from "@/assets/hanger/hanger-lawn.webp";
import tileCarImg from "@/assets/hanger/hanger-car.webp";
import heroDayDesktop from "@/assets/brand/bundle-home-car-desktop.webp.asset.json";
import heroDayMobile from "@/assets/brand/bundle-home-car-mobile.webp.asset.json";
import skyMask from "@/assets/brand/founding-sky-mask.webp.asset.json";
import cloudDrift from "@/assets/brand/founding-cloud-drift.webp.asset.json";
// Hero source set: the real photo, always the base.
const MOBILE_SIZES = "(max-width: 390px) 585px, 150vw";
// Palm fronds that catch the breeze, in percent of the photo: centre x/y, half width/height, pivot x/y (where the frond joins the crown), degrees.
const HERO_FRONDS: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
  [36.4, 28.3, 2.2, 1.9, 38.9, 30.4, 3.2],
  [39.4, 27.9, 1.3, 2.1, 40, 30.8, 2.6],
  [36.9, 36, 1.5, 2.9, 38.6, 33.4, 3],
  [43.5, 27.9, 1.4, 2.2, 42.6, 31, 2.8],
  [43.4, 42.4, 1.6, 2.4, 42.6, 45.2, 2.4],
  [75.5, 6.6, 4.6, 3.2, 82.5, 4, 1.4],
];
const HERO_LIT = {
  mAvif: `${mobile828Avif.url} 828w, ${mobile1080Avif.url} 1080w, ${mobile1170Avif.url} 1170w, ${mobile1290Avif.url} 1290w, ${mobile1536Avif.url} 1536w`,
  mWebp: `${mobile828Webp.url} 828w, ${mobile1080Webp.url} 1080w, ${mobile1170Webp.url} 1170w, ${mobile1290Webp.url} 1290w, ${mobile1536Webp.url} 1536w`,
  avif: `${exteriorAvifSmall.url} 600w, ${exteriorAvifMedium.url} 1000w, ${exteriorAvifLarge.url} 1536w`,
  webp: `${exteriorSmall} 600w, ${exteriorPhoto} 1536w`,
};
const heroSources = (set: typeof HERO_LIT, when = "") => (<>
  <source media={`${when ? `${when} and ` : ""}(max-width:767px)`} type="image/avif" sizes={MOBILE_SIZES} srcSet={set.mAvif} />
  <source media={`${when ? `${when} and ` : ""}(max-width:767px)`} type="image/webp" sizes={MOBILE_SIZES} srcSet={set.mWebp} />
  <source media={when || undefined} type="image/avif" sizes="100vw" srcSet={set.avif} />
  {when && <source media={when} type="image/webp" sizes="100vw" srcSet={set.webp} />}
</>);
const REDUCED = "(prefers-reduced-motion: reduce)";
const heroMotionOk = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && !window.matchMedia(REDUCED).matches;
const livingRoom = livingRoomAsset.url, tropicalLawn = tropicalLawnAsset.url, suvThumb = suvThumbAsset.url;
const addonPhotos = import.meta.glob<string>("/src/assets/founding-addons/*.jpg", { eager: true, import: "default" });
import { ArrowLeft, ArrowRight, CalendarDays, Camera, CarFront, Check, ChevronRight, Plus, Clock3, Gift, Home, Leaf, LockKeyhole, Menu, ShieldCheck, Sparkles, Star, UserRoundCheck, Users, X } from "lucide-react";
import { usePageOpen } from "@/hooks/usePageOpen";
import { CheckoutStepper, CheckoutBand } from "@/components/dashboard/CheckoutShell";
import { canShowPriceTextPrompt, isBotUserAgent } from "@/lib/foundingConversion";
import { partnerFor, hoodFor, heardFromSrc, partnerBanner } from "@/lib/partners";
import { priceLine, totalLine, visitsPerMonth } from "@/lib/priceDisplay";
import { useServiceAvailability } from "@/hooks/useServiceAvailability";
import { availabilityLines } from "../../supabase/functions/_shared/service-availability";
import { parseFoundingLink, linkIsPriced } from "@/lib/foundingLink";
import { toEstimate, withTurfCheck, ESTIMATE_NOTE, TURF_CHECKS, TURF_CHECK_QUESTION, type AddressEstimate } from "@/lib/addressEstimate";
import { useCarBooking } from "@/hooks/useCarBooking";
import CarWaitlist, { CAR_SOON } from "@/components/CarWaitlist";
import FoundingFaqDrawer from "@/components/FoundingFaqDrawer";
import LegalRow from "@/components/trust/LegalRow";
import { TRUST_BADGES } from "@/lib/brand";
import { FirstVisitBand, TrustMarquee } from "@/components/founding/TrustPass";
import ProofBar from "@/components/ProofBar";
import Stars from "@/components/founding/Stars";
import faceClean6 from "@/assets/founding-faces/founding-face-clean-600.webp.asset.json";
import faceClean12 from "@/assets/founding-faces/founding-face-clean-1200.webp.asset.json";
import lawnCard6 from "@/assets/founding-step-lawn-600.webp";
import lawnCard12 from "@/assets/founding-step-lawn-1200.webp";
const faceLawn6 = { url: lawnCard6 }, faceLawn12 = { url: lawnCard12 };
import { FoundingCompare, AfterReserveSteps, FoundingReviewStrip, ConciergeNote, PlanIncluded } from "@/components/founding/FoundingTrust";
import { heroSubline, visitsHeadline, FIRST_VISITS_LINE, AFTER_RESERVE, CAR_CHIP, CAR_CARD, fromPriceDetail, reviewExcerpts, SERVICE_CARD, foundingCounter, showsRemaining, bundleNudge, STEP_BAR, STEPS_COPY, typicalBaths, aboutVisits } from "@/lib/foundingTrust";
const FoundingBelow = lazy(() => import("@/components/founding/FoundingBelow"));

type Svc = "cleaning" | "lawn" | "detailing";
type Step = "zip" | "services" | "sizes" | "price" | "reserve" | "done";
type Lawn = 1 | 2 | 3 | "quote";
type State = {
  zip: string; src: string; step: Step; services: Svc[];
  beds: string; baths: string; lawn: Lawn | null; car: CanonSize | null;
  cleaningRange?: SizeSelection | null; yearly?: boolean;
  walkthroughSlot?: string;
  heardFrom?: string; priceSeen?: boolean; estimate?: AddressEstimate | null;
  editingService?: Svc; bathsSet?: boolean; edited?: boolean; defaultsLogged?: boolean; sizeChoices?: Svc[]; frequencyChoices?: Svc[]; completedSizes?: Svc[];
  cadence: Record<"cleaning" | "lawn", CanonCadence>; gifts: string[];
  first: string; last: string; name?: string; email: string; phone: string; street: string; sms: boolean; emailOpt?: boolean;
  day: string; time: "morning" | "afternoon";
  altDays?: string[]; absence?: "ask" | "alternate" | "reschedule";
  appreciation?: AppreciationCategory | null;
};
const KEY = "tidy.founding.v1";
const SID = "tidy.founding.sid";
const PRICE_PROMPT_KEY = "tidy.founding.pricePromptShown";
const RESERVATION_KEY = "tidy.founding.reservationComplete";
const REF_KEY = "tidy.ref";
const isHangerSrc = (src: string) => /^hanger-/i.test(src);
/** Recovery and quote links: ZIP + services open the sizes; cadence and sizes (cad, cs, cb, ls) open the price. */
function fromLink(params: URLSearchParams, src: string): State | null {
  const link = parseFoundingLink(params, FOUNDING_ZIPS as readonly string[]);
  if (!link) return null;
  const base = blank(link.zip, src);
  const services = link.services as Svc[];
  if (!services.length) return base;
  const has = (svc: Svc) => services.includes(svc);
  const priced = linkIsPriced(link);
  return {
    ...base, services, step: priced ? "price" : "sizes", street: link.street ?? "",
    cleaningRange: has("cleaning") ? link.cleaningRange ?? DEFAULT_SIZE.cleaning : undefined, baths: has("cleaning") ? link.baths ?? typicalBaths(typeof link.cleaningRange === "number" ? link.cleaningRange : DEFAULT_SIZE.cleaning) : "",
    lawn: has("lawn") ? link.lawn ?? DEFAULT_SIZE.lawn : null, car: has("detailing") ? link.car ?? 1 : null,
    cadence: { cleaning: link.cadence.cleaning ?? base.cadence.cleaning, lawn: link.cadence.lawn ?? base.cadence.lawn },
    // Add-ons from the conversation (gift picks) ride along; only keys eligible for the chosen services are kept.
    gifts: (link.gifts ?? []).filter((k) => GIFT_ELIGIBLE_ADDONS.some((a) => a.key === k && services.includes(a.service as Svc))).slice(0, services.length >= 3 ? 2 : services.length === 2 ? 1 : 0),
    // Unpriced links still open with the pre-filled size and every-2-weeks choice, so the price is one tap away.
    ...(priced ? { sizeChoices: services, frequencyChoices: services, completedSizes: services, priceSeen: true } : { sizeChoices: services.filter(x => x !== "detailing") }),
  };
}
/** A signed-in member adding a service from the Customer Center: their booking details ride in this tab's
 * sessionStorage (never the URL), so they are not typed again. Read once, then removed. */
function withMemberPrefill(st: State, src: string): State {
  if (src !== MEMBER_ADD_SRC) return st;
  try {
    const raw = sessionStorage.getItem(MEMBER_PREFILL_KEY);
    if (!raw) return st;
    sessionStorage.removeItem(MEMBER_PREFILL_KEY);
    const p = JSON.parse(raw) as { name?: string; email?: string; phone?: string; street?: string; sms?: boolean };
    return { ...st, name: p.name ?? st.name, email: p.email ?? st.email, phone: p.phone ?? st.phone, street: p.street ?? st.street, sms: p.sms ?? st.sms };
  } catch { return st; }
}
/** Home price finder (Dec 23 2026): ?svc=l&ls=3&cad=l:biweekly with no ZIP yet keeps the size and frequency picked there. */
function presetSizes(params: URLSearchParams): Partial<State> {
  const z = FOUNDING_ZIPS[0] as string;
  const p = new URLSearchParams(params); p.set("zip", z);
  const link = parseFoundingLink(p, FOUNDING_ZIPS as readonly string[]);
  if (!link || !["cad", "cs", "ls", "ds"].some(k => params.has(k))) return {};
  const out: Partial<State> = {};
  if (link.cleaningRange) { out.cleaningRange = link.cleaningRange; out.baths = link.baths ?? typicalBaths(link.cleaningRange as number); }
  if (link.lawn) out.lawn = link.lawn;
  if (link.car) out.car = link.car;
  const sized = (["cleaning", "lawn", "detailing"] as Svc[]).filter(x => x === "cleaning" ? !!link.cleaningRange : x === "lawn" ? !!link.lawn : !!link.car);
  if (sized.length) out.sizeChoices = sized;
  const cadSet = (["cleaning", "lawn"] as Svc[]).filter(x => !!link.cadence[x as "cleaning" | "lawn"]);
  if (cadSet.length) out.frequencyChoices = cadSet;
  if (link.cadence.cleaning || link.cadence.lawn) out.cadence = { cleaning: link.cadence.cleaning ?? "biweekly", lawn: link.cadence.lawn ?? "biweekly" };
  return out;
}
/** A quote link (it names sizes or cadence) always wins over an older saved visit in this tab. */
const isQuoteLink = (params: URLSearchParams) => ["cad", "cs", "ls", "ds"].some(k => params.has(k));
const BUNDLE_SHIMMER_KEY = "tidy.founding.bundleShimmer";
const SVCS: Svc[] = ["cleaning", "lawn", "detailing"];
const SVC_LABEL: Record<Svc, string> = { cleaning: "House Cleaning", lawn: "Lawn Care", detailing: "Car Care" };
const CAD_LABEL: Record<CanonCadence, string> = { monthly: "Once a month", biweekly: "Every 2 weeks", weekly: "Weekly" };
const isZip = (z: string) => (FOUNDING_ZIPS as readonly string[]).includes(z);

const blank = (zip: string, src: string): State => ({
  zip, src, step: zip ? "services" : "zip", services: [], beds: "", baths: "", lawn: null, car: null,
  cadence: { cleaning: DEFAULT_CADENCE, lawn: DEFAULT_CADENCE }, gifts: [], first: "", last: "", email: "", phone: "", street: "", sms: false, day: "", time: "morning",
});

/** Pre-filled size and bathrooms for selected services with no choice yet (Size 2 home, Standard lawn; once a month is already the cadence default). Still editable; Tidy confirms the size before any charge. */
function defaultChoices(o: State, list: Svc[]): Partial<State> {
  if (o.priceSeen && o.completedSizes === undefined) return {};
  const chosen = new Set(o.sizeChoices ?? []);
  const patch: Partial<State> = {};
  if (list.includes("cleaning") && !chosen.has("cleaning")) {
    chosen.add("cleaning");
    if (o.cleaningRange !== "quote") { patch.cleaningRange = DEFAULT_SIZE.cleaning; patch.baths = o.bathsSet && o.baths ? o.baths : typicalBaths(DEFAULT_SIZE.cleaning); }
    else if (!o.baths) patch.baths = "1";
  }
  if (list.includes("lawn") && !chosen.has("lawn")) {
    chosen.add("lawn");
    if (o.lawn !== "quote") patch.lawn = DEFAULT_SIZE.lawn;
  }
  if (chosen.size !== (o.sizeChoices?.length ?? 0)) patch.sizeChoices = [...chosen] as Svc[];
  return patch;
}

/** Step-2 bundle bar: the offer, then a one-tap add for the other service, then unlocked. The shimmer plays once per visit. */
function FoundingBundleCallout({ selected, lang, onAdd }: { selected: readonly string[]; lang: "en" | "es"; onAdd: (service: "cleaning" | "lawn") => void }) {
  const played = useMemo(() => {
    try { return sessionStorage.getItem(BUNDLE_SHIMMER_KEY) === "1"; } catch { return false; }
  }, []);
  useEffect(() => {
    if (!played) { try { sessionStorage.setItem(BUNDLE_SHIMMER_KEY, "1"); } catch { /* ok */ } }
  }, [played]);
  const nudge = bundleNudge(selected, lang);
  return <div className={`founding-bundle-callout is-${nudge.state} ${nudge.state === 'unlocked' ? 'is-unlocked' : ''}${played ? ' is-shimmer-once' : ''}`} data-testid="founding-bundle-bar" data-state={nudge.state} role="status" aria-live="polite">
    {nudge.state === 'unlocked' ? <Check aria-hidden="true" /> : <Gift aria-hidden="true" />}
    <span key={nudge.state} className="founding-bundle-text"><small>{STORY.better[lang]}</small>{nudge.text}</span>
    {nudge.add && <button type="button" className="founding-bundle-add" data-testid="founding-bundle-add" onClick={() => onAdd(nudge.add!)}>{nudge.cta}</button>}
  </div>;
}

function sessionId() {
  try {
    let s = sessionStorage.getItem(SID);
    if (!s) {
      // Speed tests, crawlers and automated browsers are tagged so the database marks them as test visits.
      const bot = navigator.webdriver || isBotUserAgent(navigator.userAgent) || /bot|crawl|spider|preview/i.test(navigator.userAgent);
      s = (bot ? "qa-bot-" : "") + crypto.randomUUID(); sessionStorage.setItem(SID, s);
    }
    return s;
  } catch { return "nostorage-" + Math.random().toString(36).slice(2, 12); }
}
function logEvent(event: string, s: Partial<State>, lang: string, step?: string) {
  if (isInternalDevice()) return; // owner devices write no funnel rows
  void supabase.from("founding_events" as never).insert({
    session_id: sessionId(), event, step: step ?? null, src: s.src?.slice(0, 60) || null,
    zip: s.zip && /^\d{5}$/.test(s.zip) ? s.zip : null, lang,
    user_agent: navigator.userAgent.slice(0, 300),
  } as never).then(({ error }) => { if (error) console.warn("[founding] log", error.message); });
}

/** Monthly prices by lookup_key, read from Stripe; cached amounts on failure. */
function usePrices() {
  const [prices, setPrices] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    // Direct public call: skips the auth session lock that can abort supabase.functions.invoke on a busy page.
    const direct = async () => {
      const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/founding-prices`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` } });
      if (!r.ok) return { data: null, error: new Error(`HTTP ${r.status}`) };
      return { data: await r.json(), error: null };
    };
    void fetchFoundingPrices(direct).then(setPrices);
  }, []);
  return prices;
}

export default function Founding() {
  const [heroMotion] = useState(heroMotionOk);
  // Start only after the decoded photo has painted; pause offscreen/hidden tabs.
  useEffect(() => {
    const hero = document.querySelector<HTMLElement>('#root header.founding-landing-hero');
    const photo = hero?.querySelector<HTMLImageElement>('.founding-hero-photo');
    if (!hero || !photo) return;
    let disposed = false;
    let frame = 0;
    let visible = true;
    const pause = () => { hero.dataset.offscreen = !visible || document.hidden ? 'true' : 'false'; };
    const fx = hero.querySelector<HTMLElement>('.founding-hero-fx');
    // Map the overlay to the photo's painted rect (object-fit: cover) so the sky and frond layers line up.
    const place = () => {
      if (!fx) return;
      const w = hero.clientWidth, h = hero.clientHeight, s = Math.max(w / 1536, h / 1024);
      const [px, py] = getComputedStyle(photo).objectPosition.split(' ').map(v => (parseFloat(v) || 50) / 100);
      const dw = 1536 * s, dh = 1024 * s;
      Object.assign(fx.style, { width: `${dw}px`, height: `${dh}px`, left: `${(w - dw) * px}px`, top: `${(h - dh) * py}px` });
    };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    ro?.observe(hero);
    const start = () => {
      if (disposed) return;
      place();
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (disposed) return;
          // Palm fronds only: each frond is its own small patch of the photo, cut on whole source pixels so it sits exactly on the
          // base, and turns about the point where it joins the crown. The trunk and everything else never move.
          const nw = photo.naturalWidth, nh = photo.naturalHeight;
          // Draw the whole photo scaled to its layout size first: a high-density source's bitmap is larger than naturalWidth, so cropping it directly would cut the wrong region.
          const whole = document.createElement('canvas');
          whole.width = nw; whole.height = nh;
          if (nw) whole.getContext('2d')?.drawImage(photo, 0, 0, nw, nh);
          if (nw) hero.querySelectorAll<HTMLElement>('.founding-hero-frond').forEach((el, i) => {
            const canvas = el.querySelector('canvas');
            const [cx, cy, rx, ry, ox, oy, amp] = (el.dataset.frond ?? '').split(',').map(Number);
            if (!canvas || !rx) return;
            const sx = Math.max(0, Math.floor((cx - rx) / 100 * nw)), sy = Math.max(0, Math.floor((cy - ry) / 100 * nh));
            const sw = Math.min(nw - sx, Math.ceil(rx * 2 / 100 * nw)), sh = Math.min(nh - sy, Math.ceil(ry * 2 / 100 * nh));
            canvas.width = sw; canvas.height = sh;
            canvas.getContext('2d')?.drawImage(whole, sx, sy, sw, sh, 0, 0, sw, sh);
            Object.assign(el.style, { left: `${sx / nw * 100}%`, top: `${sy / nh * 100}%`, width: `${sw / nw * 100}%`, height: `${sh / nh * 100}%` });
            canvas.style.transformOrigin = `${(ox / 100 * nw - sx) / sw * 100}% ${(oy / 100 * nh - sy) / sh * 100}%`;
            canvas.style.setProperty('--a', `${amp}deg`);
            canvas.style.animationDelay = `${(cx * 0.03 + i * 0.07).toFixed(2)}s`;
          });
          hero.dataset.breezeReady = 'true';
        });
      });
    };
    void photo.decode().then(start).catch(() => {});
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      pause();
    });
    io?.observe(hero);
    document.addEventListener('visibilitychange', pause);
    pause();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener('visibilitychange', pause);
    };
  }, []);
  // The instant first screen from index.html hands over in the same frame this page mounts.
  useLayoutEffect(() => { clearFoundingShell(); }, []);
  // The static hero painted by index.html stays on top until this page's own photo is ready.
  useEffect(() => {
    const shell = document.getElementById('tidy-static-hero');
    if (!shell) return;
    const photo = Array.from(document.querySelectorAll<HTMLImageElement>('header.founding-landing-hero img')).find(img => !shell.contains(img));
    const remove = () => shell.remove();
    if (!photo || photo.complete) { remove(); return; }
    photo.addEventListener('load', remove, { once: true });
    const timer = window.setTimeout(remove, 1500);
    return () => { photo.removeEventListener('load', remove); window.clearTimeout(timer); };
  }, []);
  const { t, language, setLanguage } = useLanguage();
  const isPageOpen = usePageOpen();
  const [params] = useSearchParams();
  const heroV3 = FOUNDING_HERO_V3 || params.get("hero") === "v3";
  const heroV3Offer = FOUNDING_OFFER_V2 || params.get("hero") === "v3";
  const [v3Other, setV3Other] = useState(false);
  // Owner, Dec 23 2026: the v5 "See my price" flow is the founding page. ?flow=classic shows the previous one.
  const v5 = params.get("flow") !== "classic";
  const urlSrc = params.get("src") ?? "";
  const [s, setS] = useState<State>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) || "null") as State | null;
      const custom = params.get("service") === "lawn" && params.get("size") === "custom";
      if (custom) {
        const base = saved ?? blank("", urlSrc);
        return { ...base, src: urlSrc || base.src, services: base.services.includes("lawn") ? base.services : [...base.services, "lawn"], lawn: "quote", step: isZip(base.zip) ? "sizes" : "zip" };
      }
      const linked = !saved || isQuoteLink(params) ? fromLink(params, urlSrc) : null;
      if (linked) return withMemberPrefill(linked, urlSrc);
      // Home page picker (owner, Dec 23 2026): ?svc=c,l carries the services picked there, so they are not asked again.
      const pre = Array.from(new Set((params.get("svc") ?? "").split(",").map(x => ({ c: "cleaning", l: "lawn", d: "detailing" } as Record<string, Svc>)[x.trim()]).filter(Boolean)));
      const sized = pre.length ? presetSizes(params) : {};
      if (saved) return { ...saved, ...(pre.length && (saved.step === "zip" || saved.step === "done") ? { services: pre, ...sized, ...(sized.cadence ? { cadence: { ...saved.cadence, ...sized.cadence } } : {}) } : {}), src: urlSrc || saved.src, step: saved.step === "done" ? (isZip(saved.zip) ? "services" : "zip") : (!isZip(saved.zip) ? "zip" : saved.step) };
      if (pre.length) { const b = blank("", urlSrc); return { ...b, services: pre, ...sized, cadence: { ...b.cadence, ...(sized.cadence ?? {}) } }; }
    } catch { /* fresh */ }
    return blank("", urlSrc);
  });
  const set = (p: Partial<State>) => setS((o) => ({ ...o, ...p }));
  // Give $50 / Get $50: a ?ref= code from a member's link is kept for this visit and stored on the reservation.
  useEffect(() => {
    const ref = (params.get("ref") ?? "").trim().toUpperCase();
    if (REFERRAL_CODE_PATTERN.test(ref)) { try { sessionStorage.setItem(REF_KEY, ref); } catch { /* ok */ } }
  }, [params]);
  useEffect(() => {
    const token=params.get('lead');
    if(!token||!/^[a-f0-9]{48}$/.test(token)||urlSrc!=='map')return;
    let canceled=false;
    void supabase.functions.invoke('map-prefill',{body:{token}}).then(({data,error})=>{
      if(canceled||error||!data)return;
      setS(old=>({...old,first:old.first||data.first,email:old.email||data.email,phone:old.phone||data.phone,street:old.street||data.street,zip:old.zip||data.zip,services:old.services.length?old.services:SVCS.includes(data.service)?[data.service]:[],step:old.step==='zip'&&isZip(data.zip)?'services':old.step}));
    });
    return()=>{canceled=true;};
  },[params,urlSrc]);
  const [quoteVisible, setQuoteVisible] = useState(true);
  // Attention motion: CSS-only (transform/opacity); enabled on first interaction, paused offscreen.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let io: IntersectionObserver | undefined;
    const start = () => {
      const els = document.querySelectorAll<HTMLElement>(".founding-quote-card, .founding-cap-pill, .founding-sticky-quote");
      io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("founding-anim-paused", !e.isIntersecting)));
      els.forEach(el => { el.classList.add("founding-anim"); io?.observe(el); });
    };
    // Decorative quote motion starts only on interaction, never competing with first load.
    let started = false;
    const evs = ["pointerdown", "scroll", "keydown", "touchstart"] as const;
    const go = () => { if (started) return; started = true; evs.forEach(e => removeEventListener(e, go)); start(); };
    evs.forEach(e => addEventListener(e, go, { passive: true, once: true }));
    return () => { evs.forEach(e => removeEventListener(e, go)); io?.disconnect(); };
  }, []);
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ok */ } }, [s]);

  const logged = useRef(false);
  useEffect(() => { if (!logged.current) { logged.current = true; logEvent("page_view", s, language); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const lastStep = useRef(s.step);
  useEffect(() => { if (lastStep.current !== s.step) { lastStep.current = s.step; logEvent("step", s, language, s.step); if (s.step !== "zip") metaFunnelStep(s.step, ["zip", "services", "sizes", "price", "reserve", "done"].indexOf(s.step) + 1, { services: s.services, src: s.src, lang: language }); } }, [s.step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.step === "price" && !s.priceSeen) set({ priceSeen: true }); }, [s.step, s.priceSeen]); // eslint-disable-line react-hooks/exhaustive-deps

  const carEnabled = useCarBooking();
  const availability = useServiceAvailability();
  const [carListOpen, setCarListOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);
  const openFaq = (from: string) => { setFaqOpen(true); track("faq_open", { source: from }); };
  // Car Care is not bookable while the owner's switch is off: it leaves the plan and every price.
  const services = useMemo(() => carEnabled ? s.services : s.services.filter(x => x !== "detailing"), [carEnabled, s.services]);
  const counts = useFoundingCounts();
  const homes = s.zip && counts.data ? counts.data.byZip[s.zip] ?? 0 : null;
  const left = homes === null ? null : Math.max(0, FOUNDING_CAP - homes);
  const foundingFull = isZip(s.zip) && left === 0;
  const apprLive = useAppreciationLive();
  const scarcityOn = useFeatureSwitch(SCARCITY_SWITCH); // "Founding spots open" line: off until the owner turns the switch on.
  const prices = usePrices();
  const listing = useGoogleListing();
  const launchCfg = useLaunchConfig();
  const lang = language === "es" ? "es" : "en";
  const quoteCardRef = useRef<HTMLElement>(null);
  const stepSeen = useRef<{ idx: number; dir: "forward" | "back" }>({ idx: -1, dir: "forward" });
  const motionRoot = useRef<HTMLDivElement>(null);
  // Every step change requests a scroll; the effect below runs after React has rendered the new step.
  const [scrollRequest, setScrollRequest] = useState(0);
  // ZIP step (hero V3): the sticky bar hides while the hero's ZIP form is on screen, so it never covers it, and
  // its "See my price" brings that form up and focuses the ZIP box (Dec 22 fix: it used to do nothing here).
  const zipHero = heroV3 && s.step === "zip";
  const [heroZipVisible, setHeroZipVisible] = useState(true);
  useEffect(() => {
    if (!zipHero || typeof IntersectionObserver === "undefined") return;
    let io: IntersectionObserver | undefined; let raf = 0;
    const attach = () => {
      const form = document.querySelector<HTMLElement>(".fh4-form");
      if (!form) { raf = requestAnimationFrame(attach); return; }
      // Any part of the form on screen hides the bar, so the two never overlap.
      io = new IntersectionObserver(([e]) => setHeroZipVisible(e.isIntersecting), { threshold: 0 });
      io.observe(form);
    };
    attach();
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [zipHero]);
  const focusHeroZip = () => {
    const input = document.getElementById("fh3-zip") as HTMLInputElement | null;
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => input?.focus({ preventScroll: true }), 350);
  };
  const scrollQuoteIntoView = () => (document.querySelector<HTMLElement>('.founding-compact-header') ?? quoteCardRef.current)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const go = (step: Step, patch: Partial<State> = {}) => {
    // Service-page visitors (Jan 1 2027): the service, size and frequency were already picked on that page.
    // Once the ZIP is in, skip the services/sizes steps and open the price with those choices.
    if (step === "services") {
      const next = { ...s, ...patch };
      const list = next.services;
      const sized = list.length > 0 && list.every(x => (next.sizeChoices ?? []).includes(x));
      if (sized && isZip(next.zip) && /-page$/.test(next.src)) {
        set({ ...patch, step: "price", completedSizes: list, frequencyChoices: list, priceSeen: true, defaultsLogged: true });
        setScrollRequest((n) => n + 1);
        return;
      }
    }
    set({ ...patch, step });
    setScrollRequest((n) => n + 1);
  };
  useEffect(() => {
    if (scrollRequest === 0) return;
    scrollQuoteIntoView();
  }, [scrollRequest]); // eslint-disable-line react-hooks/exhaustive-deps
  const [isPhone, setIsPhone] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsPhone(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  useEffect(() => {
    const node = quoteCardRef.current;
    if (!node) return;
    // threshold 0: visible while any part of the card is on screen, hidden only once fully out.
    const observer = new IntersectionObserver(([entry]) => setQuoteVisible(entry.isIntersecting), { threshold: 0 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // ── quote math (each line its own Stripe price, quantity 1, no discounts) ──
  const cleanSize: SizeSelection | null = s.cleaningRange === 'quote' ? 'quote' : s.cleaningRange && s.baths ? cleaningSizeFromRange(s.cleaningRange, Number(s.baths)) : null;
  const sizeOf = (svc: Svc): SizeSelection | null => (svc === "cleaning" ? cleanSize : svc === "lawn" ? s.lawn : s.car);
  /** The one price path: monthly charge for a service at its priced size and cadence (live list first, saved list otherwise). */
  const monthlyOf = (svc: Svc, size: CleaningSize, cadence: CanonCadence): number => {
    if (svc === 'cleaning') return CLEANING_MONTHLY[size][cadence];
    const cents = prices?.[lookupKeyFor(svc, size, cadence)];
    return cents ? cents / 100 : BILLED_MONTHLY[svc][size as CanonSize][cadence];
  };
  const lines = useMemo(() => services.map((svc) => {
    const size = sizeOf(svc);
    const cadence: CanonCadence = svc === "detailing" ? "monthly" : s.cadence[svc];
    if (size === null) return null;
    if (size === "quote") return { service: svc, size, cadence, monthly: 0, visits: 0, quote: true };
    const key = lookupKeyFor(svc, size, cadence);
    const monthly = monthlyOf(svc, size, cadence);
    return { service: svc, size, cadence, monthly, visits: svc === "detailing" ? visitsPerMonth(null) : VISITS_PER_MONTH[cadence], quote: false, key };
  }), [s, prices, cleanSize]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = services.length > 0 && lines.every(Boolean);
  const priced = lines.filter((l) => l && !l.quote) as NonNullable<(typeof lines)[number]>[];
  const total = priced.reduce((n, l) => n + l.monthly, 0);
  const visits = priced.reduce((n, l) => n + l.visits, 0);
  const visitsShown = priced.reduce((n, l) => n + visitsPerMonth(l.service === 'detailing' ? null : l.cadence), 0);
  const anyQuote = lines.some((l) => l?.quote);
  /** Over the listed sizes: shown "From" the largest listed size at the chosen frequency; the exact price is confirmed in person and billing is unchanged. */
  const quoteFrom = (l: { service: Svc; cadence: CanonCadence }) => monthlyOf(l.service, QUOTE_FROM_SIZE[l.service === 'lawn' ? 'lawn' : 'cleaning'], l.cadence);
  const fromTotal = total + lines.reduce((n, l) => n + (l?.quote ? quoteFrom(l) : 0), 0);
  const giftCount = services.length >= 3 ? 2 : services.length === 2 ? 1 : 0;
  const giftPool = GIFT_ELIGIBLE_ADDONS.filter((a) => services.includes(a.service));
  const topGift = highestValueKey(giftPool);
  const showPlanBar = s.step === "price" || (!!s.priceSeen && (s.step === "services" || s.step === "sizes"));

  // One exit-save prompt per browser session; the reservation itself never triggers it.
  const [pricePromptOpen, setPricePromptOpen] = useState(false);
  const [pricePromptSubmitted, setPricePromptSubmitted] = useState(false);
  const [pricePromptShown, setPricePromptShown] = useState(() => {
    try { return sessionStorage.getItem(PRICE_PROMPT_KEY) === "1"; } catch { return false; }
  });
  const [reservationComplete, setReservationComplete] = useState(() => {
    try { return sessionStorage.getItem(RESERVATION_KEY) === "1"; } catch { return false; }
  });
  const pricePromptCloseRef = useRef<HTMLButtonElement>(null);
  const openPriceTextPrompt = useCallback(() => {
    if (!canShowPriceTextPrompt(!!s.priceSeen, pricePromptShown, reservationComplete)) return;
    try { sessionStorage.setItem(PRICE_PROMPT_KEY, "1"); } catch { /* ok */ }
    setPricePromptShown(true);
    setPricePromptOpen(true);
    track("price_text_prompt_shown", {});
    track("hold_price_shown", { source: "exit_prompt" });
  }, [s.priceSeen, pricePromptShown, reservationComplete]);
  const dismissPriceTextPrompt = useCallback(() => {
    setPricePromptOpen(false);
    if (!pricePromptSubmitted) track("price_text_prompt_dismissed", {});
  }, [pricePromptSubmitted]);
  const completePriceTextPrompt = useCallback(() => {
    setPricePromptSubmitted(true);
    track("price_text_prompt_submitted", {});
  }, []);
  useEffect(() => {
    if (!canShowPriceTextPrompt(!!s.priceSeen, pricePromptShown, reservationComplete)) return;
    const onVisibility = () => { if (isPhone && document.visibilityState === "hidden") openPriceTextPrompt(); };
    const onMouseOut = (event: MouseEvent) => {
      if (!isPhone && event.clientY <= 0 && !event.relatedTarget) openPriceTextPrompt();
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("mouseout", onMouseOut);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("mouseout", onMouseOut);
    };
  }, [s.priceSeen, pricePromptShown, reservationComplete, isPhone, openPriceTextPrompt]);
  useEffect(() => {
    if (!pricePromptOpen) return;
    pricePromptCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") dismissPriceTextPrompt(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pricePromptOpen, dismissPriceTextPrompt]);

  // ── submit ──
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<{ updated: boolean; founding: boolean; number?: number | null; referralCode?: string | null; carListed?: boolean; id?: string | null; account?: AccountState } | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const phoneOk = /^\+?1?\D*\d{3}\D*\d{3}\D*\d{4}\D*$/.test(s.phone);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.email);
  useEffect(() => {
    if (!emailOk || s.step !== 'reserve' || isInternalDevice()) return;
    const timer = setTimeout(() => { void supabase.functions.invoke('lifecycle-capture', { body: { event: 'RES_STARTED', email: s.email, phone: phoneOk ? s.phone : undefined, first_name: s.first, zip: s.zip, lang, sms_service: s.sms } }); }, 1200);
    return () => clearTimeout(timer);
  }, [emailOk, phoneOk, s.step, s.email, s.phone, s.first, s.zip, s.sms, lang]);
  const fieldValidity = useRef<Record<string, boolean>>({});
  const fullName = s.name ?? [s.first, s.last].filter(Boolean).join(" ");
  fieldValidity.current = { "f-name": !!fullName.trim(), "f-email": emailOk, "f-phone": phoneOk, "f-street": s.street.trim().length >= 5 };
  // Reserve form: errors show only after a field has been left (or after a submit attempt).
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [zipEdit, setZipEdit] = useState(false);
  const careIsOpen = useCareOpen();
  useEffect(() => { setTrackerContext({ session: sessionId(), src: s.src, zip: s.zip, lang: language, step: s.step }); }, [s.src, s.zip, language, s.step]);
  // Giveaway visitors: the source is kept in the saved wizard state, so the banner survives step changes and reloads.
  const giveaway = entersGiveaway(s.src);
  // Ad visitors (paid src or the Facebook/Instagram in-app browser) open on the price-and-ZIP screen; the hero follows it. Every other source keeps the page as it is.
  const adFirst = AD_FIRST_ENABLED && isAdVisitor(s.src, typeof navigator === "undefined" ? "" : navigator.userAgent) && s.step === "zip";
  const [adOther, setAdOther] = useState(false);
  useEffect(() => {
    // A ZIP tapped on the instant screen before this page mounted is applied now.
    const pick = takeStaticAdPick();
    if (!adFirst && !pick) return;
    let seen = false;
    try { seen = !!sessionStorage.getItem("tidy_ad_first_v2_seen"); sessionStorage.setItem("tidy_ad_first_v2_seen", "1"); } catch { /* still count it once per load */ }
    if (!seen) track("ad_first_screen_v2", { source: s.src, in_app: isInAppBrowser(navigator.userAgent), static_ms: staticAdShownMs(), mounted_ms: Math.round(performance.now()) });
    if (pick && isZip(pick.zip)) { track("hero_zip_tap", { zip: pick.zip, source: "instant-screen" }, pick.waitedMs); go("services", { zip: pick.zip }); }
    else if (staticAdOtherTapped()) setAdOther(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!giveaway) return;
    try { if (sessionStorage.getItem("tidy_giveaway_banner_seen")) return; sessionStorage.setItem("tidy_giveaway_banner_seen", "1"); } catch { /* still count it once per load */ }
    track("giveaway_banner_view", { source: s.src });
  }, [giveaway]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const root = motionRoot.current;
    if (!root) return;
    void supabase.auth.getSession().then(({ data }) => setTrackerToken(data.session?.access_token ?? null)).catch(() => {});
    return installFoundingTracker(root, () => fieldValidity.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Unfinished reservation: saved the moment a valid mobile or email exists (on leaving the field, and again shortly after edits), so it can be recovered.
  const savePartial = useRef(() => {});
  savePartial.current = () => {
    if (s.step !== "reserve" || !(emailOk || phoneOk) || isInternalDevice()) return;
    void supabase.rpc("founding_autosave", {
      _session: sessionId(), _name: fullName, _email: emailOk ? s.email : null, _phone: phoneOk ? s.phone : null,
      _zip: s.zip, _services: services, _step: s.step, _src: s.src || null, _lang: lang, _email_consent: !!s.emailOpt, _sms_consent: s.sms, _price_cents: Math.round(total * 100),
    }).then(({ data }) => { if (data) track("partial_saved", {}); });
  };
  useEffect(() => {
    if (s.step !== "reserve" || !(emailOk || phoneOk)) return;
    const timer = setTimeout(() => savePartial.current(), 2500);
    return () => clearTimeout(timer);
  }, [s.step, s.name, s.first, s.last, s.email, s.phone, s.sms, s.emailOpt, emailOk, phoneOk]);
  const formOk = fullName.trim() && emailOk && phoneOk && s.street.trim().length >= 5 && isZip(s.zip) && (!s.heardFrom || validHeardFrom(s.heardFrom));
  const partner = partnerFor(s.src);
  const hood = hoodFor(s.zip);
  const srcHeard = heardFromSrc(s.src);
  const esL = language === "es";
  const partnerCreditLine = partner ? (esL ? `Crédito de ${partner.name}: −$${partner.creditCents / 100} en tu primer mes` : `${partner.name} credit: −$${partner.creditCents / 100} on your first month`) : "";

  const scopeGroups = useMemo(() => groupsFor(services), [services]);
  // Car Care keeps its own required spigot/outlet acknowledgment; cleaning and lawn share one agreement.
  const singleAgree = services.includes("detailing") ? undefined : STEPS_COPY.scopeAgree[language === "es" ? "es" : "en"];
  const [scopeChecked, setScopeChecked] = useState<Partial<Record<ScopeGroup, boolean>>>({});
  const [outlet, setOutlet] = useState<boolean | null>(null);
  const [spigot, setSpigot] = useState<boolean | null>(null);
  const scopeOk = allScopeChecked(scopeGroups, scopeChecked) && (!services.includes("detailing") || (spigot !== null && outlet !== null));

  // Speed: start the reserve functions while the visitor reads the price and fills the form.
  useEffect(() => { if (s.step === "price" || s.step === "reserve") warmReserve(); }, [s.step]);
  // Only days a Pro covers for every chosen service are offered; with none on file, Customer Care confirms the day.
  const booking = useBookingDays(s.zip, services, s.step === "price" || s.step === "reserve");
  useEffect(() => { if (booking.loaded && s.day && keepCoveredDay(s.day, booking.days) !== s.day) set({ day: "" }); }, [booking.loaded, booking.days, s.day]); // eslint-disable-line react-hooks/exhaustive-deps

  async function reserve(e: React.FormEvent) {
    e.preventDefault();
    if (!formOk) {
      // Show every missing field and move to the first one.
      const bad = Object.entries(fieldValidity.current).filter(([, ok]) => !ok).map(([k]) => k);
      setTouched(Object.fromEntries(Object.keys(fieldValidity.current).map(k => [k, true])));
      track("reserve_submit_error", { field: bad.join(",") || "zip" });
      document.getElementById(bad[0] ?? "f-name")?.focus();
      if (!scopeOk) validateBookingConsents();
      return;
    }
    if (!scopeOk) { validateBookingConsents(); track("reserve_submit_error", { field: "agreement" }); return; }
    if (busy) return;
    setBusy(true); setErr("");
    track("submit_attempt", {});
    const acc = await recordScopeAcceptance({
      groups: scopeGroups, email: s.email, language: language === "es" ? "es" : "en", surface: "founding",
      checkboxText: Object.fromEntries(scopeGroups.map((g) => [g, singleAgree ?? checkboxText(g, language)])),
    });
    if (!acc.ok) { track("submit_failed", { reason: "scope acceptance not saved" }); setBusy(false); setErr(t("We couldn't save that. Check your details and try again, or call us.")); return; }
    const body = {
      page: "founding", full_name: fullName, first_name: splitFullName(fullName).first, last_name: splitFullName(fullName).last, email: s.email, phone: s.phone, sms_consent: s.sms,
      services: services, street: s.street, city: "Miami", zip: s.zip, preferred_day: s.day || "No preference", preferred_time: s.time,
      alternate_days: s.day ? (s.altDays ?? []).filter((d) => d !== s.day && booking.days.includes(d)) : [],
      schedule_flexibility: !s.day ? "any" : (s.altDays ?? []).some((d) => d !== s.day) ? "flexible" : "exact",
      absence_preference: s.absence ?? "ask",
      appreciation_category: apprLive && s.appreciation && !s.yearly ? s.appreciation : undefined,
      heard_from: s.heardFrom || undefined,
       lang: language, src: s.src || undefined, session_id: sessionId(),
      gift_addons: s.gifts.slice(0, giftCount), website: honeypot.current?.value || "",
      lines: lines.flatMap((l) => l ? [{ service: l.service, size: l.size, cadence: l.service === "detailing" ? null : l.cadence, monthly: l.monthly, visits_per_month: l.visits }] : []),
      quote: { hasWaterSpigot: spigot, hasElectricalOutlet: outlet, total, visits, src: "founding", cleaning_range: s.cleaningRange, baths: s.baths, billing_period: s.yearly ? 'yearly' : 'monthly', frequencies: s.cadence, cleaningRange: s.cleaningRange, bathrooms: s.baths, homeSqFt: typeof s.cleaningRange === 'number' ? cleaningBand(s.cleaningRange)?.maxSqFt : null, lawnChoice: s.lawn === 1 ? 'small' : s.lawn === 2 ? 'standard' : s.lawn === 3 ? 'large' : 'over', vehicleClass: s.car === 1 ? 'sedan' : s.car === 2 ? 'suv' : 'truck' },
      cleaning_selected_size: s.cleaningRange === 'quote' ? 'custom' : s.cleaningRange ? String(s.cleaningRange) : undefined,
      cleaning_selected_range: typeof s.cleaningRange === 'number' ? cleaningBand(s.cleaningRange)?.range : s.cleaningRange === 'quote' ? 'Over 7,000 sq ft' : undefined,
      cleaning_bathrooms: s.baths ? Number(s.baths) : undefined,
      cleaning_walkthrough_slot_id: cleanSize === 'quote' ? s.walkthroughSlot || undefined : undefined,
      meta: metaBrowserIds(), internal: isInternalDevice() || undefined,
      referred_by_code: (() => { try { return sessionStorage.getItem(REF_KEY) || undefined; } catch { return undefined; } })(),
      size_estimate: s.estimate ?? undefined,
      scope_acceptance_ref: acc.ref, spigot_at_parking: services.includes("detailing") ? spigot ?? undefined : undefined,
    };
    // A server blip (5xx, network, a function mid-deploy) is retried once; a 4xx is a real answer and is not.
    // Resubmitting is safe: the server updates the same person's open booking instead of adding a second one.
    let { data, error } = await supabase.functions.invoke("reservation-submit", { body });
    const statusOf = (e: unknown) => (e as { context?: Response } | null)?.context?.status ?? 0;
    if (error && !(statusOf(error) >= 400 && statusOf(error) < 500)) {
      track("submit_retry", { outcome: `HTTP ${statusOf(error) || "network"}` });
      await new Promise((r) => setTimeout(r, 1500));
      ({ data, error } = await supabase.functions.invoke("reservation-submit", { body }));
    }
    setBusy(false);
    if (error || !data?.ok) {
      // The server rechecks the chosen day against the days a Tidy Pro covers; a refused day is cleared and the list refreshed.
      const refused = data ?? await (error as { context?: Response } | null)?.context?.clone?.().json?.().catch(() => null);
      // Owner rule (Jan 1 2027): a service whose booking is paused or on the priority list is refused by the server with its own wording.
      if (refused?.error === "service_not_open") { track("submit_failed", { reason: "service_not_open" }); const a = availability.of(String(refused.services?.[0] ?? services[0])); setErr(`${language === "es" ? a.message_es : a.message_en} ${language === "es" ? "Escribe o llama a Tidy Customer Care al (786) 829-1141 para unirte a la lista de prioridad." : "Call or text Tidy Customer Care at (786) 829-1141 to join the priority list."}`.trim()); return; }
      if (refused?.error === "day_not_offered") { track("submit_failed", { reason: "day_not_offered" }); set({ day: "" }); void booking.refetch(); setErr(BOOKING_STEP.dayGone[lang]); return; }
      // Keep the server's own reason so a failed booking can be diagnosed without function logs.
      // founding_events keeps only allow-listed detail keys, so the server's code and HTTP status ride in `reason`.
      track("submit_failed", { reason: `${String(refused?.error ?? (error as Error)?.message ?? data?.error ?? "not ok").slice(0, 100)} · HTTP ${statusOf(error) || "?"}`, field: refused?.details ? Object.keys(refused.details).join(",").slice(0, 80) : refused?.missing ? String(refused.missing).slice(0, 80) : "" });
      setErr(language === "es" ? "No pudimos guardar tu reserva. Inténtalo otra vez, o llama o escribe a Tidy Customer Care al (786) 829-1141 y te reservamos." : "We couldn't save your booking. Try again, or call or text Tidy Customer Care at (786) 829-1141 and we'll book you."); return;
    }
    track("booking_persisted", { booking_id: data.id ? String(data.id).slice(0, 40) : null, updated: !!data.updated });
    setResult({ updated: !!data.updated, founding: data.founding !== false, number: typeof data.founding_number === "number" ? data.founding_number : null, referralCode: typeof data.referral_code === "string" ? data.referral_code : null, carListed: Array.isArray(data.waitlist) && data.waitlist.includes("detailing"), id: typeof data.id === "string" ? data.id : null, account: (["linked", "existing", "new"] as const).find((x) => x === data.account) ?? "new" });
    if (data.id && !data.updated) {
      const bookParams = { value: Math.round(total), currency: 'USD', content_name: 'Tidy booking', content_category: [...services].sort().join(','), ...metaTags(s.src, language) };
      metaTrack('Lead', bookParams, leadEventId(String(data.id)));
      // Completed booking (Jan 1 2027): its own standard event, deduplicated with the server copy by id book-<id>.
      metaTrack('Schedule', bookParams, bookingEventId(String(data.id)));
      // GTM: one dataLayer event drives the Google Ads and GA4 booking conversions (no personal data).
      pushEvent('booking_complete', { transaction_id: String(data.id), value: Math.round(total), currency: 'USD', services: [...services].sort().join(','), service_count: services.length, src: s.src || undefined, lang: language });
    }
    setReservationComplete(true);
    void counts.refetch();
    go("done");
    try { sessionStorage.setItem(RESERVATION_KEY, "1"); sessionStorage.removeItem(KEY); } catch { /* ok */ }
  }

  // ── out-of-area ──
  const [otherZip, setOtherZip] = useState("");
  const [waitEmail, setWaitEmail] = useState("");
  const [waitDone, setWaitDone] = useState(false);
  const outside = /^\d{5}$/.test(otherZip) && !isZip(otherZip);
  async function joinWaitlist(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(waitEmail)) return;
    await supabase.functions.invoke("submit-waitlist", { body: { email: waitEmail, zip: otherZip, source: `founding${s.src ? `:${s.src}` : ""}`.slice(0, 64) } });
    logEvent("out_of_area", { ...s, zip: otherZip }, language);
    setWaitDone(true);
  }

  const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
  const per = t("/mo");
  const chip = "ts-select min-h-[48px] rounded-brand-md px-3 py-2 text-sm font-semibold";
  const on = "founding-chip-on";
  const off = "";
  const input = "mt-1 w-full";
  const primaryBtn = "ts-btn ts-btn-primary checkout-primary w-full";
  const featuredReview = useMemo(() => {
    if (!listing) return null;
    const complete = listing.reviews.filter((review) => !/(?:…|\.\.\.)\s*$/.test(review.text.trim()));
    return pickReview(complete, services);
  }, [listing, services]);
  const heroReviews = useMemo(() => listing ? reviewExcerpts(listing.reviews) : [], [listing]);
  const reviewName = featuredReview ? (featuredReview.author?.trim().includes(" ") ? shortName(featuredReview.author) : t("Google reviewer")) : "";
  const serviceAddition = (service: Svc): Partial<State> => {
    const list = services.includes(service) ? services : [...services, service];
    const additions: Partial<State> = { services: list, ...defaultChoices(s, list) };
    if (service === "detailing") additions.car = s.car ?? 1;
    return additions;
  };
  /** Step 2 selection: one door for the card, the switch and the bundle bar, so each change is logged once. */
  const toggleService = (service: Svc, picked: boolean, source: 'card' | 'switch' | 'bundle_bar') => {
    if (picked === services.includes(service)) return;
    set(picked ? serviceAddition(service) : { services: services.filter(x => x !== service) });
    track("service_selected", { service, frequency: service === 'detailing' ? '' : s.cadence[service], outcome: picked ? 'on' : 'off', source });
  };
  // County-records estimate: pre-selects sizes; the visitor can still change them and Tidy confirms before any charge.
  const applyEstimate = (estimate: AddressEstimate | null) => {
    track("autosize_used", { outcome: estimate ? "found" : "not_found" });
    if (!estimate) { set({ estimate: null }); track("address_estimate", { outcome: "not_found" }); return; }
    const picked: Svc[] = [];
    const patch: Partial<State> = { estimate, street: estimate.street, edited: true };
    if (estimate.cleaning_range) { patch.cleaningRange = estimate.cleaning_range; if (estimate.cleaning_baths) { patch.baths = estimate.cleaning_baths; patch.bathsSet = true; } picked.push("cleaning"); }
    if (estimate.lawn_size) { patch.lawn = estimate.lawn_size as Lawn; picked.push("lawn"); }
    patch.sizeChoices = [...new Set([...(s.sizeChoices ?? []), ...picked])];
    set(patch);
    track("address_estimate", { outcome: "found", source: estimate.source, turf_method: estimate.turf_method ?? null, turf_check: estimate.turf_check ?? null });
  };
  const addServiceAtPrice = (service: Svc) => {
    // Starting size is preselected so the "from" price stays truthful; the visitor confirms it on the sizes step.
    go("sizes", { ...serviceAddition(service), editingService: service });
  };

  // Any path that selects a service (cards, bundle bar, plan tiles, prefilled links) gets the pre-filled size.
  useEffect(() => {
    if (s.step === "zip" || s.step === "done") return;
    const patch = defaultChoices(s, services);
    if (Object.keys(patch).length) set(patch);
  }, [services, s.sizeChoices, s.step]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Moves to the price; a visitor who never changed the pre-filled choices is counted once. */
  const toPrice = (from: 'services' | 'sizes') => {
    if (!s.edited && !s.defaultsLogged) track("defaults_accepted", { source: from, count: services.length });
    go('price', { completedSizes: [...services], defaultsLogged: true });
  };
  const sizeReselect = useRef(reselectCounter());
  const quoteShown = useRef(false);
  useEffect(() => {
    if (s.step !== "price" || !anyQuote || quoteShown.current) return;
    quoteShown.current = true;
    track("quote_path_shown", { service: lines.filter(l => l?.quote).map(l => l!.service).join(",") });
  }, [s.step, anyQuote]); // eslint-disable-line react-hooks/exhaustive-deps
  const [pickHint, setPickHint] = useState(0);
  const [includedOpen, setIncludedOpen] = useState(false);
  /** Services step button: nothing chosen → point at the cards; one service → straight to the price; more → sizes. */
  const seePrice = () => {
    if (!services.length) { setPickHint(n => n + 1); document.querySelector('.fs-list')?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (canSkipSizes(services.length, sizesDone)) toPrice('services'); else go('sizes');
  };
  const sizeChosen = (service: Svc) => s.sizeChoices?.includes(service) || (s.priceSeen && s.completedSizes === undefined);
  const frequencyFor = (service: Svc): CanonCadence | null => service === 'detailing' ? null : s.cadence[service];

  const sizeForEditor = (service: Svc): SizeSelection | null => sizeChosen(service) ? (service === 'cleaning' ? s.cleaningRange ?? null : sizeOf(service)) : null;

  // ── step navigation: indicator taps, Back buttons and the browser back gesture share one path ──
  const stepIdx = (FOUNDING_STEPS as readonly string[]).indexOf(s.step);
  // Forward steps slide in from the right, back steps from the left.
  if (stepIdx !== stepSeen.current.idx) stepSeen.current = { idx: stepIdx, dir: stepIdx < stepSeen.current.idx ? "back" : "forward" };
  const sizesDone = services.length > 0 && !firstMissingSizeService(services, sizeForEditor, frequencyFor, s.baths) && ready;
  const furthest = furthestOpenStep({ zip: isZip(s.zip), services: services.length > 0, sizes: sizesDone, price: ready });
  const jumpTo = (index: number, via: 'stepper' | 'back' | 'history' = 'stepper') => {
    if (!canOpenStep(index, stepIdx, furthest)) return;
    track("step_jump", { from: s.step, to: FOUNDING_STEPS[index], source: via });
    // Sizes already answered stay answered when the visitor moves past that step again.
    go(FOUNDING_STEPS[index], index > 2 ? { completedSizes: [...services] } : {});
  };
  const back = () => jumpTo(stepIdx - 1, 'back');
  const nav = useRef({ stepIdx, furthest, jumpTo, canPrompt: false, openPrompt: openPriceTextPrompt });
  nav.current = { stepIdx, furthest, jumpTo, canPrompt: canShowPriceTextPrompt(!!s.priceSeen, pricePromptShown, reservationComplete), openPrompt: openPriceTextPrompt };
  const selfMove = useRef(false);
  // Browser history mirrors the steps: one entry per step above a guard entry, so the back gesture moves one step.
  useEffect(() => {
    if (stepIdx < 0) return;
    const at = typeof history.state?.tidyStep === 'number' ? history.state.tidyStep as number : null;
    const url = (i: number) => `${location.pathname}${location.search}${stepHash(i)}`;
    if (at === null) {
      history.replaceState({ ...(history.state ?? {}), tidyStep: -1 }, "", url(0));
      for (let i = 0; i <= stepIdx; i++) history.pushState({ tidyStep: i }, "", url(i));
    } else if (stepIdx > at) {
      for (let i = at + 1; i <= stepIdx; i++) history.pushState({ tidyStep: i }, "", url(i));
    } else if (stepIdx < at) {
      selfMove.current = true;
      history.go(stepIdx - at);
    }
  }, [stepIdx]);
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const at = event.state?.tidyStep;
      if (typeof at !== 'number') return;
      const mine = selfMove.current;
      selfMove.current = false;
      const n = nav.current;
      // Thank-you screen: back leaves the page instead of reopening the form.
      if (n.stepIdx < 0) { if (at >= 0) history.go(-(at + 2)); return; }
      if (at === -1) {
        // Leaving from the first step: offer the saved-price sheet once, otherwise let the visitor go.
        if (n.canPrompt) { n.openPrompt(); history.pushState({ tidyStep: n.stepIdx }, "", `${location.pathname}${location.search}${stepHash(n.stepIdx)}`); }
        else history.back();
        return;
      }
      if (mine || at === n.stepIdx) return;
      if (at > n.furthest) { selfMove.current = true; history.go(n.furthest - at); n.jumpTo(n.furthest, 'history'); return; }
      n.jumpTo(at, 'history');
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  const completionReady = (step: Step): boolean => step === 'done';
  const doneNextSteps = () => {
    const es = language === "es";
    const num = result?.founding && result.number ? (es ? `Eres el Hogar Fundador #${result.number} en ${s.zip}. ` : `You're Founding Home #${result.number} in ${s.zip}. `) : "";
    const locked = num ? (es ? "Tu tarifa fundadora está asegurada. " : "Your founding rate is locked. ") : "";
    // Car care at capacity: the server placed the car part on the priority list.
    const carFull = result?.carListed ? (es ? "El cuidado del carro está completo por ahora: estás en la lista prioritaria y te contactaremos cuando se abra un cupo. " : "Car care is full right now: you are on the priority list for it, and we'll contact you when a spot opens. ") : "";
    return `${num}${locked}${carFull}${es ? "Antes de tu primera visita te enviaremos un enlace para confirmar y agregar tu tarjeta. No se cobra nada hasta después de tu primera visita." : "Before your first visit we'll send a link to confirm and add your card. Nothing is charged until after your first visit."}`;
  };
  const priceStartLine = startsLine(launchCfg, lang, services, 'long', true);
  // Live Founding Member card: a presentation of the same wizard state and quote lines, nothing priced here.
  // The summary exists only from the Price step on, once it has real figures (never an empty placeholder card).
  const summaryStep = s.step === "price" || s.step === "reserve";
  const yearlyOne = !!s.yearly && priced.length === 1 && priced[0]?.service === 'cleaning';
  // Owner rule (Dec 9 2026): no price anywhere before the Price step; it is revealed there, with its value framing.
  const priceRevealed = !!s.priceSeen || s.step === "price" || s.step === "reserve" || s.step === "done";
  const cardData: MembershipCardData = {
    lang, step: s.step === "zip" ? "services" : s.step, zip: s.zip, hood, cap: FOUNDING_CAP,
    founding: s.step === "done" ? result?.founding !== false : !foundingFull,
    lines: services.map(svc => {
      const line = lines.find(l => l?.service === svc);
      const picked = sizeForEditor(svc);
      const chosen = svc === "cleaning" && picked !== null ? cleanSize ?? picked : picked; // the size it is priced as
      const sizeName = chosen === null ? "" : chosen === "quote" ? (svc === "lawn" ? (esL ? "Más de 12,000 pies²" : "Over 12,000 sq ft") : (esL ? "Más de 7,000 pies²" : "Over 7,000 sq ft"))
        : svc === "cleaning" ? (cleaningBand(chosen as CleaningSize)?.name ?? "").replace("Size", esL ? "Tamaño" : "Size").replace("Estate", esL ? "Residencia" : "Estate")
        : svc === "lawn" ? (esL ? ["Pequeño", "Estándar", "Grande"] : ["Small", "Standard", "Large"])[(chosen as number) - 1]
        : (esL ? ["Sedán", "SUV", "Camioneta"] : ["Sedan", "SUV", "Truck"])[(chosen as number) - 1];
      const cadence = svc === "detailing" ? null : s.cadence[svc];
      const parts = priceRevealed && line && !line.quote ? priceLine(line.monthly, cadence, esL).split(" · ") : [];
      return { service: svc, name: t(SVC_LABEL[svc]), detail: sizeName ? [svc === "detailing" ? (esL ? "Lavado Shine" : "Shine plan") : "", sizeName, svc === "detailing" ? (esL ? "2 lavados al mes" : "2 washes a month") : cadence && chosen !== "quote" ? t(CAD_LABEL[cadence]) : ""].filter(Boolean).join(" · ") : undefined,
        sub: parts.slice(1).join(" · ") || undefined, amount: !priceRevealed ? undefined : line?.quote ? `${FLOW.from[lang]} ${money(quoteFrom(line))}${per}` : line ? `${money(line.monthly)}${per}` : undefined };
    }),
    total: priceRevealed && priced.length ? total : null, per,
    totalText: priceRevealed && anyQuote ? { label: FLOW.totalFrom[lang], value: `${money(fromTotal)}${per}` } : priceRevealed && yearlyOne ? { label: esL ? 'Pago anual' : 'Yearly payment', value: `$${(cleaningAnnualCents(priced[0].size as CleaningSize, priced[0].cadence) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` } : undefined,
    visits: priced.length ? visitsHeadline(visitsShown, lang) : undefined,
    perVisit: priceRevealed && priced.length === 1 && priced[0].service !== "detailing" && !yearlyOne ? perVisitLine(priced[0].monthly, priced[0].cadence, lang) : undefined,
    note: s.step === "price" ? ZERO_TODAY[lang] : undefined,
    perks: s.gifts.map(g => t(GIFT_ELIGIBLE_ADDONS.find(x => x.key === g)?.name ?? g)), perkCount: giftCount,
    first: s.step === "reserve" || s.step === "done" ? s.first : undefined,
    number: s.step === "done" ? result?.number ?? null : null,
  };
  const fvLang = lang as "en" | "es";
  const fvTitles = {
    services: esL ? ["¿Qué quieres", "que cuidemos?", carEnabled ? "Elige uno, o combina dos o tres servicios." : "Elige uno o combina ambos servicios."] : ["What should", "we handle?", carEnabled ? "Pick one, or bundle two or three services." : "Pick one or bundle both available services."],
    sizes: esL ? ["Hazlo ", "tuyo.", "Unos detalles. Un precio a la medida de tu hogar."] : ["Make it ", "yours.", "A few details. A price that fits your home."],
    price: esL ? ["Aquí está tu", "Tidy.", "Un precio mensual claro. Nada que pagar hoy."] : ["Here's your", "Tidy.", "One clear monthly price. Nothing to pay today."],
    reserve: esL ? ["Ya casi", "es tuyo.", "Sin tarjeta. Sin contraseña. Solo dinos a dónde ir."] : ["Almost", "yours.", "No card. No password. Just tell us where to go."],
  } as const;
  const fvPlanLine = cardData.lines.map(l => [l.name, l.detail?.split(" · ").slice(-1)[0]].filter(Boolean).join(" · ")).join(" + ");
  const fvCredit = !foundingFull && !anyQuote && total > 0 ? (partner ? { label: esL ? `Crédito de ${partner.name}` : `${partner.name} credit`, cents: partner.creditCents } : { label: esL ? "Crédito Hogar Fundador" : "Founding Home credit", cents: 5000 }) : null;
  if (v5 && completionReady(s.step)) {
    const es = esL;
    return <div id="fv5" className="fv5 fv5-welcome-root min-h-screen">
      <FvHeader lang={fvLang} onQuestions={() => openFaq('header')} onLang={() => setLanguage(es ? 'en' : 'es')} />
      <main className="fv-main" style={{ paddingTop: 16 }}>
        <FvWelcome lang={fvLang} first={s.first} plan={fvPlanLine} total={priced.length ? `${money(total)}${per}` : null}
          foundingNumber={result?.founding && typeof result.number === 'number' ? result.number : null} zip={s.zip} founding={result?.founding !== false}
          notes={<>
            {result?.updated && <p className="fv-welcome-note">{t("We found your earlier booking and updated it.")}</p>}
            {result?.carListed && <p className="fv-welcome-note">{es ? "El cuidado del carro está completo por ahora: estás en la lista prioritaria y te contactaremos cuando se abra un cupo." : "Car care is full right now: you're on the priority list for it, and we'll contact you when a spot opens."}</p>}
            {result?.founding === false && !isInternalDevice() && <p className="fv-welcome-note">{t("Founding homes are fully reserved in")} {s.zip} — {t("you're booking at standard terms.")}</p>}
            {(partner || giveaway) && <p className="fv-welcome-note">{[partner ? partnerBanner(partner.name, es) : '', giveaway ? GIVEAWAY.entered[lang] : ''].filter(Boolean).join(' ')}</p>}
          </>}
          steps={[
            { title: es ? "Reserva recibida" : "Booking received", body: es ? "Guardamos tu reserva. No se cobró nada." : "Your booking request was saved. Nothing was charged." },
            { title: es ? "Te asignamos tu Tidy Pro" : "We'll match your Tidy Pro", body: s.sms ? (es ? "Tidy Customer Care te escribe por texto para confirmar tu día y horario." : "Tidy Customer Care texts you to confirm your day and window.") : (es ? "Tidy Customer Care te contacta para confirmar tu día y horario." : "Tidy Customer Care contacts you to confirm your day and window.") },
            { title: es ? "Tu primera visita" : "Your first visit", body: es ? "Antes de tu visita te enviamos un enlace para confirmar y agregar tu tarjeta. No se cobra nada hasta después de tu primera visita." : "Before it, we send a link to confirm and add your card. Nothing is charged until after your first visit." },
          ]}
          extras={result?.referralCode ? <div className="fv-welcome-extras"><NextdoorShareWhenOn code={result.referralCode} lang={fvLang} /><ReferralShareCard code={result.referralCode} lang={fvLang} /></div> : undefined}
          ctaTo="/dashboard"
          accountCard={<AccountActivationCard lang={fvLang} state={result?.account ?? "new"} reservationId={result?.id ?? null} sessionId={sessionId()} />} />
      </main>
      <FvFooter lang={fvLang} />
      <FoundingFaqDrawer open={faqOpen} onOpenChange={setFaqOpen} language={language} onQuestion={id => track("faq_question", { label: id })} />
    </div>;
  }
  if(completionReady(s.step)) return <CheckoutComplete reservation={{ first:s.first,services:services,identity:s.email,founding:result?.founding,updated:result?.updated,firstVisit:(l=>l&&!/[.!]$/.test(l)?l+'.':l)(startsLine(launchCfg,lang,services,'long',true)),nextSteps:doneNextSteps(),welcome:welcomeLine(s.first,result?.number??null,FOUNDING_CAP,lang),card:<MembershipCard d={cardData} face="front" />,note:[partner?partnerBanner(partner.name,language==='es'):'',giveaway?GIVEAWAY.entered[lang]:''].filter(Boolean).join(' ')||undefined,referralCode:result?.referralCode??null,preferred:`${s.day?t(s.day):(language==='es'?'Sin preferencia':'No preference')} · ${s.time==='morning'?t('Mornings'):t('Afternoons')} · ${s.zip}` }} />;
  return (
    <div ref={motionRoot} className={`founding-landing art brand fl min-h-screen bg-background text-ink ${s.step !== "zip" ? "founding-compact-flow" : ""} ${showPlanBar ? "founding-has-plan-bar" : ""} ${isPhone && s.step === "services" && !showPlanBar ? "founding-has-step-bar" : ""} ${prices === null ? "ts-loading-prices" : ""}`}>
      <div className="founding-scroll-progress" aria-hidden="true" />
      <Helmet>
        <html lang={language} />
        <meta name="color-scheme" content="light dark" />
        <title>{t("Founding Homes · House Cleaning, Lawn & Car Care in Pinecrest, Kendall & Kendall West | Tidy")}</title>
        <meta name="description" content={t("See your Tidy price in 60 seconds — house cleaning, lawn care and car care for Pinecrest, Kendall and Kendall West (33156, 33183, 33186). No card. No account.")} />
        <link rel="canonical" href="https://jointidy.co/founding" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://jointidy.co/founding" />
        <meta property="og:title" content={t("More life. Less chores. — Tidy founding homes")} />
        <meta property="og:description" content={`${heroSubline("", lang)} Pinecrest · Kendall · Kendall West.`} />
        <meta property="og:image" content="https://jointidy.co/og-founding.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="https://jointidy.co/og-founding.jpg" />
      </Helmet>

      {giveaway && !adFirst && <GiveawayBanner text={GIVEAWAY.banner[lang]} rules={GIVEAWAY.rules[lang]} href={GIVEAWAY.rulesHref} />}
      {adFirst && <AdFirstScreen lang={lang}
        onPick={z => { track("hero_zip_tap", { zip: z, via: "ad_v2" }); go("services", { zip: z }); }}
        onOther={() => setAdOther(true)} onLang={setLanguage}
        onCall={() => { logEvent("tap_to_call", s, language); track("call_tap", { source: "ad_first" }); }}>
        {adOther && <div className="adv2-otherzip">
          <input data-testid="founding-ad-zip-input" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder={t("Your ZIP code")} aria-label={t("Your ZIP code")} value={otherZip}
            onChange={e => { const z = e.target.value.replace(/\D/g, ""); setOtherZip(z); if (isZip(z)) { track("hero_zip_tap", { zip: z, via: "ad_v2_input" }); go("services", { zip: z }); } }} />
          {outside && (waitDone
            ? <p>{t("Thanks — we'll email you when we reach")} {otherZip}.</p>
            : <form onSubmit={joinWaitlist}>
              <span>{t("We're not in your ZIP yet — we'll tell you when we are.")}</span>
              <input type="email" autoComplete="email" required aria-label={t("Email")} placeholder={t("Email")} value={waitEmail} onChange={(e) => setWaitEmail(e.target.value)} />
              <button type="submit">{t("Tell me when you're here")}</button>
            </form>)}
        </div>}
      </AdFirstScreen>}
      {giveaway && adFirst && <GiveawayBanner text={GIVEAWAY.banner[lang]} rules={GIVEAWAY.rules[lang]} href={GIVEAWAY.rulesHref} />}
      {heroV3 && s.step === "zip" ? <FoundingHeroV3 heroOnly={v5}
        lang={lang}
        prices={{ cleaning: AD_FROM.cleaning, lawn: AD_FROM.lawn, car: CAR_FROM }}
        photos={{ cleaning: tileCleaningImg, lawn: tileLawnImg, car: tileCarImg, hero: <picture><source media="(max-width: 767px)" srcSet={heroDayMobile.url} /><img src={heroDayDesktop.url} alt="" width={1600} height={1000} loading="eager" fetchPriority="high" /></picture> }}
        phoneDisplay={PHONE_DISPLAY}
        phoneTel={PHONE_TEL}
        showOffer={heroV3Offer}
        cap={FOUNDING_CAP}
        firstVisits={FIRST_VISITS_LINE[lang]} carVisits={carVisitsLine(launchCfg, lang)}
        ratingLine={listing ? <a className="founding-rating-line" href={listing.maps_uri} target="_blank" rel="noreferrer"><Stars lang={lang} /> {formatRating(listing.rating)} · {listing.total_count} {t("Google reviews")}</a> : null}
        reviews={<FoundingReviewStrip reviews={heroReviews} lang={lang} />}
        served={FOUNDING_ZIPS}
        onZip={(z, source, list) => {
          track("hero_zip_tap", { zip: z, source: `v3-${source}` });
          if (!list || !list.length) { go("services", { zip: z }); return; }
          // Owner, Dec 20 2026: services picked in the hero are not asked again.
          const base = { zip: z, services: list, ...defaultChoices(s, list), ...(list.includes("detailing") ? { car: s.car ?? 1 } : {}) };
          if (list.length === 1) go("price", { ...base, completedSizes: [...list], defaultsLogged: true }); else go("sizes", base);
        }}
        video={{ loop: "/social/commercial/tidy-hero-loop-4x5.mp4", poster: "/social/commercial/tidy-hero-poster-4x5.jpg", full: "/social/commercial/tidy-commercial-01-4x5-web.mp4" }}
        onOtherZip={(z) => { setOtherZip(z); setV3Other(true); track("hero_zip_other", { zip: z }); quoteCardRef.current?.querySelector('details.founding-other-zip')?.setAttribute('open', ''); quoteCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
        onFaq={() => openFaq('hero-v3')}
        onReviews={() => document.getElementById('fh3-reviews')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
        onHowItWorks={() => document.getElementById('fh3-why-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
      /> :
      <header className="founding-landing-hero text-primary-foreground">
        <div className="founding-hero-stage">
          {/* The bright lit photo is the base, always. Motion adds layers over it; reduced motion gets the still. */}
          <picture>{heroSources(HERO_LIT)}<img src={exteriorSmall} srcSet={HERO_LIT.webp} sizes="100vw" alt={t("Modern home with a landscaped walkway at dusk")} width={1536} height={1024} loading="eager" fetchPriority="high" className="founding-hero-photo" /></picture>
          {heroMotion && <>
            <div className="founding-hero-fx" aria-hidden="true">
              <div className="founding-hero-sky" style={{ WebkitMaskImage: `url(${skyMask.url})`, maskImage: `url(${skyMask.url})` }}><span style={{ backgroundImage: `url(${cloudDrift.url})` }} /></div>
              {/* Lights-off copy, painted on canvas so it never counts as the page's largest paint. */}
              {HERO_FRONDS.map((f, i) => <div key={i} className="founding-hero-frond" data-frond={f.join(",")}><canvas /></div>)}
            </div>
          </>}
        </div>
        <div className="founding-hero-shade" />
        <div className="founding-hero-shell">
          <div className="founding-topbar">
            <TidyLogo size="md" priority />
            <div className="founding-header-actions"><div className="founding-language"><LanguageToggle /></div><details className="founding-nav"><summary aria-label={language === 'es' ? 'Menú' : 'Menu'}><Menu /></summary><nav><Link to="/">{t("Home")}</Link><button type="button" className="founding-nav-faq" onClick={() => openFaq('menu')}>{esL ? '¿Preguntas?' : 'Questions?'}</button>{isPageOpen("/member-guide") && <Link to="/member-guide">{language === 'es' ? 'Guía del miembro' : 'Member Guide'}</Link>}<Link to="/login">{t("Login")}</Link></nav></details></div>
          </div>
          <div className="founding-hero-copy">
            <h1>{[t("More life."), t("Less chores.")].map((line, li) => (
              <span key={li} className={`founding-hero-title-line${li ? " founding-hero-title-accent" : ""}`}>
                {line.split(" ").map((w, wi, ws) => <span key={wi}><span className="founding-word" style={{ ["--w" as string]: li * 2 + wi }}>{w}</span>{wi < ws.length - 1 ? " " : ""}</span>)}
              </span>
            ))}</h1>
            {s.step === "zip" && <p className="founding-hero-prices" data-testid="founding-hero-prices">{esL
              ? <>Limpieza desde <b>${AD_FROM.cleaning}/mes</b> · Grama desde <b>${AD_FROM.lawn}/mes</b> · Carro desde <b>${CAR_FROM}/mes</b></>
              : <>Cleaning from <b>${AD_FROM.cleaning}/mo</b> · Lawn from <b>${AD_FROM.lawn}/mo</b> · Car Care from <b>${CAR_FROM}/mo</b></>}</p>}
            {s.step === "zip" && FOUNDING_OFFER_V2 && <p className="founding-hero-offer-v2" data-testid="founding-hero-offer-v2"><b>{FOUNDING_OFFER_V2_COPY[esL ? "es" : "en"].lead}</b> {FOUNDING_OFFER_V2_COPY[esL ? "es" : "en"].items.join(" · ")}</p>}
            {s.step === "zip" && <p className="founding-hero-offer" data-testid="founding-hero-offer"><strong>{esL ? "Reserva gratis, sin tarjeta." : "Book free, no card."}</strong></p>}
            {s.step === "zip" && <div className="founding-hero-zips" data-testid="founding-hero-zips">
              <p className="founding-hero-zips-label">{esL ? "Mira tu precio · elige tu zona" : "See your price · choose your area"}</p>
              <div className="founding-hero-zips-row" role="group" aria-label={t("Your ZIP code")}>
                {([['33156', 'Pinecrest'], ['33183', 'Kendall'], ['33186', 'Kendall West']] as const).map(([z, area]) => <button key={z} type="button" className="founding-hero-zip" aria-label={`${z} ${t(area)}`} onClick={() => { track("hero_zip_tap", { zip: z }); go("services", { zip: z }); }}><strong>{t(area)}</strong><span>{z}</span></button>)}
              </div>
              <button type="button" className="founding-hero-zip-other" onClick={() => { quoteCardRef.current?.querySelector('details.founding-other-zip')?.setAttribute('open', ''); quoteCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{t("My ZIP isn't listed")}</button>
            </div>}
            {s.step === "zip" && <p className="founding-hero-serving">{esL ? "Servimos Pinecrest, Kendall y Kendall West." : "Serving Pinecrest, Kendall & Kendall West."}</p>}
            <p data-testid="founding-hero-subline">{heroSubline(s.src, lang)}</p>
            {listing && <a className="founding-rating-line" href={listing.maps_uri} target="_blank" rel="noreferrer"><Stars lang={lang} /> {formatRating(listing.rating)} · {listing.total_count} {t("Google reviews")}</a>}
            {s.step === "zip" && <FoundingReviewStrip reviews={heroReviews} lang={lang} />}
            <div data-testid="founding-left" className="founding-cap-pill"><Users aria-hidden="true" /><div>
              {!isZip(s.zip) || left === null
                ? <>{FOUNDING_CAP} {t("founding homes per ZIP")} · {language === "es" ? "tu precio nunca sube" : "your price never rises"}</>
                : left > 0
                  ? (!showsRemaining(left, FOUNDING_CAP) ? <>{foundingCounter(left, FOUNDING_CAP, lang)}</> : hood ? <>{esL ? `Precio fundador para hogares en ${hood}` : `Founding pricing for ${hood} homes`} · <strong>{esL ? `quedan ${left} de ${FOUNDING_CAP}` : `${left} of ${FOUNDING_CAP} left`}</strong></> : <><strong>{left} {t("of")} {FOUNDING_CAP}</strong> {t("founding homes left in")} {s.zip}</>)
                  : <>{t("Founding homes are fully reserved in")} {s.zip}</>}
            </div></div>
            <p className="founding-first-visits" data-testid="founding-first-visits">{FIRST_VISITS_LINE[lang]}</p>
          </div>
        </div>
      </header>}

      {s.step !== "zip" && <TrustMarquee lang={lang} />}
      {s.step !== "zip" && <FoundingCompactHeader current={stepIdx} language={language} onSelect={i => jumpTo(i)} furthest={furthest} onFaq={() => openFaq('header')} />}
      {s.step === "zip" && <TrustMarquee lang={lang} />}
      <main className="founding-landing-main ff-flow">
        <div id={v5 && s.step !== "zip" ? "fv5" : undefined} className={`founding-quote-wrap ${summaryStep && !v5 ? "has-member-card" : ""}${v5 && s.step !== "zip" ? " fv5 fv5-steps" : ""}`} data-step={s.step} hidden={heroV3 && s.step === "zip" && !v3Other}>
          {/* The card appears only once it has real figures: the statement on Price, the pinned bar on Reserve. */}
          {!v5 && s.step === "reserve" && <MembershipCardBar d={cardData} />}
          <section ref={quoteCardRef} data-step={s.step} data-testid="founding-quote-card" data-step-dir={stepSeen.current.dir} aria-label={t("Your price")} className={`founding-quote-card checkout-premium checkout-embedded ${s.step === "price" ? "founding-quote-overview" : ""} ${s.step === "sizes" ? "founding-stacked-card" : ""}`}>
            {v5 && s.step !== "zip" && s.step !== "done" && <FvSubbar lang={fvLang} zip={s.zip} hood={hood} onBack={back} onZip={() => go("zip")} />}
            {v5 && (s.step === "services" || s.step === "price" || s.step === "reserve") && <FvTitle a={fvTitles[s.step][0]} b={fvTitles[s.step][1]} sub={fvTitles[s.step][2]} />}
            {!v5 && s.step !== "done" && s.step !== "sizes" && (() => {
              const order: Step[] = ["zip", "services", "sizes", "price", "reserve"];
              const es = language === "es";
              const labels = es ? ["ZIP", "Servicios", "Tamaño", "Precio", "1ra visita"] : ["ZIP", "Services", "Size", "Price", "First visit"];
              const titles = es ? ["¿Dónde está tu casa?", "Elige tus servicios", "Tamaño y frecuencia", hood ? `Tu precio fundador en ${hood}` : "Tu precio fundador", hood ? `Reserva tu Tidy en ${hood}` : "Reserva tu Tidy"] : ["Where is your home?", "Choose your services", "Size and frequency", hood ? `Your ${hood} founding price` : "Your founding price", hood ? `Book your Tidy in ${hood}` : "Book your Tidy"];
              const cur = Math.max(0, order.indexOf(s.step));
              if (s.step === "services" || s.step === "price" || s.step === "reserve") return <StepTitle index={cur + 1} label={labels[cur]} parts={stepTitle(s.step, lang)} lang={lang} sub={s.step === "services" ? STORY.atHome(hood, lang) : titles[cur]} />;
              return <>{s.step === "zip" && <CheckoutStepper labels={labels} current={cur} onSelect={i => jumpTo(i)} furthest={furthest} />}<CheckoutBand level={2} title={titles[cur]} /></>;
            })()}
            {!v5 && isHangerSrc(s.src) && s.step !== "done" && s.step !== "zip" && <p className="founding-partner-banner" data-testid="founding-hanger-banner"><Home aria-hidden="true" />{esL ? "Hola, vecino: encontraste nuestra tarjeta en tu puerta." : "Welcome, neighbor — you found our door hanger."}</p>}
            {partner && s.step !== "done" && <p className="founding-partner-banner" data-testid="founding-partner-banner"><Gift aria-hidden="true" />{partnerBanner(partner.name, esL)}</p>}
            {s.step === "zip" && isMetaSrc(s.src) && heroReviews[0] && <p className="fc-meta-review" data-testid="founding-meta-review"><Stars lang={lang} /> <q>{heroReviews[0].text}</q> <cite>{heroReviews[0].name} · Google</cite></p>}
            {s.step === "zip" && <p className={`founding-fine mb-3 text-xs text-ink-faint text-center${isMetaSrc(s.src) ? " fc-meta-line" : ""}`} data-testid="founding-zip-promise">{isMetaSrc(s.src) ? META_LINE[lang] : /^hanger/i.test(s.src) ? (esL ? "Sin tarjeta. Sin cuenta." : "No card. No account.") : t("See your price in 60 seconds. No card. No account.")}</p>}
            {!v5 && s.step !== "price" && s.step !== "sizes" && isZip(s.zip) && left !== null && (
              <div data-testid="founding-live-count" className="founding-live-count" aria-live="polite">
                <span aria-hidden="true" />
                <div className="founding-live-count-message">
                  {left > 0
                    ? (showsRemaining(left, FOUNDING_CAP) ? <><strong>{left} {t("of")} {FOUNDING_CAP}</strong> {t("founding homes left in")} {s.zip}</> : <>{foundingCounter(left, FOUNDING_CAP, lang, s.step === "services" || s.step === "reserve")}</>)
                    : <>{t("Founding homes are fully reserved in")} {s.zip}</>}
                </div>
              </div>
            )}

            {!v5 && s.step !== "sizes" && isZip(s.zip) && left !== null && (left === 0 || showsRemaining(left, FOUNDING_CAP)) && <div className="tidy-capacity-track" role="progressbar" aria-label={t("founding homes reserved")} aria-valuemin={0} aria-valuemax={FOUNDING_CAP} aria-valuenow={FOUNDING_CAP - left}><span style={{ transform: `scaleX(${(FOUNDING_CAP - left) / FOUNDING_CAP})` }} /></div>}

            {/* ZIP is always the dedicated first step. QR codes carry source attribution only. */}
            {s.step === "zip" && (
              <fieldset>
                <legend className="text-sm font-bold">{t("Your ZIP code")}</legend>
                <div className="founding-zip-grid mt-2 grid gap-2">
                  {([['33156', 'Pinecrest'], ['33183', 'Kendall'], ['33186', 'Kendall West']] as const).map(([z, area]) => <Button variant="ghost" key={z} type="button" aria-label={`${z} ${t(area)}`} aria-pressed={s.zip === z} className={`${chip} ${s.zip === z ? on : off} founding-zip-choice`} onClick={() => { track("zip_step_tap", { zip: z }); go("services", { zip: z }); }}><strong>{z}</strong><span>{t(area)}</span></Button>)}
                </div>
                <details className="founding-other-zip mt-3">
                  <summary>{t("My ZIP isn't listed")}</summary>
                  <label className="mt-3 block text-xs font-semibold text-ink-faint" htmlFor="fz-other">{t("Your ZIP code")}</label>
                  <input id="fz-other" inputMode="numeric" autoComplete="postal-code" maxLength={5} className={input} value={otherZip} onChange={(e) => setOtherZip(e.target.value.replace(/\D/g, ""))} />
                  {outside && (waitDone
                    ? <p className="mt-3 rounded-lg bg-accent p-3 text-sm font-semibold">{t("Thanks — we'll email you when we reach")} {otherZip}.</p>
                    : <form onSubmit={joinWaitlist} className="mt-3 rounded-lg bg-accent p-3">
                      <p className="text-sm font-semibold">{t("We're not in your ZIP yet — we'll tell you when we are.")}</p>
                      <label htmlFor="fz-wait" className="mt-2 block text-xs font-semibold">{t("Email")}</label>
                      <input id="fz-wait" type="email" autoComplete="email" required className={input} value={waitEmail} onChange={(e) => setWaitEmail(e.target.value)} />
                      <Button variant="ghost" className={`${primaryBtn} mt-3`}>{t("Tell me when you're here")}</Button>
                    </form>)}
                </details>
                <Button variant="ghost" className={`${primaryBtn} mt-4`} disabled={!isZip(s.zip)} onClick={() => go("services")}>{t("Next")} <ArrowRight aria-hidden="true" /></Button>
              </fieldset>
            )}

            {v5 && s.step === "services" && <>
              <FvServices lang={fvLang} count={services.length} nudged={pickHint > 0 && !services.length}
                hint={!services.length && pickHint > 0 ? FLOW.hint[lang] : ""}
                cards={(["cleaning", "lawn", "detailing"] as FvSvc[]).map(svc => ({ svc, on: services.includes(svc), soon: svc === "detailing" && !carEnabled,
                  from: svc === "cleaning" ? AD_FROM.cleaning : svc === "lawn" ? AD_FROM.lawn : CAR_FROM,
                  line: svc === "cleaning" ? (esL ? "Limpieza completa · Mensual" : "Full home clean · Monthly") : svc === "lawn" ? (esL ? "Corte, bordes, poda y soplado" : "Mow, edge, trim, blow") : carEnabled ? (esL ? "2 lavados al mes, por dentro y por fuera" : "2 washes a month, inside and out") : (esL ? "Únete a la lista prioritaria" : "Join priority list") }))}
                onToggle={(svc, on) => toggleService(svc, on, "card")} onSoon={() => setCarListOpen(true)}
                onSeePrice={seePrice} onCustomize={() => { if (!services.length) { setPickHint(n => n + 1); return; } track("step_jump", { from: "services", to: "sizes", source: "customize" }); go("sizes"); }} />
              <FvTrust lang={fvLang} />
            </>}
            {!v5 && s.step === "services" && (
              <div className="fs">
                <div key={pickHint} className={`sp-list fs-list${carEnabled ? " has-car" : ""}${pickHint && !services.length ? " is-nudged" : ""}`}>
                  {(carEnabled ? (["cleaning", "lawn", "detailing"] as const) : (["cleaning", "lawn"] as const)).map(svc => {
                    const on = services.includes(svc);
                    return <button key={svc} type="button" className={`fs-card ${on ? "is-selected" : ""}`} aria-pressed={on} data-testid={`founding-service-${svc}`} data-service={svc} data-track={SVC_LABEL[svc]} onClick={() => toggleService(svc, !on, "card")}>
                      {svc === "detailing" ? <img src={suvThumb} alt="" width={1200} height={800} decoding="async" /> : (([small, large]) => <img src={small.url} srcSet={`${small.url} 600w, ${large.url} 1200w`} sizes="(min-width: 768px) 640px, 92vw" alt="" width={1200} height={800} decoding="async" />)(svc === "cleaning" ? [faceClean6, faceClean12] : [faceLawn6, faceLawn12])}
                      <span className="fs-state" data-testid={`founding-service-state-${svc}`}><i aria-hidden="true">{on ? <Check /> : <Plus />}</i>{on ? FLOW.added[lang] : FLOW.add[lang]}</span>
                      <span className="fs-copy"><strong>{t(SVC_LABEL[svc])}</strong><b className="fs-from">{FLOW.cardLine[svc][lang]}</b>{svc === "detailing" && <small>{carVisitsLine(launchCfg, lang)}</small>}</span>
                    </button>;
                  })}
                  <FoundingBundleCallout selected={services} lang={lang} onAdd={service => { track("bundle_nudge_click", { service, source: "bundle_bar" }); toggleService(service, true, "bundle_bar"); }} />
                </div>
                {!carEnabled && <CarLine lang={lang} name={t(SVC_LABEL.detailing)} onOpen={() => setCarListOpen(true)} />}
                {!services.length && pickHint > 0 && <p className="fs-hint" role="status" data-testid="founding-service-hint">{FLOW.hint[lang]}</p>}
                <Button className={`${primaryBtn} fs-cta`} data-testid="founding-see-price" aria-disabled={!services.length} onClick={seePrice}>{FLOW.seePrice[lang]} <ArrowRight aria-hidden="true" /></Button>
                <button type="button" className="ts-link fs-included" data-testid="founding-included-link" onClick={() => setIncludedOpen(true)}>{FLOW.included[lang]}</button>
                <p className="founding-service-trust fs-trust">{SERVICE_CARD.trust[lang]}</p>
                <Button variant="link" className="p-0 fs-zip" onClick={() => go("zip")}>{s.zip} · {t("Change ZIP")}</Button>
              </div>
            )}

            {s.step === "sizes" && services.length > 0 && (
              <FoundingSizeEditor language={language} services={services} bathrooms={s.baths}
                frequencyFor={frequencyFor} sizeFor={sizeForEditor}
                header={services.every(x => x === "detailing") ? undefined : v5
                  ? <details className="fv-address" open={!!s.estimate || undefined}><summary>{esL ? "Usar mi dirección para medir mi casa" : "Use my address to size my home"}</summary><AddressEstimateField zip={s.zip} street={s.street} es={esL} estimate={s.estimate ?? null} onStreet={street => set({ street })} onEstimate={applyEstimate} /></details>
                  : <AddressEstimateField zip={s.zip} street={s.street} es={esL} estimate={s.estimate ?? null} onStreet={street => set({ street })} onEstimate={applyEstimate} />}
                titleParts={v5 ? [fvTitles.sizes[0], fvTitles.sizes[1], ""] : undefined} subtitle={v5 ? fvTitles.sizes[2] : undefined}
                effectiveCleaning={cleanSize}
                onSize={(service, size) => { if (size !== sizeForEditor(service) && sizeReselect.current(service)) track("size_reselect", { service, count: 2 }); set({ edited: true, ...(service === 'cleaning' ? { cleaningRange: size, bathsSet: false, ...(typeof size === 'number' ? { baths: typicalBaths(size) } : {}) } : service === 'lawn' ? { lawn: size as Lawn } : { car: size as CanonSize }), sizeChoices: [...new Set([...(s.sizeChoices ?? []), service])] }); }}
                onCadence={(service, cadence) => { if (service !== 'detailing') set({ edited: true, cadence: { ...s.cadence, [service]: cadence }, frequencyChoices: [...new Set([...(s.frequencyChoices ?? []), service])] }); }}
                onBathrooms={baths => {
                  const range = s.cleaningRange, after = typeof range === 'number' ? cleaningSizeFromRange(range, Number(baths)) : null;
                  if (after !== null && after !== range && after !== cleanSize) track("bath_bump", { from: String(range), to: String(after), bathrooms: baths });
                  set({ baths, bathsSet: true, edited: true });
                }}
                bathNote={bathNote(s.cleaningRange ?? null, s.baths, lang)}
                estimateNote={s.estimate ? { cleaning: s.estimate.living_sqft ? `${esL ? 'Aprox.' : 'About'} ${s.estimate.living_sqft.toLocaleString('en-US')} ${esL ? 'pies² habitables' : 'sq ft living area'}. ${ESTIMATE_NOTE[lang]}` : undefined, lawn: s.estimate.turf_sqft ? `${esL ? 'Aprox.' : 'About'} ${s.estimate.turf_sqft.toLocaleString('en-US')} ${esL ? 'pies² de grama' : 'sq ft of grass'}. ${ESTIMATE_NOTE[lang]}` : undefined } : undefined}
                onContinue={() => toPrice('sizes')}
                onBack={back} />
            )}

            {s.step === "price" && (
              <div className="pr">
                {v5 && <FvQuote lang={fvLang} founding={!foundingFull} ready={ready} ctaText={RESERVE_CTA[lang]}
                  fromLabel={anyQuote ? FLOW.totalFrom[lang] : undefined}
                  totalText={yearlyOne ? `$${(cleaningAnnualCents(priced[0].size as CleaningSize, priced[0].cadence) / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}` : money(anyQuote ? fromTotal : total)}
                  perText={yearlyOne ? (esL ? "/año" : "/yr") : per}
                  lines={cardData.lines.filter(l => l.amount).map(l => ({ svc: l.service as FvSvc, name: l.name, detail: l.detail, amount: l.amount! }))}
                  onEdit={() => go("sizes")}
                  totalPlain={!anyQuote && !yearlyOne && total > 0 ? money(total) : null}
                  credit={fvCredit && !yearlyOne ? { label: fvCredit.label, amount: `−$${fvCredit.cents / 100}` } : null}
                  firstMonth={fvCredit && !yearlyOne && total * 100 > fvCredit.cents ? money(total - fvCredit.cents / 100) : null}
                  onBook={() => { track("price_cta_click", { source: "v5_quote" }); go("reserve"); }}
                  guarantee={!foundingFull
                    ? <><b>{esL ? "Te encanta tu primera visita o es gratis." : "Love your first visit or it's free."}</b><p>{t("Not right? Tell us within 48 hours and we'll come back and fix it, free.")}</p></>
                    : <><b>{esL ? "Garantía de 48 horas." : "48-hour service guarantee."}</b><p>{t("Not right? Tell us within 48 hours and we'll come back and fix it, free.")}</p></>} />}
                {apprLive && !anyQuote && !yearlyOne && total > 0 && <AppreciationAsk lang={esL ? "es" : "en"} value={s.appreciation ?? null} onChange={(v) => set({ appreciation: v })} monthly={total} introCredit={!!fvCredit} startOpen={params.get("appr") === "1"} />}
                {v5 && priceStartLine && <p className="founding-launch-note"><CalendarDays aria-hidden="true" />{priceStartLine}.</p>}
                {!v5 && <div className="tm-inline"><MembershipCard d={cardData} face="back" /></div>}
                {!v5 && <div className="founding-summary-panel">
                {priced.length > 0 && (
                  <div className="founding-price-stats text-center">
                    <Stat label={s.yearly && priced.length === 1 && priced[0]?.service === 'cleaning' ? (language === 'es' ? 'Pago anual' : 'Yearly payment') : anyQuote ? FLOW.totalFrom[lang] : t("Monthly total")} value={s.yearly && priced.length === 1 && priced[0]?.service === 'cleaning' ? `$${(cleaningAnnualCents(priced[0].size as CleaningSize,priced[0].cadence)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}` : <Ticker n={anyQuote ? fromTotal : total} suffix={per} />} big className="founding-price-total" />
                    <Stat label={t("Visits a month")} value={<span data-testid="founding-visits">{aboutVisits(visitsShown, lang)}</span>} />
                    <Stat label={language === 'es' ? 'Servicios' : 'Services'} value={String(priced.length)} />
                  </div>
                )}
                {!foundingFull && <PriceScarcity line={priceScarcityLine({ on: scarcityOn, claimed: homes, cap: FOUNDING_CAP, zip: s.zip, lang })} lock={RATE_LOCK[lang]} />}
                {!foundingFull && <p className="founding-refer-line" data-testid="founding-credit-line"><Gift aria-hidden="true" />{FOUNDING_CREDIT[lang]}</p>}

                {priceStartLine && <p className="founding-launch-note"><CalendarDays aria-hidden="true" />{priceStartLine}.</p>}
                {partner && <p className="founding-partner-credit" data-testid="founding-partner-credit"><Gift aria-hidden="true" />{partnerCreditLine}</p>}
                <p className="founding-guarantee"><ShieldCheck aria-hidden="true" />{t("Not right? Tell us within 48 hours and we'll come back and fix it, free.")}</p>
                {/* P3-a (Dec 22): how and when they pay, next to the price, in the site's existing wording. */}
                <p className="founding-billing-line" data-testid="founding-billing-line"><CalendarDays aria-hidden="true" />{esL ? "$0 hoy. No se cobra nada hasta después de tu primera visita, y luego en la misma fecha cada mes." : "$0 today. Nothing is charged until after your first visit, then on the same date each month."} {t("Cancel anytime. No contracts.")}</p>
                </div>}
                {!v5 && <>{!foundingFull && <FirstVisitBand lang={lang} />}
                <TrustBand lang={lang} />
                <div className="founding-stats"><ProofBar /></div>
                <div className="founding-services-title"><h2>{language === 'es' ? 'Tus servicios' : 'Your Services'}</h2><Button variant="link" onClick={() => go('services')}>{language === 'es' ? 'Cambiar servicios' : 'Change services'}</Button></div>
                <div className="founding-service-list">
                  {SVCS.map(svc => {
                    const line = lines.find(l => l?.service === svc);
                    const selected = services.includes(svc);
                    const img = <img data-brand-edit="true" src={svc === 'cleaning' ? livingRoom : svc === 'lawn' ? lawnCard6 : suvThumb} alt="" width={160} height={100} loading="lazy" decoding="async" />;
                    if (svc === 'detailing' && !carEnabled) return <CarLine key={svc} lang={lang} name={t(SVC_LABEL[svc])} onOpen={() => setCarListOpen(true)} />;
                    const detail = cardData.lines.find(l => l.service === svc)?.detail;
                    return <div key={svc} className="founding-service-row">
                      {img}
                      <Switch aria-label={t(SVC_LABEL[svc])} checked={selected} onCheckedChange={picked => picked ? addServiceAtPrice(svc) : set({ services: services.filter(x => x !== svc) })} />
                      <Button variant="ghost" className="founding-service-detail" onClick={() => selected ? go('sizes', { editingService: svc }) : addServiceAtPrice(svc)}>
                        <span className="founding-service-copy"><strong>{t(SVC_LABEL[svc])}</strong>
                          <small data-testid={selected ? `founding-service-detail-${svc}` : undefined}>{selected && detail ? detail : svc === 'detailing' ? t('2 washes a month') : t(CAD_LABEL['monthly'])}</small></span>
                        {!selected && <b>{`${t('from')} ${money(SIZE_PRICES[svc][1])}${per}`}</b>}<ChevronRight aria-hidden="true" />
                      </Button>
                    </div>;
                  })}
                </div></>}
                <PriceIncluded services={services} lang={lang} />
                {(() => { const lines = availabilityLines(availability.map, services, esL ? "es" : "en"); return lines.length ? <p className="founding-quote-path" data-testid="founding-availability"><ShieldCheck aria-hidden="true" /><span>{lines.join(" ")}</span></p> : null; })()}
                {anyQuote && <p className="founding-quote-path" data-testid="founding-quote-path"><ShieldCheck aria-hidden="true" /><span><strong>{(cleanSize === 'quote' ? FLOW.walkthrough : FLOW.lawnMeasure)[lang]}</strong> {language === 'es' ? '$0 hoy. No se cobra nada hasta que confirmes.' : '$0 today. Nothing is charged until you confirm.'}</span></p>}
                {cleanSize === 'quote' && <CleaningWalkthroughSlots value={s.walkthroughSlot ?? ''} onChange={walkthroughSlot => set({ walkthroughSlot })} />}

                {giftCount > 0 && (
                  <fieldset className="founding-gift-panel pk">
                    <legend className="sr-only">{t("Free add-on")}</legend>
                    <div className="founding-gift-heading"><Gift aria-hidden="true" /><div><h3>{language === 'es' ? 'Tu complemento premium gratis' : 'Your Free Premium Add-On'}</h3><p>{giftCount === 1 ? t("You've unlocked one free premium add-on every month") : t("You've unlocked two free premium add-ons every month")}</p></div></div>
                    <div className="founding-addon-grid">
                      {giftPool.map(a => {
                        const picked = s.gifts.includes(a.key);
                        return <Button key={a.key} variant="outline" type="button" aria-pressed={picked} className={`founding-addon-choice ${picked ? 'is-selected' : ''}`} onClick={() => set({ gifts: picked ? s.gifts.filter(g => g !== a.key) : [...s.gifts, a.key].slice(-giftCount) })}>
                          <img src={addonPhotos[`/src/assets/founding-addons/${a.key}.jpg`]} alt="" width={88} height={66} loading="lazy" />
                          {topGift === a.key && <em className="founding-best-value">{HIGHEST_VALUE[lang]}</em>}
                          <span><strong>{t(a.name)}</strong><small>{money(a.price)} {t("value")}</small></span><span className="founding-choice-check">{picked && <Check aria-hidden="true" />}</span>
                        </Button>;
                      })}
                    </div>
                  </fieldset>
                )}

                <PriceReviews reviews={heroReviews} lang={lang} />
                <PriceFaq lang={lang} />
                <Button variant="link" type="button" className="founding-faq-link" data-testid="founding-faq-link" onClick={() => openFaq('price')}>{esL ? 'Más preguntas' : 'More questions'}</Button>
                <CareContact lang={lang} step="price" source="price" open={careIsOpen} onCall={() => logEvent("tap_to_call", s, language)} />
                <HoldPrice session={sessionId()} zip={s.zip} services={services} src={s.src} lang={lang} step={s.step} total={total} />
                {!v5 && <Button variant="link" className="founding-back" onClick={back}><ArrowLeft aria-hidden="true" />{t("Back")}</Button>}
              </div>
            )}

            {v5 && s.step === "reserve" && <FvBookSummary lang={fvLang} total={money(anyQuote ? fromTotal : total)} per={per} fromLabel={anyQuote ? FLOW.from[lang] : undefined} detail={fvPlanLine}
              credit={fvCredit && !yearlyOne ? { label: fvCredit.label, amount: `−$${fvCredit.cents / 100}` } : null}
              firstMonth={fvCredit && !yearlyOne && total * 100 > fvCredit.cents ? money(total - fvCredit.cents / 100) : null} />}
            {s.step === "reserve" && (
              <form onSubmit={reserve} noValidate className="space-y-3 rs">
                {!v5 && <ReserveHeader line={t("Book your Tidy — no card, no account, no password.")} />}
                <input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 opacity-0" />
                {v5 ? <h3 className="fv-form-head">{esL ? "Tus datos." : "Your details."}</h3> : <h3 className="rs-head">{STORY.details[lang]}</h3>}
                <Field id="f-name" filled={!!fullName} valid={fullName.trim().length > 1} label={RESERVE_FORM.fullName[lang]} error={touched["f-name"] && !fullName.trim() ? RESERVE_FORM.nameError[lang] : ""}><input id="f-name" autoComplete="name" className={input} value={fullName} onChange={(e) => { const n = splitFullName(e.target.value); set({ name: e.target.value, first: n.first, last: n.last }); }} onBlur={() => setTouched(o => ({ ...o, "f-name": true }))} required /></Field>
                <Field id="f-phone" filled={!!s.phone} valid={phoneOk} label={t("Mobile")} error={touched["f-phone"] && !phoneOk ? t("Enter a 10-digit US mobile number.") : ""}><input id="f-phone" type="tel" inputMode="tel" autoComplete="tel-national" className={input} value={s.phone} onChange={(e) => set({ phone: e.target.value })} onBlur={() => { setTouched(o => ({ ...o, "f-phone": true })); savePartial.current(); }} required /></Field>
                <Field id="f-email" filled={!!s.email} valid={emailOk} label={t("Email")} error={touched["f-email"] && !emailOk ? t("Enter a valid email.") : ""}><input id="f-email" type="email" autoComplete="email" className={input} value={s.email} onChange={(e) => set({ email: e.target.value })} onBlur={() => { setTouched(o => ({ ...o, "f-email": true })); savePartial.current(); }} required /></Field>
                <Field id="f-street" filled={!!s.street} valid={s.street.trim().length >= 5} label={t("Service address")} error={touched["f-street"] && s.street.trim().length < 5 ? RESERVE_FORM.streetError[lang] : ""}><input id="f-street" autoComplete="street-address" className={input} value={s.street} onChange={(e) => set({ street: e.target.value })} onBlur={() => setTouched(o => ({ ...o, "f-street": true }))} required /></Field>
                {zipEdit
                  ? <Field id="f-zip" label={t("ZIP")}><select id="f-zip" className={input} value={s.zip} onChange={(e) => { set({ zip: e.target.value }); setZipEdit(false); }}>{FOUNDING_ZIPS.map((z) => <option key={z}>{z}</option>)}</select></Field>
                  : <p className="fc-zip-line" data-testid="founding-zip-line">ZIP {s.zip}{hood ? ` · ${hood}` : ""} · <button type="button" onClick={() => setZipEdit(true)}>{RESERVE_FORM.change[lang]}</button></p>}
                {v5 && <h3 className="fv-form-head" style={{ marginTop: 18 }}>{esL ? "Tu visita preferida." : "Your preferred visit."}</h3>}
                <div className="space-y-3" data-testid="founding-first-visit">
                  <p className="text-sm font-semibold">{BOOKING_STEP.lead[lang]}</p>
                  {booking.days.length > 0
                    ? <Field id="f-day" label={t("Preferred day")}>
                        <select id="f-day" className={input} value={s.day} onChange={(e) => set({ day: e.target.value })}>
                          <option value="">{esL ? "Sin preferencia" : "No preference"}</option>{booking.days.map((d) => <option key={d} value={d}>{t(d)}</option>)}
                        </select>
                      </Field>
                    : <p className="text-sm text-ink-faint" data-testid="founding-day-pending">{BOOKING_STEP.pending[lang]}</p>}
                  <p id="f-time-label" className="text-xs font-semibold">{BOOKING_STEP.window[lang]}</p>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="f-time-label">
                    {(["morning", "afternoon"] as const).map((v) => <Button variant="ghost" key={v} type="button" role="radio" aria-checked={s.time === v} className={`${chip} ${s.time === v ? on : off}`} onClick={() => set({ time: v })}>{v === "morning" ? t("Mornings") : t("Afternoons")}</Button>)}
                  </div>
                  {s.day && booking.days.filter((d) => d !== s.day).length > 0 && (
                    <div data-testid="founding-alt-days">
                      <p id="f-alt-label" className="text-xs font-semibold">{esL ? "Otros días que te sirven (opcional)" : "Other days that work (optional)"}</p>
                      <div className="mt-1 grid grid-cols-3 gap-2" role="group" aria-labelledby="f-alt-label">
                        {booking.days.filter((d) => d !== s.day).map((d) => { const picked = (s.altDays ?? []).includes(d); return <Button variant="ghost" key={d} type="button" aria-pressed={picked} className={`${chip} ${picked ? on : off}`} onClick={() => set({ altDays: picked ? (s.altDays ?? []).filter((x) => x !== d) : [...(s.altDays ?? []), d] })}>{t(d)}</Button>; })}
                      </div>
                    </div>
                  )}
                </div>
                <details className="fc-prefs" data-testid="founding-prefs">
                  <summary>{RESERVE_FORM.prefs[lang]}</summary>
                  <div className="space-y-3">
                    <p className="text-xs text-ink-faint">{t("Mon–Sat, 8:00 AM – 6:00 PM ET.")}</p>
                    <div data-testid="founding-absence">
                      <p id="f-abs-label" className="text-xs font-semibold">{esL ? "Si tu Pro habitual no está disponible" : "If your regular Pro is ever unavailable"}</p>
                      <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="f-abs-label">
                        {([["ask", esL ? "Pregúntame primero" : "Ask me first"], ["alternate", esL ? "Otro Pro calificado" : "A qualified alternate"], ["reschedule", esL ? "Otro día con mi Pro" : "Another day with my Pro"]] as const).map(([k, label]) => { const picked = (s.absence ?? "ask") === k; return <Button variant="ghost" key={k} type="button" role="radio" aria-checked={picked} className={`${chip} ${picked ? on : off}`} onClick={() => set({ absence: k })}>{label}</Button>; })}
                      </div>
                    </div>
                    {!srcHeard && <HeardFromField optional value={s.heardFrom ?? ''} onChange={heardFrom => set({ heardFrom })} />}
                    <ConsentCheckbox required={false} checked={!!s.emailOpt} onCheckedChange={v => set({ emailOpt: v })}>
                      {esL ? "Envíame mi precio guardado por correo." : "Email me my saved price."}
                    </ConsentCheckbox>
                  </div>
                </details>
                <ConsentCheckbox required={false} checked={s.sms} onCheckedChange={v => set({ sms: v })}>
                  {esL ? "Envíame por texto mi confirmación y actualizaciones. Pueden aplicar tarifas de mensajes y datos. Responde STOP para cancelar." : "Text me my confirmation and updates. Msg & data rates may apply. Reply STOP to opt out."}
                </ConsentCheckbox>
                {services.includes("detailing") && (
                  <div className="space-y-3">
                    <SpigotQuestion value={spigot} onChange={setSpigot} />
                    <OutletQuestion value={outlet} onChange={setOutlet} />
                  </div>
                )}
                <ScopeAcceptChecks groups={scopeGroups} checked={scopeChecked} onChange={setScopeChecked} cleaningSize={typeof cleanSize === 'number' ? cleanSize : null} single={singleAgree} collapsed={!!singleAgree} />
                {err && <p role="alert" className="text-sm font-semibold text-destructive">{err}</p>}
                {partner && <p className="founding-partner-credit"><Gift aria-hidden="true" />{partnerCreditLine}</p>}
{!v5 && <><div className="founding-reserve-summary" data-testid="founding-reserve-summary">
                  {priced.length > 0 && <p className="founding-reserve-total"><span>{STEPS_COPY.planTotal[lang]}</span><strong>{money(total)}{per}</strong></p>}
                  <p className="fc-summary-line"><ShieldCheck aria-hidden="true" />{RESERVE_FORM.summary[lang]}</p>
                </div>
                <div className="founding-after-compact" data-testid="founding-after-compact">
                  <p>{RESERVE_FORM.nextTitle[lang]}</p>
                  <ol>{nextSteps(lang).map((line, i) => <li key={i}><span aria-hidden="true">{i + 1}</span><span>{line}</span></li>)}</ol>
                </div></>}
                <CareContact lang={lang} step="reserve" source="reserve" open={careIsOpen} onCall={() => logEvent("tap_to_call", s, language)} />
                <div className="fc-submit"><ConsentContinue disabled={!scopeOk}><Button type="submit" className="booking-submit" data-testid="founding-reserve-submit" loading={busy} disabled={busy}>{busy ? t("Saving…") : RESERVE_CTA[lang]}</Button></ConsentContinue></div>
                {v5 && <p className="fv-due">{esL ? "$0 hoy · pagas después de tu primera visita" : "$0 today · pay after your first visit"}</p>}
                {!v5 && <Button variant="ghost" type="button" className="ts-btn ts-btn-secondary w-full" onClick={back}><ArrowLeft aria-hidden="true" />{t("Back to my price")}</Button>}
              </form>
            )}

            {s.step === "done" && (
              <div className="text-center" role="status">
                <StarBurst />
                <svg className="founding-done-check" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M15 27l8 8 15-17" /></svg>
                <h2 className="text-2xl font-extrabold">{t("You're booked. No charge today.")}</h2>
                {result?.updated && <p className="mt-1 text-sm font-semibold text-primary">{t("We found your earlier booking and updated it.")}</p>}
                <p className="mt-2 font-semibold">{startsLine(launchCfg, lang, services, 'long', true)}.</p>
                <p className="mt-2 text-sm">{t("Tidy Customer Care will text you to confirm your first visit day.")}</p>
                <p className="mt-2 text-sm">{t("You confirm your plan and add your card 48 hours before that visit. Nothing is charged until after your first visit.")}</p>
                {!result?.founding && <p className="mt-2 text-sm">{t("Founding homes are fully reserved in")} {s.zip} — {t("you're booking at standard terms.")}</p>}
                <ul className="mt-3 divide-y divide-border text-left text-sm">
                  {lines.map((l) => l && <li key={l.service} className="flex justify-between py-2"><span>{t(SVC_LABEL[l.service])}</span><b>{l.quote ? t("Custom quote") : `${money(l.monthly)}${per}`}</b></li>)}
                  {priced.length > 0 && <li className="flex justify-between py-2 font-bold"><span>{t("Monthly total")}</span><span>{money(total)}{per}</span></li>}
                  <li className="py-2">{s.day ? `${t(s.day)} · ` : ""}{s.time === "morning" ? t("Mornings") : t("Afternoons")} · {s.zip}</li>
                  {s.gifts.length > 0 && <li className="py-2">{t("Free add-on")}: {s.gifts.map((g) => t(GIFT_ELIGIBLE_ADDONS.find((a) => a.key === g)?.name ?? g)).join(", ")}</li>}
                </ul>
                <p className="mt-3 text-xs text-ink-faint">{t("A confirmation email is on its way.")}</p>
              </div>
            )}
          </section>
          {!v5 && summaryStep && <aside className="tm-rail" data-testid="founding-summary" aria-label={CARD.open[lang]}><MembershipCard d={cardData} face="back" footer={s.step === "price" ? <div className="fl-summary-action">
            <Button type="button" className="founding-plan-bar-cta" data-testid="founding-summary-cta" disabled={!ready} onClick={() => { track("price_cta_click", { source: "summary" }); go("reserve"); }}>{RESERVE_CTA[lang]}<ArrowRight aria-hidden="true" /></Button>
            <small>{BAR_TRUST[lang]}</small>
          </div> : undefined} /></aside>}
        </div>

        {/* BELOW THE FOLD — owner, Dec 23 2026: the home page's v5 sections, below this page's own hero. ?flow=classic keeps the previous ones. */}
        {v5 ? <Suspense fallback={<div className="min-h-48" />}>
          <FoundingBelow onStart={() => { track("price_cta_click", { source: "v5_below" }); if (s.step === "zip") { window.scrollTo({ top: 0, behavior: "smooth" }); window.setTimeout(() => document.querySelector<HTMLInputElement>('[data-testid="fh3-zip-input"]')?.focus({ preventScroll: true }), 450); } else document.querySelector(".founding-quote-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
        </Suspense> : <>
        {s.step === "zip" && <FoundingReviewStrip reviews={heroReviews} lang={lang} placement="below" />}
        <FoundingCompare lang={lang} foundingOpen={!foundingFull} />
        <Reveal as="section" className={`founding-benefits-section ${foundingFull ? "is-full" : ""}`}>
          {foundingFull ? (
            <div className="founding-standard-card"><ShieldCheck aria-hidden="true" /><p><strong>{t("Founding homes are fully reserved in")} {s.zip}</strong><span>{t("You're booking at standard terms — same guarantee, same Tidy team, cancel anytime.")}</span></p></div>
          ) : (
            <><h2 className="founding-benefits-divider"><span>{t("Founding member benefits")}</span></h2>
            <ul className="founding-benefits-grid">
              {FOUNDING_BENEFITS.map((b, index) => {
                const Icon = [LockKeyhole, Star, Gift, UserRoundCheck][index];
                return <li key={b} style={{ animationDelay: `${index * 110}ms` }}><span><Icon aria-hidden="true" /></span><strong>{t(b).replace("regular Pro ", "regular Pro ")}</strong></li>;
              })}
            </ul></>
          )}
        </Reveal>

        <Reveal as="section" className="founding-plans-section">
          <div className="founding-section-shell">
            <p className="founding-eyebrow">{t("Simple, transparent pricing")}</p>
            <h2>{t("Plans from $45 a month.")}</h2>
            <p className="founding-section-lead">{t("Bundle the services you want. One simple bill. No hidden fees.")}</p>
            <ul className="founding-plan-grid">
              {[
                { svc: "cleaning" as Svc, label: "House Cleaning", price: 139, image: planCleaning, small: planCleaning600, obj: objHouse, Icon: Sparkles, tone: "gold" },
                { svc: "lawn" as Svc, label: "Lawn Care", price: 45, image: planLawn, small: planLawn600, obj: objLawn, Icon: Leaf, tone: "green" },
                { svc: "detailing" as Svc, label: "Car Care", price: SIZE_PRICES.detailing[1], image: planCar, small: planCar600, obj: objCar, Icon: CarFront, tone: "blue" },
              ].map(({ svc, label, price, image, small, obj, Icon, tone }, index) => (
                <li key={label} className={`founding-plan-card${svc === 'detailing' && !carEnabled ? ' is-later' : ''}`} style={{ animationDelay: `${index * 120}ms` }}>
                  <picture data-fx-progress><img data-brand-edit="true" src={image} srcSet={`${small} 600w, ${image} 1200w`} sizes="(min-width: 768px) 380px, 92vw" alt={t(label)} width={1200} height={675} loading="lazy" decoding="async" /></picture>
                  <img className="ff-plan-obj" src={obj} alt="" aria-hidden="true" loading="lazy" decoding="async" style={{ ["--i" as string]: index }} />
                  <div><Icon className={`founding-plan-icon is-${tone}`} aria-hidden="true" /><span><strong>{t(label)}{svc === 'detailing' && !carEnabled && <em className="founding-later-chip">{CAR_CHIP[lang]}</em>}</strong><small data-testid={svc === 'detailing' ? 'founding-car-plan-line' : undefined}>{svc === 'detailing' ? CAR_CARD.plan[lang] : <>{t("from")} ${price} {t("a month")}</>}</small><small className="founding-from-detail" data-testid={svc === 'detailing' ? 'founding-car-detail-line' : undefined}>{svc === 'detailing' ? CAR_CARD.detail[lang] : fromPriceDetail(svc, lang)}</small>{svc === 'detailing' && <small className="founding-from-detail" data-testid="founding-car-start-line">{carVisitsLine(launchCfg, lang)}</small>}</span><Button variant="ghost" type="button" aria-label={svc === 'detailing' && !carEnabled ? CAR_SOON[lang] : `${t("Add")} ${t(label)}`} onClick={() => svc === 'detailing' && !carEnabled ? setCarListOpen(true) : isZip(s.zip) ? go("sizes", serviceAddition(svc)) : go("zip", serviceAddition(svc))}>+</Button></div>
                  <PlanIncluded group={svc === 'cleaning' ? 'cleaning' : svc === 'lawn' ? 'lawn' : 'car_care'} lang={lang} />
                </li>
              ))}
            </ul>
          </div>
        </Reveal>

        <Reveal as="section" className="founding-how-section">
          <div className="founding-section-shell">
            <p className="founding-eyebrow">{AFTER_RESERVE.eyebrow[lang]}</p>
            <h2>{AFTER_RESERVE.heading[lang]}</h2>
            <AfterReserveSteps lang={lang} />
          </div>
        </Reveal>

        <section className="founding-trust-section" data-fx-in>
          <ul>
            {TRUST_BADGES.map((b, i) => { const Icon = { insured: ShieldCheck, vetted: UserRoundCheck, photo: Camera, guarantee: Clock3, cancel: CalendarDays }[b.key]; return <li key={b.key} style={{ ["--i" as string]: i }}><Icon aria-hidden="true" /><strong>{b.label[lang]}</strong></li>; })}
          </ul>
        </section>

        <Reveal as="section" className="founding-footer-section">
          <Link to={`/refer${language === "es" ? "?lang=es" : ""}`} className="founding-refer-card">
            <Gift aria-hidden="true" /><span><strong>{REFERRAL_COPY.headline[lang]}</strong><small>{REFERRAL_COPY.support[lang]}</small></span><ArrowRight aria-hidden="true" />
          </Link>
          <ConciergeNote lang={lang} onCall={() => { logEvent("tap_to_call", s, language); track("call_tap", { source: "footer" }); }} />
          <p className="founding-cancel">{t("Cancel anytime. No contracts.")}</p>
          <LegalRow tone="light" className="founding-legal-row" />
        </Reveal></>}
      </main>
      {!v5 && showPlanBar && (
        <aside className="founding-plan-bar" data-testid="founding-plan-bar" aria-label={language === "es" ? "Tu plan" : "Your plan"}>
          <div className="founding-plan-bar-total min-w-0">
            <span>{language === "es" ? "Tu plan" : "Your plan"}</span>
            <strong>{anyQuote && <em className="founding-plan-bar-from">{FLOW.from[lang]} </em>}{money(anyQuote ? fromTotal : total)}<small>{per}</small></strong>
            {giftCount > 0 && <p>{language === "es"
              ? giftCount === 2 ? "3er servicio: dos complementos premium gratis cada mes" : "2.º servicio: un complemento premium gratis cada mes"
              : giftCount === 2 ? "3rd service: two free premium add-ons every month" : "2nd service: a free premium add-on every month"}</p>}
          </div>
          <div className="founding-plan-bar-action">
            <Button type="button" className="founding-plan-bar-cta" data-testid="founding-reserve-cta" disabled={!ready} onClick={() => { track("price_cta_click", { source: "plan_bar" }); go("reserve"); }}>
              {RESERVE_CTA[lang]}<ArrowRight aria-hidden="true" />
            </Button>
            <small data-testid="founding-plan-bar-trust">{BAR_TRUST[lang]}</small>
          </div>
        </aside>
      )}
      <Sheet open={includedOpen} onOpenChange={setIncludedOpen}><SheetContent side="bottom" className="founding-landing founding-editor-scope-sheet" data-testid="founding-included-drawer"><SheetHeader><SheetTitle>{FLOW.included[lang]}</SheetTitle><SheetDescription>{FLOW.includedLead[lang]}</SheetDescription></SheetHeader>
        {includedOpen && (["cleaning", "lawn"] as const).filter(svc => !services.length || services.includes(svc) || services.every(x => x === "detailing")).map(svc => <section key={svc} className="fs-scope"><h3>{t(SVC_LABEL[svc])}</h3><ScopeFull group={svc} /></section>)}
      </SheetContent></Sheet>
      <FoundingFaqDrawer open={faqOpen} onOpenChange={setFaqOpen} language={language} onQuestion={id => track("faq_question", { label: id })} />
      <CarWaitlist open={carListOpen} onOpenChange={setCarListOpen} language={language} zip={s.zip} src={s.src} page="founding" onJoined={() => track("car_waitlist_joined", {})} />
      {pricePromptOpen && (
        <div className="founding-price-prompt-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) dismissPriceTextPrompt(); }}>
          <section className="founding-price-prompt" role="dialog" aria-modal="true" aria-labelledby="founding-price-prompt-title">
            <Button ref={pricePromptCloseRef} type="button" variant="ghost" className="founding-price-prompt-close" aria-label={language === "es" ? "Cerrar" : "Close"} onClick={dismissPriceTextPrompt}><X aria-hidden="true" /></Button>
            <h2 id="founding-price-prompt-title">{HOLD.title[lang]}</h2>
            <p className="fc-hold-lead">{HOLD.lead[lang]}</p>
            <HoldPrice session={sessionId()} zip={s.zip} services={services} src={s.src} lang={lang} step={s.step} total={total} startOpen idPrefix="exit-hold" onSaved={completePriceTextPrompt} />
          </section>
        </div>
      )}
      {!v5 && isPhone && s.step === "services" && !showPlanBar && (
        <div className={`founding-step-bar ${services.length ? 'is-ready' : ''}`} data-testid="founding-step-bar">
          <button type="button" data-testid="founding-step-bar-cta" aria-disabled={!services.length} onClick={seePrice}>
            <span id="founding-step-bar-hint">{services.length ? STEP_BAR.count(services.length, lang) : FLOW.hint[lang]}</span><strong>{FLOW.seePrice[lang]} <ArrowRight aria-hidden="true" /></strong>
          </button>
        </div>
      )}
      {!v5 && isPhone && !quoteVisible && s.step !== "done" && s.step !== "services" && !showPlanBar && !(zipHero && heroZipVisible) && (
        <div className="founding-sticky-bar">
          <Button variant="ghost" type="button" data-testid="founding-sticky-cta" className="founding-sticky-quote" onClick={zipHero ? focusHeroZip : scrollQuoteIntoView}>
            <span>{esL ? "Ver mi precio" : "See my price"}</span>
            {isZip(s.zip) && left !== null && <small>{foundingCounter(left, FOUNDING_CAP, lang)}</small>}
          </Button>
          {careIsOpen
            ? <a className="founding-sticky-call" href={`tel:${PHONE_TEL}`} aria-label={`${CONTACT.call[lang]} ${PHONE_DISPLAY}`} onClick={() => { logEvent("tap_to_call", s, language); track("call_tap", { source: "sticky_bar" }); }}>{CONTACT.call[lang]}</a>
            : <button type="button" className="founding-sticky-call" data-testid="founding-sticky-text" aria-label={afterHoursLine(lang)} onClick={() => { track("text_tap", { source: "sticky_bar" }); openTidyChat({ kind: "reserve", step: s.step }); }}>{CONTACT.textShort[lang]}</button>}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, big, className = "" }: { label: string; value: React.ReactNode; big?: boolean; className?: string }) {
  return <div className={`founding-price-stat rounded-xl bg-accent p-2 ${className}`}><p className={`${big ? "text-xl" : "text-lg"} whitespace-nowrap font-extrabold`}>{value}</p><p className="founding-fine text-[11px] text-ink-faint">{label}</p></div>;
}
/** Car Care while it is not bookable: one slim line that opens the priority list, never a card that can stall the flow. */
function CarLine({ lang, name, onOpen }: { lang: "en" | "es"; name: string; onOpen: () => void }) {
  return <button type="button" className="fs-car" data-testid="founding-car-soon" data-track="Car Care priority list" aria-label={`${name}: ${CAR_SOON[lang]}`} onClick={onOpen}><CarFront aria-hidden="true" /><span>{name} · {FLOW.carSoon[lang]} · <u>{FLOW.carNotify[lang]}</u></span></button>;
}
/** Price that rolls to its new value whenever the quote changes. */
function Ticker({ n, suffix = "" }: { n: number; suffix?: string }) {
  return <span className="founding-ticker"><AnimatedNumber value={n} duration={600} format={v => `$${Math.round(v).toLocaleString()}`} /><span className="founding-price-suffix">{suffix}</span></span>;
}
/** Floating-label field (brand kit `.ts-field`): the label rises when focused or filled; a check fades in once valid. */
function Field({ id, label, error, filled = true, valid = false, children }: { id: string; label: string; error?: string; filled?: boolean; valid?: boolean; children: React.ReactNode }) {
  return <div className={`ts-field${filled ? " is-filled" : ""}${valid && !error ? " is-valid" : ""}${error ? " has-error" : ""}`}><label htmlFor={id}>{label}</label>{children}{error && <p role="alert">{error}</p>}</div>;
}

/** Optional street address right after the ZIP: county records pre-select the sizes. Skipping is always allowed. */
function AddressEstimateField({ zip, street, es, estimate, onStreet, onEstimate }: { zip: string; street: string; es: boolean; estimate: AddressEstimate | null; onStreet: (street: string) => void; onEstimate: (estimate: AddressEstimate | null) => void }) {
  const [state, setState] = useState<"idle" | "busy" | "missed">("idle");
  const lang = es ? "es" : "en";
  const current = estimate && estimate.zip === zip && estimate.street === street.trim() ? estimate : null;
  const lookup = async () => {
    const value = street.trim();
    if (value.length < 5 || state === "busy") return;
    setState("busy");
    const { data, error } = await supabase.functions.invoke("address-estimate", { body: { street: value, zip } });
    const found = error ? null : toEstimate(data, value, zip);
    onEstimate(found);
    setState(found ? "idle" : "missed");
  };
  return (
    <div className="founding-address-estimate fa" data-testid="founding-address-estimate">
      <div className="founding-address-row">
        <input id="fa-street" autoComplete="street-address" aria-label={FLOW.addressTitle[lang]} placeholder={FLOW.addressPlaceholder[lang]} value={street} onChange={e => { onStreet(e.target.value); if (state === "missed") setState("idle"); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void lookup(); } }} />
        <Button type="button" className="ts-btn ts-btn-primary fa-go" data-testid="founding-autosize-go" data-track="Size my home" disabled={street.trim().length < 5 || state === "busy"} onClick={() => void lookup()}>{state === "busy" ? (es ? "Buscando…" : "Looking up…") : FLOW.addressButton[lang]}</Button>
      </div>
      {current
        ? <><p className="founding-address-note is-found" role="status"><Check aria-hidden="true" />{[current.living_sqft ? `${current.living_sqft.toLocaleString("en-US")} ${es ? "pies² de casa" : "sq ft home"}` : "", current.turf_sqft ? `${es ? "aprox." : "about"} ${current.turf_sqft.toLocaleString("en-US")} ${es ? "pies² de grama" : "sq ft of grass"}` : ""].filter(Boolean).join(" · ")}. {ESTIMATE_NOTE[es ? "es" : "en"]}</p>{current.turf_ask && <fieldset className="founding-turf-check" data-testid="founding-turf-check"><legend>{TURF_CHECK_QUESTION[es ? "es" : "en"]}</legend><div>{TURF_CHECKS.map(o => <button key={o.key} type="button" aria-pressed={current.turf_check === o.key} onClick={() => onEstimate(withTurfCheck(current, o.key))}>{es ? o.es : o.en}</button>)}</div></fieldset>}</>
        : state === "missed"
          ? <p className="founding-address-note" role="status">{es ? "No encontramos esa dirección en los registros del condado. Elige tus tamaños abajo." : "We couldn't find that address in county records. Pick your sizes below."}</p>
          : null}
    </div>
  );
}
