/**
 * AnimatedNumber — smooth count-up to a target.
 * Used for pricing totals; ~280ms with ease-out.
 */
import { useRef } from 'react';
import { MOTION, useMotionNumber, useReveal } from '@/lib/motion';
import { motionV2 } from '@/lib/motion-gate';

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
  const v2 = motionV2();
  const first = useRef<number | null>(null);
  const changed = first.current !== null && first.current !== value;
  first.current = value;
  const display = useMotionNumber(visible || v2 ? value : 0, duration);
  // v2: the exact value is always shown; a change replays a short in-place swap (tm-swap), never a count.
  if (v2) return <span ref={ref} className={className} aria-label={format(value)}><span key={value} className={changed ? "tm-swap" : undefined} aria-hidden="true">{format(value)}</span></span>;
  return <span ref={ref} className={className} aria-label={format(value)}><span key={visible ? value : "idle"} className={visible ? "tidy-num-pop" : undefined} aria-hidden="true">{format(display)}</span></span>;
}
