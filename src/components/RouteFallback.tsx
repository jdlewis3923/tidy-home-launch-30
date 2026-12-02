import tidyLogo from '@/assets/tidy-official-logo.png';
import { Sparkles } from 'lucide-react';
import { useEffect, useRef } from 'react';

export default function RouteFallback() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    return () => {
      if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const fading = element.cloneNode(true) as HTMLElement;
      fading.setAttribute('aria-hidden', 'true');
      fading.classList.add('tidy-route-loader-exit');
      document.body.appendChild(fading);
      window.setTimeout(() => fading.remove(), 180);
    };
  }, []);
  return (
    <div ref={root} className="tidy-route-loader" role="status" aria-label="Loading Tidy">
      <div className="tidy-loader-mark">
        <img src={tidyLogo} alt="Tidy" width={600} height={506} fetchPriority="high" decoding="async" />
        <Sparkles aria-hidden className="tidy-loader-sparkles" />
        <div aria-hidden className="tidy-loader-progress"><span /></div>
      </div>
    </div>
  );
}
