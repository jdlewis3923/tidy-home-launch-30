import { ConfigState, calculatePricing } from '@/lib/dashboard-pricing';
import { AnimatePresence, motion } from 'framer-motion';
import AnimatedNumber from '@/components/motion/AnimatedNumber';
import { ReactNode } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

interface Props {
  state: ConfigState;
  currentStep: number;
  action?: ReactNode;
}

/**
 * Calm sticky footer summary. Cream/ink, hairline divider, no shouty
 * accents — matches the Apple-calm checkout shell.
 *
 * Slides up on first reveal; total ticks up via AnimatedNumber whenever
 * pricing recalculates so the user feels the math respond.
 */
export default function StickyPriceBar({ state, currentStep, action }: Props) {
  const { language } = useLanguage();
  const es = language === 'es';
  const visible = currentStep >= 1 && state.services.length > 0;
  const pricing = calculatePricing(state);
  const hasFullPricing = pricing.subtotal > 0;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 60, opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.4, 0, 0.2, 1] }}
          className="checkout-bottom-bar fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur-xl"
        >
          <div className="checkout-bottom-inner">
            <div className="checkout-bottom-summary"><span>{es ? 'Total mensual' : 'Monthly total'}</span><strong>{hasFullPricing ? <>$<AnimatedNumber value={pricing.ongoing} format={n => n.toFixed(2)} /><small>/{es ? 'mes' : 'mo'}</small></> : `${state.services.length} ${es ? 'servicios' : 'services'}`}</strong></div>
            {action}
            <p className="checkout-bottom-cancel">{es ? 'Cancela cuando quieras.' : 'Cancel anytime.'}</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
