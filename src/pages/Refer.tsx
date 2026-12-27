import { REFERRAL_CODE_PATTERN, referralUrl, shareMessage, smsShareHref, whatsappShareHref, nextdoorShareHref } from "@/lib/referralShare";
import { REFERRAL_COPY, headlineParts } from "@/lib/referralRewards";
import "@/styles/brand-system.css";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Copy, Check, Gift, UserPlus, Sparkles, ShieldCheck, LockKeyhole, ArrowRight, House, Users } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SeoHead from "@/components/landing/SeoHead";
import Reveal from "@/components/landing/Reveal";
import SectionDecor from "@/components/landing/SectionDecor";
import LpFinalCta from "@/components/landing/LpFinalCta";
import { SERVICE_AREA_TRUST } from "@/lib/landing";
import { CUSTOMER_DASHBOARD_ENABLED } from "@/lib/dashboard-config";
import { pushEvent } from "@/lib/tracking";
import { PrimaryCtaProvider, usePrimaryCta } from "@/hooks/usePrimaryCta";
import { useLanguage } from "@/contexts/LanguageContext";
import referDesktop from "@/assets/brand/refer-homes-desktop.webp.asset.json";
import referMobile from "@/assets/brand/refer-homes-mobile.webp.asset.json";
import { Button } from "@/components/ui/button";
import { isInternalDevice } from "@/lib/internalDevice";
import { useGoogleListing, formatRating } from "@/lib/googleReviews";
import { Stars, GoogleMark } from "@/components/reviews/ReviewBits";

const ReferralStatus = lazy(() => import("@/components/referral/ReferralStatus"));

/**
 * /refer — public marketing surface for the existing
 * REFERRAL_50_OFF_FIRST_MONTH coupon flow. No new backend; if a user is
 * signed in we surface their referral code, otherwise we show a sign-in nudge.
 */
const Refer = () => (
  <PrimaryCtaProvider>
    <ReferInner />
  </PrimaryCtaProvider>
);

