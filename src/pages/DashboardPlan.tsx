import "@/styles/member-utilities.css";
import "@/styles/route-surfaces.css";
import { useState, useCallback, useEffect, lazy, Suspense, type ReactNode } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isServiceAvailable } from '@/lib/service-availability';
import { ConfigState, ServiceType, Frequency, loadState, saveState, clearState, hasCustomQuote, sizeFor, VALID_ZIPS, calculatePricing } from '@/lib/dashboard-pricing';
import { supabase } from '@/integrations/supabase/client';
import { trackBeginCheckout, trackCheckoutStep } from '@/lib/tracking';
import { metaFunnelStep } from '@/lib/metaPixel';
import { useLanguage } from '@/contexts/LanguageContext';
import { sameCheckoutEmail } from '@/lib/checkout-identity';

import CalmShell from '@/components/dashboard/CalmShell';
import StickyPriceBar from '@/components/dashboard/StickyPriceBar';
import StepZipGate from '@/components/dashboard/StepZipGate';
import StepServices from '@/components/dashboard/steps/StepServices';
import StepFrequency from '@/components/dashboard/steps/StepFrequency';
import StepProperty from '@/components/dashboard/steps/StepProperty';
const StepDetails = lazy(() => import('@/components/dashboard/steps/StepDetails'));
const StepAddOns = lazy(() => import('@/components/dashboard/steps/StepAddOns'));
import CheckoutShell from '@/components/dashboard/CheckoutShell';
import CheckoutPlanOverview from '@/components/dashboard/CheckoutPlanOverview';
import '@/styles/member-mockups.css';
import { checkoutPlanComplete, purchaseNext, purchaseBack, purchaseStage } from '@/lib/checkout-stages';
const StepPayment = lazy(() => import('@/components/dashboard/steps/StepPayment'));
const StepReview = lazy(() => import('@/components/dashboard/steps/StepReview'));

import TrustStrip from '@/components/dashboard/TrustStrip';
import BundleNudge from '@/components/dashboard/BundleNudge';
import CustomQuoteModal from '@/components/dashboard/CustomQuoteModal';
import ExistingAccountInline from '@/components/dashboard/ExistingAccountInline';
const StepReserve = lazy(() => import('@/components/dashboard/steps/StepReserve'));
import { RESERVATIONS_MODE, FOUNDING_CAP } from '@/lib/launch';

