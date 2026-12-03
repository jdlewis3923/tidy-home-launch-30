/**
 * SuccessCheck — animated checkmark draw + caption.
 * Drops in after a save/reschedule/etc completes. Auto-fades after ~800ms.
 */
import { m as motion, AnimatePresence } from "framer-motion";
import withMotion from "@/components/motion/withMotion";
import { MOTION, useReducedMotion } from '@/lib/motion';

interface Props {
  show: boolean;
  label?: string;
}

function SuccessCheck({ show, label = "you're all set." }: Props) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION.ui / 1000, ease: MOTION.state }}
          className="flex flex-col items-center gap-2 py-4"
          aria-live="polite"
        >
          <span className="grid h-12 w-12 place-items-center rounded-full bg-success/10 text-success">
            <svg
              className="draw-check h-6 w-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12.5l5 5 11-11" />
            </svg>
          </span>
          <p className="text-sm font-semibold text-ink lowercase">{label}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default withMotion(SuccessCheck);
