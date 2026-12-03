import "@/styles/route-surfaces.css";
/**
 * Tidy — Quick action modal for dashboard tiles.
 *
 * Now uses framer-motion for a calm scale-in (0.96 → 1) + backdrop blur
 * fade. Reverses smoothly on close. Keeps the same API.
 */
import { X } from 'lucide-react';
import { ReactNode, useEffect } from 'react';
import { AnimatePresence, m as motion } from 'framer-motion';
import withMotion from "@/components/motion/withMotion";

function CalmModal({
  open,
  title,
  subtitle,
  onClose,
  children,
  primaryLabel,
  onPrimary,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children?: ReactNode;
  primaryLabel?: string;
  onPrimary?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <motion.div
            className="absolute inset-0 bg-ink/40 backdrop-blur-md"
            onClick={onClose}
            aria-hidden
            initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
            animate={{ opacity: 1, backdropFilter: 'blur(8px)' }}
            exit={{ opacity: 0, backdropFilter: 'blur(0px)' }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
          />
          <motion.div
            className="checkout-premium checkout-modal relative z-10 w-full max-w-md overflow-hidden bg-white p-6 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.35)]"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4 }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
          >
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="absolute right-4 top-4 z-10 grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="checkout-modal-band">
              <h3 className="pr-8 text-xl font-bold tracking-tight">{title}</h3>
              {subtitle && <p className="mt-1 text-sm">{subtitle}</p>}
            </div>
            {children && <div className="mt-5">{children}</div>}
            {primaryLabel && (
              <button
                type="button"
                onClick={onPrimary ?? onClose}
                className="checkout-primary mt-6 transition"
              >
                {primaryLabel}
              </button>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default withMotion(CalmModal);