const ReferInner = () => {
  const { code: personalCode } = useParams<{code:string}>();
  const [code, setCode] = useState<string | null>(null);
  const [creditCents, setCreditCents] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [codeError, setCodeError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const { getCtaProps, openPopup, popupMode } = usePrimaryCta();
  const { t, language } = useLanguage();
  const rl = language === "es" ? "es" : "en";
  const listing = useGoogleListing();
  // A neighbor's ?ref= link: keep the code for this visit so the reservation records who referred them.
  const [inviteRef] = useState(() => {
    const ref = (personalCode ?? new URLSearchParams(window.location.search).get("ref") ?? "").trim().toUpperCase();
    if (!REFERRAL_CODE_PATTERN.test(ref)) return "";
    try { sessionStorage.setItem("tidy.ref", ref); } catch { /* ok */ }
    return ref;
  });

  // Links such as the /founding price step land on "How it works".
  useEffect(() => {
    if (window.location.hash !== "#how-it-works") return;
    const id = window.requestAnimationFrame(() => document.getElementById("how-it-works")?.scrollIntoView({ block: "start" }));
    return () => window.cancelAnimationFrame(id);
  }, []);

  // Lazy-load Supabase only if dashboard auth is on, to avoid touching
  // the bundle when this page is browsed pre-launch.
  // Scan tracking: one page_view per visit, src from the printed QR (e.g. hanger-ref).
  useEffect(() => {
    if (isInternalDevice()) return; // owner devices are not scans
    const src = new URLSearchParams(window.location.search).get("src")?.slice(0, 60) || null;
    let sid = "";
    try { sid = sessionStorage.getItem("tidy.founding.sid") || crypto.randomUUID(); sessionStorage.setItem("tidy.founding.sid", sid); } catch { sid = "nostorage-" + Math.random().toString(36).slice(2, 12); }
    import("@/integrations/supabase/client").then(({ supabase }) =>
      supabase.from("founding_events" as never).insert({ session_id: sid, event: "page_view", step: "refer", src, lang: language === "es" ? "es" : "en" } as never),
    ).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    if (!CUSTOMER_DASHBOARD_ENABLED) {
      setAuthLoaded(true);
      return;
    }
    (async () => {
      try {
        const { supabase } = await import("@/integrations/supabase/client");
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        const user = data.session?.user;
        if (!user) return;

        // ensure_referral_code() is a SECURITY DEFINER RPC: it returns this
        // caller's code and CREATES one when the profile predates the trigger.
        const { data: rpcCode, error: rpcError } = await supabase.rpc("ensure_referral_code");
        if (!active) return;
        if (rpcError || !rpcCode) {
          console.error("[refer] ensure_referral_code failed", rpcError?.message ?? "empty code");
          setCodeError(true);
        } else {
          setCodeError(false);
          setCode(rpcCode as string);
        }

        // Sum unspent credits (status converted, not yet credited out).
        const { data: refRows } = await supabase
          .from("referrals")
          .select("credit_cents,status")
          .eq("referrer_user_id", user.id);
        if (active && refRows) {
          const sum = refRows
            .filter((r) => r.status === "converted" || r.status === "credited")
            .reduce((acc, r) => acc + (r.credit_cents ?? 0), 0);
          setCreditCents(sum);
        }
      } catch (err) {
        console.error("[refer] referral code load failed", err);
        if (active) setCodeError(true);
      } finally {
        if (active) setAuthLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [retryTick]);

  const handleCopy = async () => {
    if (!code && !inviteRef) return;
    try {
      await navigator.clipboard.writeText(referralUrl(inviteRef || code || ""));
      setCopied(true);
      pushEvent("cta_click", { cta_id: "refer_copy", cta_text: "Copy referral link" });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  const navCta = getCtaProps({ trackingId: "refer_nav", ctaText: "Book in about 2 minutes" });
  const becomeCustomerCta = getCtaProps({ trackingId: "refer_signup", ctaText: "Become a customer" });

  const handleNavCta = () => {
    if (popupMode) openPopup();
    else window.location.href = navCta.to;
  };

  return (
    <div className="offer-page brand min-h-screen bg-background flex flex-col">
      <SeoHead
        title={t("Refer a Neighbor — Give $50. Get $50, plus $10 every month they stay. | Tidy Home Concierge")}
        description={t(
          "Refer a neighbor in Pinecrest or Kendall (33156 · 33183 · 33186). They get $50 off their first month. You get a $50 credit, plus a $10 credit each month they stay, up to 12 months.",
        )}
        canonical="https://jointidy.co/refer"
        priceRange="$45–$916"
      />
      <Navbar onOpenPopup={handleNavCta} />

      {/* HERO */}
      <section className="editorial-offer-hero offer-refer relative min-h-svh overflow-hidden">
        <picture className="absolute inset-0">
          <source media="(max-width: 767px)" srcSet={referMobile.url} />
          <img data-brand-edit="true" src={referDesktop.url} alt="Palm-lined neighborhood with two homes" width={1250} height={832} className="h-full w-full object-cover object-center" loading="eager" fetchPriority="high" decoding="async" />
        </picture>
        <div className="absolute inset-0 refer-editorial-scrim" />
        <div className="offer-refer-content relative z-10 mx-auto flex w-full max-w-5xl flex-col items-center px-4 text-center text-navy">
          <div className="offer-refer-heading">
            <span className="offer-eyebrow">{t("Refer & Earn")}</span>
            <h1 className="offer-refer-title" data-testid="refer-headline">{headlineParts(rl)[0]}<br /><span className="offer-title-dash offer-title-long">{headlineParts(rl)[1]}</span></h1>
            <p className="offer-refer-intro">{t("Refer a neighbor in Pinecrest or Kendall.")}<br />{t("They get $50 off their first month.")}<br /><span data-testid="refer-support">{REFERRAL_COPY.support[rl]}</span></p>
          </div>
          <div className="offer-reward-pair" aria-label={REFERRAL_COPY.headline[rl]}>
            <div className="offer-reward-card offer-reward-neighbor">
              <span className="offer-card-icon offer-card-icon-blue"><House aria-hidden="true" /></span>
              <span>{t("Your neighbor")}</span><strong>$50</strong><i className="offer-small-dash" aria-hidden="true" /><small>{t("off their first month")}</small>
            </div>
            <ArrowRight className="offer-reward-arrow" aria-hidden="true" />
            <div className="offer-reward-card offer-reward-you">
              <span className="offer-card-icon offer-card-icon-gold"><Gift aria-hidden="true" /></span>
              <span>{rl === "es" ? "Tú" : "You"}</span><strong>$50</strong><i className="offer-small-dash" aria-hidden="true" /><small>{t("credit, plus $10 every month they stay")}</small>
            </div>
          </div>
          <div className="offer-refer-action">
            {inviteRef
              ? <Button asChild className="offer-refer-button cta-arrow cta-press"><a href={`/founding?src=refer&ref=${inviteRef}${language === "es" ? "&lang=es" : ""}`}>{language === "es" ? "Ver mi precio fundador" : "See my founding price"} <span className="arrow">→</span></a></Button>
              : <Button asChild className="offer-refer-button cta-arrow cta-press"><a href="#referral-link">{t("Get your referral link")} <span className="arrow">→</span></a></Button>}
            <p data-testid="refer-fine">{REFERRAL_COPY.fine[rl]}</p>
          </div>
        </div>
        <div className="offer-refer-footer relative z-10">
          <div className="offer-refer-trust">
            <div><Users aria-hidden="true" /><span>{t("Works in Pinecrest, Kendall & Kendall West")}</span></div>
            <div><ShieldCheck aria-hidden="true" /><span>{t("A regular Tidy Pro for each service, visit after visit")}</span></div>
            <div><LockKeyhole aria-hidden="true" /><span>{t("Cancel anytime")}</span></div>
          </div>
          {listing && <a className="offer-refer-review" href={listing.maps_uri} target="_blank" rel="noopener noreferrer">
            <span className="offer-review-avatars" aria-hidden="true">{listing.reviews.slice(0, 3).map((r, i) => <span key={r.id ?? i}>{r.author?.charAt(0) || "?"}</span>)}</span>
            <span className="offer-review-copy"><strong>{t("Neighbors love it.")}</strong><span><Stars value={listing.rating} size={13} /> {formatRating(listing.rating)} · {listing.total_count} {t("reviews on Google")} <GoogleMark size={13} /></span></span>
          </a>}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="relative bg-background py-16 px-4 overflow-hidden scroll-mt-24">
        <SectionDecor tone="primary" />
        <div className="relative max-w-5xl mx-auto">
          <Reveal className="text-center mb-10">
            <span className="text-xs uppercase tracking-widest text-primary font-semibold">{t("How it works")}</span>
            <h2 className="text-2xl md:text-3xl font-bold text-foreground mt-3">{t("Three steps. Two rewards.")}</h2>
          </Reveal>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                Icon: Copy,
                title: "Share your link",
                body: "Copy your unique referral link and send it to a neighbor in 33156, 33183, or 33186.",
              },
              {
                Icon: UserPlus,
                title: "They sign up",
                body: "Your neighbor checks out with your link. $50 is automatically applied to their first month.",
              },
              {
                Icon: Gift,
                title: "You both save",
                body: "After their first paid month you get a $50 credit, plus a $10 credit each month they stay, up to 12 months. No cap on neighbors.",
              },
            ].map(({ Icon, title, body }, i) => (
              <Reveal key={title} delay={i * 80}>
                <div className="bg-card border rounded-xl p-6 h-full hover-lift">
                  <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground inline-flex items-center justify-center font-bold text-sm mb-4">
                    {i + 1}
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className="w-4 h-4 text-primary" aria-hidden="true" />
                    <h3 className="text-base font-bold text-foreground">{t(title)}</h3>
                  </div>
                  <p className="text-sm text-text-mid leading-relaxed">{t(body)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {inviteRef && new URLSearchParams(window.location.search).get("share") === "1" && <section className="mx-auto my-8 max-w-2xl rounded-2xl bg-navy px-5 py-8 text-center text-white" data-testid="founding-referral-share"><h2 className="text-2xl font-bold">{rl==="es" ? "Regala $50. Recibe $50, más $10 cada mes que se queden (hasta 12 meses)." : "Give $50. Get $50, plus $10 every month they stay (up to 12 months)."}</h2><p className="my-4 text-sm">{REFERRAL_COPY.fine[rl]}</p><div className="flex flex-wrap justify-center gap-3"><a className="rounded bg-gold px-4 py-3 font-semibold text-navy" data-testid="referral-share-text" href={smsShareHref(shareMessage(rl,referralUrl(inviteRef)))}>{rl==="es" ? "Mensaje" : "Text"}</a><a className="rounded bg-gold px-4 py-3 font-semibold text-navy" data-testid="referral-share-whatsapp" href={whatsappShareHref(shareMessage(rl,referralUrl(inviteRef)))} target="_blank" rel="noopener noreferrer">WhatsApp</a><a className="rounded bg-gold px-4 py-3 font-semibold text-navy" href={nextdoorShareHref(shareMessage(rl,referralUrl(inviteRef)))} target="_blank" rel="noopener noreferrer">Nextdoor</a><button className="rounded bg-gold px-4 py-3 font-semibold text-navy" onClick={handleCopy}>{copied ? rl==="es" ? "Copiado" : "Copied" : rl==="es" ? "Copiar enlace" : "Copy link"}</button></div><p className="mt-5 break-all text-sm">{referralUrl(inviteRef)}</p></section>}
      {/* REFERRAL CODE BLOCK */}
      <section id="referral-link" className="relative bg-section-alt py-16 px-4 overflow-hidden scroll-mt-24">
        <SectionDecor tone="gold" />
        <div className="relative max-w-2xl mx-auto">
          <Reveal>
            <div className="bg-card border rounded-2xl p-6 md:p-8 text-center shadow-sm">
              <Sparkles className="w-6 h-6 text-gold mx-auto mb-3" aria-hidden="true" />
              <h2 className="text-xl md:text-2xl font-bold text-foreground">
                {code
                  ? t("Your referral link")
                  : codeError
                    ? t("We couldn't load your referral link")
                    : t("Sign in to get your link")}
              </h2>

              {!authLoaded && <p className="text-sm text-text-mid mt-3">{t("Loading…")}</p>}

              {authLoaded && code && (
                <>
                  <p className="text-sm text-text-mid mt-2">
                    {t("Share this link with a neighbor. They get $50 off. You get $50, plus $10 every month they stay.")}
                  </p>
                  <div className="mt-5 flex items-center gap-2 bg-muted rounded-lg p-2">
                    <code className="flex-1 text-left text-sm font-mono text-foreground truncate px-2">
                      jointidy.co/r/{code}
                    </code>
                    <button
                      onClick={handleCopy}
                      className="cta-press inline-flex items-center gap-1.5 bg-primary hover:bg-primary-deep text-primary-foreground font-semibold px-4 py-2 rounded-md text-sm transition-colors"
                      aria-label="Copy referral link"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied ? t("Copied") : t("Copy")}
                    </button>
                  </div>
                  <Suspense fallback={null}><ReferralStatus lang={rl} /></Suspense>
                </>
              )}

              {authLoaded && !code && codeError && (
                <>
                  <p className="text-sm text-text-mid mt-3">
                    {t(
                      "Something went wrong on our side — your link was not created. Try again, or call us at (786) 829-1141.",
                    )}
                  </p>
                  <button
                    onClick={() => {
                      setCodeError(false);
                      setAuthLoaded(false);
                      setRetryTick((n) => n + 1);
                    }}
                    className="cta-press mt-5 bg-primary hover:bg-primary-deep text-primary-foreground font-semibold px-5 py-3 rounded-lg text-sm transition-colors"
                  >
                    {t("Try again")}
                  </button>
                </>
              )}

              {authLoaded && !code && !codeError && (
                <>
                  <p className="text-sm text-text-mid mt-3">
                    {t(
                      "Active customers get a unique referral link in their dashboard. Log in to grab yours and start earning.",
                    )}
                  </p>
                  <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                    <Link
                      to="/login"
                      onClick={() =>
                        pushEvent("cta_click", { cta_id: "refer_login", cta_text: "Log in to get your code" })
                      }
                      className="cta-arrow cta-press bg-primary hover:bg-primary-deep text-primary-foreground font-semibold px-5 py-3 rounded-lg text-sm transition-colors"
                    >
                      {t("Log in to get your code")} <span className="arrow">→</span>
                    </Link>
                    <Link
                      to={`/founding${location.search || "?src=refer"}`}
                      onClick={() => pushEvent("cta_click", { cta_id: "refer_claim_reservation", cta_text: "Claim my $50" })}
                      className="cta-arrow cta-press bg-card border hover:bg-muted text-foreground font-semibold px-5 py-3 rounded-lg text-sm transition-colors"
                    >
                      {t("Claim my $50 — book, no card")} <span className="arrow">→</span>
                    </Link>
                  </div>
                </>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {/* FINAL CTA — rich navy with bouncing logo + sparkles */}
      <LpFinalCta
        headline={t("Not a member yet? Start with a plan.")}
        subhead={t("Lock in your monthly price, then send your link to a neighbor.")}
        ctaLabel={t("Book in about 2 minutes")}
        trackingId="refer_final"
      />

      <Footer />
    </div>
  );
};

export default Refer;
