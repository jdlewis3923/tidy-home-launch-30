import { useEffect, useRef, useState } from "react";
import { motionV2 } from "@/lib/motion-gate";

/** Counts from 0 to `to` once the element scrolls into view. Reduced motion shows the final value at once. */
export function useCountUp(to: number, ms = 1100) {
  const ref = useRef<HTMLElement | null>(null);
  const [n, setN] = useState(to);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined" || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || motionV2()) return; // v2: real figures only, no count-up
    let raf = 0;
    setN(0);
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / ms);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, ms]);
  return { ref, n };
}
