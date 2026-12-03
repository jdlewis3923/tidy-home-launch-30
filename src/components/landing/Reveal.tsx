import { useReveal } from '@/lib/motion';

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  /** IntersectionObserver threshold — default 0.15 per spec. */
  threshold?: number;
}

/**
 * Single, consistent scroll-reveal used across all LP sections.
 * - opacity 0 → 1
 * - translateY 16px → 0
 * - duration 500ms ease-out
 * - trigger at 15% into viewport
 * - respects prefers-reduced-motion
 */
const Reveal = ({ children, className = "", delay = 0, threshold = 0.15 }: RevealProps) => {
  const { ref, visible } = useReveal(threshold);
  return (
    <div
      ref={ref}
      className={`tidy-reveal ${visible ? 'motion-visible' : ''} ${className}`}
      style={{ transitionDelay: `${Math.min(delay, 350)}ms` }}
    >
      {children}
    </div>
  );
};

export default Reveal;
