/**
 * AnimatedNumber — smooth count-up to a target.
 * Used for pricing totals; ~280ms with ease-out.
 */
import { MOTION, useMotionNumber, useReveal } from '@/lib/motion';

interface Props {
  value: number;
  /** Format the displayed value. Defaults to integer. */
  format?: (n: number) => string;
  duration?: number;
  className?: string;
}

export default function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toString(),
  duration = MOTION.reveal,
  className,
}: Props) {
  const { ref, visible } = useReveal();
  const display = useMotionNumber(visible ? value : 0, duration);
  return <span ref={ref} className={className} aria-label={format(value)}><span key={visible ? value : "idle"} className={visible ? "tidy-num-pop" : undefined} aria-hidden="true">{format(display)}</span></span>;
}