/** Set by /reserve/confirm/:token — the personal Convert link. */
export const CLAIM_KEY = 'tidy_reservation_claim';
function readClaim(): { token: string; state: Partial<ConfigState> } | null {
  try { const raw = sessionStorage.getItem(CLAIM_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

// Quiet, lowercase Apple-tone microcopy. Step 0 is the new ZIP gate.
const STEPS = [
  { heading: 'first — where do you live?',      sub: "we'll confirm we're in your area before anything else.", cta: '',             micro: 'set it once.' },
  { heading: 'Book a Service',                  sub: 'Select one or more services. You can customize everything next.',          cta: 'continue',     micro: 'set it once.' },
  { heading: 'how often?',                      sub: 'change anytime. no lock-in.',                      cta: 'continue',     micro: 'set it once.' },
  { heading: 'tell us about your home',         sub: 'so we match the right pro and the right price.',  cta: 'continue',     micro: 'set it once.' },
  { heading: "we'll take it from here",         sub: 'name, address, how to get in.',                    cta: 'continue',     micro: 'set it once.' },
  { heading: 'anything extra this first visit?', sub: 'one-time. add only what you want.',                cta: 'review',       micro: 'set it once.', skip: 'no thanks — review →' },
  { heading: 'your home, handled.',             sub: 'review your plan before we begin.',                cta: 'looks right',  micro: 'almost done.' },
  { heading: "you're all set.",                 sub: 'secure checkout · cancel anytime.',                cta: 'confirm subscription', micro: 'final step.' },
  { heading: `Reserve one of ${FOUNDING_CAP} founding spots.`, sub: '', cta: '', micro: 'one screen.' },
];

// Analytics-only step names — kept separate from the display copy so a wording
// tweak never breaks the funnel report.
const STEP_NAMES = [
  'zip_gate', 'services', 'frequency', 'property', 'details', 'add_ons', 'review', 'payment', 'reserve',
];
const STEP_LABELS = ['Your ZIP', 'Services', 'Frequency', 'Your home', 'Your details', 'Add-ons', 'Review', 'Payment', 'Booking'];
const STEP_LABELS_ES = ['Tu código postal', 'Servicios', 'Frecuencia', 'Tu hogar', 'Tus datos', 'Adicionales', 'Revisión', 'Pago', 'Reserva'];
const STEP_COPY_ES = [
  ['Primero, ¿dónde vives?', 'Confirmamos que estamos en tu zona.'],
  ['Elige tus servicios', 'Selecciona uno o más servicios. Puedes personalizarlos después.'],
  ['¿Con qué frecuencia?', 'Cambia cuando quieras. Sin permanencia.'],
  ['Cuéntanos sobre tu hogar', 'Para asignar el Pro y el precio correctos.'],
  ['Nos encargamos del resto', 'Nombre, dirección y acceso.'],
  ['¿Algo extra en tu primera visita?', 'Una sola vez. Agrega solo lo que quieras.'],
  ['Tu hogar, atendido.', 'Revisa tu plan antes de empezar.'],
  ['Todo listo.', 'Pago seguro. Cancela cuando quieras.'],
  [`Reserva uno de los ${FOUNDING_CAP} lugares fundadores.`, ''],
];



const SERVICE_PARAM_MAP: Record<string, ServiceType> = {
  cleaning: 'cleaning', lawn: 'lawn', detailing: 'detailing',
};

/** Drop any service that is not open for signup yet (see service-availability). */
function onlyAvailable(next: ConfigState): ConfigState {
  // Reservations: every service is reservable from day one.
  if (RESERVATIONS_MODE && !readClaim()) return next;
  const services = next.services.filter(isServiceAvailable);
  const frequencies = { ...next.frequencies };
  for (const key of Object.keys(frequencies) as ServiceType[]) {
    if (!isServiceAvailable(key)) delete frequencies[key];
  }
  return { ...next, services, frequencies };
}
const PLAN_PARAM_MAP: Record<string, Frequency> = {
  monthly: 'monthly', biweekly: 'biweekly', weekly: 'weekly', full: 'biweekly',
};

export default function DashboardPlan() {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(0);
  const [paymentReady, setPaymentReady] = useState(false);
  const [claim] = useState(readClaim);
  const reserving = RESERVATIONS_MODE && !claim;
  const [state, setState] = useState<ConfigState>(() => {
    const c = readClaim();
    return c ? { ...loadState(), ...c.state, password: '' } as ConfigState : onlyAvailable(loadState());
  });
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [hasExistingSub, setHasExistingSub] = useState(false);
  const [checkingSub, setCheckingSub] = useState(true);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const accountReady = sameCheckoutEmail(signedInEmail, state.email);
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language } = useLanguage();
  const customQuote = hasCustomQuote(state);

  // Guard: existing subscribers shouldn't run the acquisition wizard again.
  useEffect(() => {
    let mounted = true;
    const checkExisting = async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (mounted) setSignedInEmail(sessionData.session?.user.email ?? null);
        const uid = sessionData.session?.user?.id;
        if (!uid) {
          if (mounted) setCheckingSub(false);
          return;
        }
        const { data: profile } = await supabase.from('profiles').select('*').eq('user_id', uid).maybeSingle();
        await supabase.rpc('claim_member_reservations', {});
        if (mounted && profile && !claim) setState(prev => ({
          ...prev, email: sessionData.session?.user.email ?? '',
          firstName: profile.first_name ?? '', lastName: profile.last_name ?? '', phone: profile.phone ?? '',
          address: profile.address_line1 ?? '', city: profile.city ?? '', zip: profile.zip ?? '',
          accessNotes: profile.special_instructions ?? '', preferredDay: profile.preferred_day ?? '', preferredTime: profile.preferred_time ?? '',
          smsConsent: profile.sms_opt_in === true,
        }));
        const { data: row } = await supabase
          .from("subscriptions")
          .select("status, stripe_subscription_id")
          .eq("user_id", uid)
          .in("status", ["active", "paused"])
          .not("stripe_subscription_id", "is", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (mounted) {
          // Only a real Stripe-backed plan may block the builder. A stale local
          // row with no Stripe subscription must never stop someone buying.
          setHasExistingSub(!!row?.stripe_subscription_id);
          setCheckingSub(false);
        }
      } catch {
        if (mounted) setCheckingSub(false);
      }
    };
    checkExisting();
    return () => { mounted = false; };
  }, []);

  // Preselect from incoming ad URL params, once. If a valid ZIP is in
  // localStorage already, skip the ZIP gate.
  useEffect(() => {
    if (hasExistingSub || checkingSub) return;
    const params = new URLSearchParams(location.search);
    const serviceParam = params.get('service');
    const planParam = params.get('plan');
    const servicesParam = params.get('services');
    const bundleParam = params.get('bundle');

    // Skip ZIP gate if user already has a valid in-area zip stored.
    if (claim) { setStep(1); return; }
    if (state.zip && VALID_ZIPS.includes(state.zip)) {
      setStep(1);
    }

    if (!serviceParam && !bundleParam && !servicesParam) return;

    setState((prev) => {
      const next: ConfigState = { ...prev, frequencies: { ...prev.frequencies } };
      if (servicesParam) {
        const slugs = servicesParam.split(',').map(s => s.trim().toLowerCase())
          .filter((s): s is keyof typeof SERVICE_PARAM_MAP => s in SERVICE_PARAM_MAP)
          .map((s) => SERVICE_PARAM_MAP[s]);
        if (slugs.length) {
          next.services = Array.from(new Set([...prev.services, ...slugs]));
          for (const svc of slugs) {
            if (!next.frequencies[svc]) next.frequencies[svc] = svc === 'lawn' ? 'monthly' : 'biweekly';
          }
        }
      }
      if (serviceParam && SERVICE_PARAM_MAP[serviceParam]) {
        const svc = SERVICE_PARAM_MAP[serviceParam];
        if (!next.services.includes(svc)) next.services = [...next.services, svc];
        const planFreq = planParam && PLAN_PARAM_MAP[planParam];
        if (planFreq) {
          next.frequencies[svc] = planFreq;
        } else if (!next.frequencies[svc]) {
          next.frequencies[svc] = svc === 'lawn' ? 'monthly' : 'biweekly';
        }
      }
      const gated = onlyAvailable(next);
      saveState(gated);
      return gated;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasExistingSub, checkingSub]);

  const updateState = useCallback((next: ConfigState) => {
    setState(next);
    saveState(next);
  }, []);

  // Funnel instrumentation. checkout_step on every step, begin_checkout once
  // the payment step is reached. No name, email, phone or address is ever
  // pushed — only service/cadence/size/price.
  useEffect(() => {
    trackCheckoutStep(step, STEP_NAMES[step] ?? String(step));
    if (step > 0) metaFunnelStep(STEP_NAMES[step] ?? String(step), step + 1, { services: state.services, lang: language });
    if (step !== 7 && !paymentReady) return;
    const pricing = calculatePricing(state);
    state.services.forEach((svc) => {
      const size = sizeFor(state, svc);
      trackBeginCheckout({
        service: svc,
        cadence: state.frequencies[svc] ?? undefined,
        size: size === 'quote' || size === null ? 'quote' : size,
        price: pricing.ongoing,
      });
    });
    // Stashed so /checkout/success can report a purchase value without ever
    // trusting a URL parameter.
    try {
      sessionStorage.setItem('tidy_checkout_value', String(pricing.ongoing));
    } catch {
      /* private mode — purchase still fires, just without a value */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, paymentReady]);


  const canAdvance = () => {
    if (step === 0) return false; // gate has its own submit
    if (!reserving && step === 1) return checkoutPlanComplete(state);
    if (step === 1) return state.services.length > 0;
    if (step === 2) return state.services.every(s => !!state.frequencies[s]);
    if (step === 3) {
      // Square footage is required for cleaning and lawn: it is what triggers
      // the surcharge, and the server now rejects a line without it.
      if (state.services.includes('cleaning') && !(state.homeSqFt && state.homeSqFt > 0)) return false;
      return state.services.every(svc => !!sizeFor(state, svc));
    }

    if (step === 4) return !!(state.firstName && state.lastName && state.email && (accountReady || (state.password && state.password.length >= 8)) && state.phone && state.address && state.city && state.zip);
    return true;
  };

  const next = () => {
    if (!reserving && step < 6) { setDirection(1); setStep(purchaseNext(step)); window.scrollTo({ top: 0, behavior: 'instant' }); return; }
    if (step === 6 && customQuote) { setQuoteOpen(true); return; }
    if (reserving && step === 3) { setDirection(1); setStep(6); return; }
    if (reserving && step === 6) { setDirection(1); setStep(8); return; }
    if (step < STEPS.length - 1) {
      setDirection(1);
      setStep(step + 1);
    }
    else { clearState(); navigate('/dashboard/confirmation'); }
  };

  const back = () => {
    if (!reserving) { setPaymentReady(false); setDirection(-1); setStep(purchaseBack(step)); window.scrollTo({ top: 0, behavior: 'instant' }); return; }
    if (reserving && step === 6) { setDirection(-1); setStep(3); return; }
    if (reserving && step === 8) { setDirection(-1); setStep(6); return; }
    if (step > 0) {
      setDirection(-1);
      setStep(step - 1);
    }
  };

  const stepInfo = STEPS[step];
  // Reservations visit zip → services → cadence → home → price → reserve.
  const RES_ORDER = [0, 1, 2, 3, 6, 8];
  const shownStep = reserving ? Math.max(0, RES_ORDER.indexOf(step)) : step;
  const shownTotal = reserving ? RES_ORDER.length : STEPS.length - 1;

  if (hasExistingSub) {
    return (
      <CalmShell step={0} totalSteps={0} microcopy="">
        <div className="rounded-3xl border border-[hsl(var(--hairline))] bg-white p-12 text-center shadow-[0_4px_20px_rgba(15,23,42,0.04)]">
          <h1 className="text-2xl font-bold text-ink lowercase">{t("You already have a Tidy plan.")}</h1>
          <Link
            to="/billing"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-ink px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_32px_-10px_hsl(var(--ink)/0.55)] transition hover:bg-ink-soft"
          >
            {t("Go to Billing")} <ArrowRight className="h-4 w-4" />
          </Link>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setHasExistingSub(false)}
              className="text-xs font-medium text-ink-faint underline underline-offset-4 hover:text-ink"
            >
              {t("Build a new plan anyway")}
            </button>
          </div>
        </div>
      </CalmShell>
    );
  }

  const titles = language === 'es' ? ['Elige tu plan', 'Adicionales', 'Tus datos', 'Revisa y confirma', 'Pago seguro', 'Todo listo'] : ['Choose Your Plan', 'First-Visit Add-ons', 'Your Details', 'Review & Confirm', 'Secure Payment', "You're All Set"];
  const subtitles = language === 'es' ? ['Selecciona tus servicios, frecuencia y tamaño.', 'Agrega solo lo que quieras para tu primera visita.', 'Confirma tu dirección, acceso y horario preferido.', 'Revisa tu plan, tus datos y el total.', 'Tu información de pago está protegida.', 'Tu hogar, atendido.'] : ['Select your services, frequency, and size.', 'Add only what you want for your first visit.', 'Confirm your address, access, and preferred schedule.', 'Take a moment to review your plan, details, and total.', 'Your payment information is protected.', 'Your home, handled.'];
  const stage = purchaseStage(step, paymentReady);
  const resLabels = language === 'es' ? ['ZIP', 'Servicios', 'Frecuencia', 'Hogar', 'Precio', 'Reserva'] : ['ZIP', 'Services', 'Frequency', 'Home', 'Price', 'Book'];
  const resTitle = language === 'es' ? STEP_COPY_ES[step]?.[0] ?? '' : stepInfo.heading.charAt(0).toUpperCase() + stepInfo.heading.slice(1);
  const resSub = step === 6 ? (language === 'es' ? 'Tu precio. Resérvalo sin tarjeta hoy.' : 'Your price. Book it — no card today.') : language === 'es' ? STEP_COPY_ES[step]?.[1] ?? '' : stepInfo.sub ? stepInfo.sub.charAt(0).toUpperCase() + stepInfo.sub.slice(1) : '';
  void shownTotal;
  const frame = (children: ReactNode) => reserving ? <CheckoutShell current={step===1?0:shownStep} labels={step===1?undefined:resLabels} title={resTitle} subtitle={resSub} appearance={step===1?'plan':undefined}>{children}</CheckoutShell> : <CheckoutShell current={stage} title={titles[stage]} subtitle={subtitles[stage]} appearance={stage===0?'plan':undefined}>{children}</CheckoutShell>;
  return frame(<>
      <div className="space-y-7">

        {/* Above-the-fold trust strip — visible on every step. */}
        {reserving && step!==1 && <TrustStrip />}

        

        

        {step >= 1 && step <= 2 && <ExistingAccountInline />}

        {/* One step at a time. Plain keyed container — never an exit-animated
            wrapper, which could strand the previous step on screen and leave
            the visitor with no options and a disabled continue button. */}
        <div className="relative overflow-x-hidden">
          <div key={`step-${step}`} className="checkout-transition">
            <Suspense fallback={<div className="checkout-card min-h-48" role="status">{language === 'es' ? 'Cargando…' : 'Loading…'}</div>}>
            {step === 0 && (
              <StepZipGate
                state={state}
                onChange={updateState}
                onValid={() => { setDirection(1); setStep(1); }}
              />
            )}
            {step === 1 && <CheckoutPlanOverview state={state} onChange={updateState} allowAll={reserving} />}
            {step === 2 && <StepFrequency state={state} onChange={updateState} />}
            {step === 3 && <StepProperty  state={state} onChange={updateState} />}
            {step === 4 && <section className="checkout-card"><StepDetails state={state} onChange={updateState} accountReady={accountReady} /></section>}
            {step === 5 && <StepAddOns    state={state} onChange={updateState} />}
            {step === 6 && (reserving ? <StepReview state={state} onEdit={() => setStep(1)} /> : <StepPayment state={state} onChange={updateState} onPaymentReady={() => setPaymentReady(true)} onEditPlan={() => { setPaymentReady(false); setStep(1); }} onEditDetails={() => { setPaymentReady(false); setStep(4); }} />)}
            {step === 7 && <StepPayment   state={state} onChange={updateState} />}
            {step === 8 && <StepReserve   state={state} onChange={updateState} />}
            </Suspense>
          </div>
        </div>

        {/* Owner-approved price correction, carried on a Customer Care reservation's quote. first-charge-run enforces it. */}
        {(() => {
          const pc = state as unknown as { approvedFirstMonthCents?: number; approvedMonthlyCents?: number };
          if (!claim || (step !== 6 && step !== 7) || !pc.approvedFirstMonthCents || !pc.approvedMonthlyCents) return null;
          const first = `$${Math.round(pc.approvedFirstMonthCents / 100)}`; const monthly = `$${Math.round(pc.approvedMonthlyCents / 100)}`;
          return (
            <div className="rounded-xl border-2 border-[#1d4ed8] bg-white p-4 text-sm text-ink" data-testid="approved-price">
              <p className="font-semibold">{language === 'es' ? `Tu primer mes: ${first}` : `Your first month: ${first}`}</p>
              <p className="mt-1 text-ink-soft">{language === 'es' ? `Precio aprobado por Tidy Customer Care. A partir del segundo mes: ${monthly} al mes.` : `Approved by Tidy Customer Care. From month two: ${monthly}/month.`}</p>
            </div>
          );
        })()}

        {(step === 6 || step === 7) && customQuote && (
          <div className="rounded-xl border border-hairline bg-white/70 p-4 text-sm text-ink-soft animate-calm-in">
            <p className="font-semibold mb-1 text-ink">custom plan required</p>
            <p className="text-[11px] leading-relaxed text-ink-faint">
              we'll create a plan tailored to your home — no payment today. tap "get my plan" and we'll reach out shortly.
            </p>
          </div>
        )}

        {/* Navigation — calm, ink-on-cream. ZIP gate (step 0) handles its own submit. */}
        {step > 0 && step < 7 && !paymentReady && <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="ghost" onClick={back}>← {language === 'es' ? 'Atrás' : 'Back'}</Button>
          {step === 5 && <Button type="button" variant="ghost" onClick={next}>{language === 'es' ? 'Sin extras' : 'No extras'}</Button>}
        </div>}

        {/* Back button on payment step (no advance — payment form handles it). */}
        {(step === 7 || step === 8) && (
          <div className="flex items-center pt-2">
            <button
              type="button"
              onClick={back}
              className="text-sm font-medium text-ink-faint hover:text-ink transition-colors"
              style={{ minHeight: 44 }}
            >
              ← back
            </button>
          </div>
        )}
      </div>

      <CustomQuoteModal
        open={quoteOpen}
        onOpenChange={setQuoteOpen}
        state={state}
        onSubmitted={() => {
          setQuoteOpen(false);
          clearState();
          navigate('/dashboard/confirmation');
        }}
      />

      {step !== 7 && (reserving || step < 6) && <StickyPriceBar state={state} currentStep={step} reservationOnly={reserving} action={step > 0 && step < 7 ? <Button type="button" onClick={next} disabled={!canAdvance()} className="checkout-primary">{customQuote && step === 6 ? language === 'es' ? 'Solicitar plan' : 'Get my plan' : reserving && step === 6 ? language === 'es' ? 'Contratar mi plan' : 'Book my Tidy' : language === 'es' ? step === 5 && reserving ? 'Revisar' : 'Continuar' : !reserving ? 'Continue' : stepInfo.cta.charAt(0).toUpperCase() + stepInfo.cta.slice(1)}<ArrowRight className="ml-2 h-4 w-4" /></Button> : undefined} />}
    </>);
}
