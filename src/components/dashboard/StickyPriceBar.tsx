import "@/styles/route-surfaces.css";
import { ConfigState, calculatePricing } from '@/lib/dashboard-pricing';
import { AnimatePresence, m as motion } from 'framer-motion';
import withMotion from "@/components/motion/withMotion";
import { cleaningAnnualCents, type CleaningSize } from '@/lib/pricing-canon';
import { sizeFor } from '@/lib/dashboard-pricing';
import AnimatedNumber from '@/components/motion/AnimatedNumber';
import { ReactNode } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { MOTION, useReducedMotion } from '@/lib/motion';

interface Props {
  state: ConfigState;
  currentStep: number;
  action?: ReactNode;
  reservationOnly?: boolean;
}

/**
 * Calm sticky footer summary. Cream/ink, hairline divider, no shouty
 * accents — matches the Apple-calm checkout shell.
 *
 * Slides up on first reveal; total ticks up via AnimatedNumber whenever
 * pricing recalculates so the user feels the math respond.
 */
function StickyPriceBar({ state, currentStep, action, reservationOnly }: Props) {
  const { language } = useLanguage();
  const reduced = useReducedMotion();
  const es = language === 'es';
  const visible = currentStep >= 1 && state.services.length > 0;
  const pricing = calculatePricing(state);
  const hasFullPricing = pricing.subtotal > 0;
  const yearly = state.billingPeriod === 'yearly' && state.services.length === 1 && state.services[0] === 'cleaning';
  const cleaningSize = sizeFor(state, 'cleaning');
  const today = yearly && typeof cleaningSize === 'number' ? cleaningAnnualCents(cleaningSize as CleaningSize,state.frequencies.cleaning??'monthly')/100 + pricing.addOnsSubtotal : pricing.firstMonth;
  const planStep = currentStep === 1;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={reduced ? { opacity: 0 } : { y: 24, opacity: 0 }}
          animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { y: 24, opacity: 0 }}
          transition={{ duration: MOTION.ui / 1000, ease: MOTION.state }}
          className="checkout-bottom-bar fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur-xl"
        >
          <div className="checkout-bottom-inner">
            <div className="checkout-bottom-summary"><span>{planStep ? (reservationOnly ? (es?'Al confirmar el pago':'At payment confirmation') : (es?'Hoy':'Today')) : (es ? 'Total mensual' : 'Monthly total')}</span><strong>{hasFullPricing ? <>$<AnimatedNumber value={planStep ? today : pricing.ongoing} format={n => n.toFixed(2)} />{!planStep && <small>/{es ? 'mes' : 'mo'}</small>}</> : `${state.services.length} ${es ? 'servicios' : 'services'}`}</strong></div>
            {action}
            <p className="checkout-bottom-cancel">{es ? 'Cancela cuando quieras.' : 'Cancel anytime.'}</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default withMotion(StickyPriceBar);
