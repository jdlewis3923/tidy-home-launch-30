import { useEffect, useRef, useState } from 'react';

/** The only timing and movement contract for customer and Pro presentation. */
export const MOTION = {
  enter: [0.2, 0.8, 0.2, 1] as const,
  state: [0.2, 0.8, 0.2, 1] as const,
  press: 150, hover: 250, ui: 300, route: 200, reveal: 600, stagger: 60,
  rise: 16, cardLift: 2, pressScale: 0.98, parallax: 0.08,
};

export function motionState(reduced: boolean, kind: 'enter' | 'press' | 'hover' = 'enter') {
  if (reduced) return { opacity: 1 };
  return kind === 'press' ? { scale: MOTION.pressScale } : kind === 'hover' ? { y: -1 } : { opacity: 0, y: MOTION.rise };
}

export function buttonState(loading = false, success = false, disabled = false) {
  return { busy: loading, disabled: disabled || loading, state: loading ? 'loading' : success ? 'success' : 'idle' };
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update(); media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}

export function useReveal(threshold = 0.08) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { threshold });
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);
  return { ref, visible };
}

/** Changes animate from the previous value; reduced-motion always returns the exact target. */
export function useMotionNumber(target: number, duration = MOTION.reveal, enabled = true) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(target);
  const previous = useRef(target);
  useEffect(() => {
    if (!enabled || reduced) { previous.current = target; setValue(target); return; }
    const from = previous.current; const start = performance.now(); let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setValue(from + (target - from) * (1 - Math.pow(1 - progress, 5)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    previous.current = target;
    return () => cancelAnimationFrame(frame);
  }, [target, duration, enabled, reduced]);
  return reduced ? target : value;
}