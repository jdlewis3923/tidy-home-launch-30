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
          <div className="mx-auto max-w-2xl flex items-center justify-between gap-4 px-5 py-3.5">
            <div>
              {hasFullPricing ? (
                <>
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-ink-faint">
                    {es ? 'Mensual' : 'Monthly total'}
                  </p>
                  <p className="text-lg font-bold text-ink tabular-nums">
                    $
                    <AnimatedNumber
                      value={pricing.ongoing}
                      format={(n) => n.toFixed(2)}
                    />
                    <span className="text-xs font-normal text-ink-faint">/{es ? 'mes' : 'mo'}</span>
                  </p>
                </>
              ) : (
                <p className="text-sm text-ink-soft">
                  {state.services.length} service{state.services.length > 1 ? 's' : ''} selected
                </p>
              )}
            </div>
            {action ?? <p className="max-w-40 text-right text-[11px] text-muted-foreground">
              {pricing.freeAddons > 0
                ? `you pick ${pricing.freeAddons} free premium add-on${pricing.freeAddons > 1 ? 's' : ''} a month`
                : state.services.length >= 2 && !hasFullPricing
                  ? 'your free monthly add-on will apply'
                  : es ? 'Cancela cuando quieras' : 'Cancel anytime'}
            </p>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
