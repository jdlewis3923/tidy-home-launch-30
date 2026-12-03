/**
 * Reveal — fade + rise on scroll into view.
 * Tiny IntersectionObserver wrapper. Stagger via `delay` prop (ms).
 * Reduces to identity when prefers-reduced-motion.
 */
import { type ReactNode } from "react";
import { useReveal } from '@/lib/motion';

interface Props {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: keyof JSX.IntrinsicElements;
  /** px from viewport edge to trigger early. Default 64. */
  rootMargin?: string;
}

export default function Reveal({
  children,
  delay = 0,
  className = "",
  as = "div",
}: Props) {
  const { ref, visible: shown } = useReveal();

  const Tag = as as any;
  return (
    <Tag
      ref={ref as any}
      className={`tidy-reveal ${shown ? 'motion-visible' : ''} ${className}`}
      style={delay ? { transitionDelay: `${Math.min(delay, 350)}ms` } : undefined}
    >
      {children}
    </Tag>
  );
}
