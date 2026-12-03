import tidyLogo from '@/assets/tidy-official-logo-360.webp';
import { useEffect, useRef } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

export default function RouteFallback({ context = 'loading' }: { context?: 'loading' | 'plan' | 'checkout' }) {
  const root = useRef<HTMLDivElement>(null);
  const { language } = useLanguage();
  const es = language === 'es';
  const message = context === 'checkout' ? es ? 'Asegurando tu pago…' : 'Securing checkout…' : context === 'plan' ? es ? 'Preparando tu plan…' : 'Setting up your plan…' : es ? 'Cargando…' : 'Loading…';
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
    <div ref={root} className="tidy-route-loader" role="status" aria-label={message}>
      <span className="tidy-light-band tidy-light-band-top" aria-hidden />
      <span className="tidy-light-band tidy-light-band-bottom" aria-hidden />
      <div className="tidy-loader-center">
        <div className="tidy-loader-mark">
          <img src={tidyLogo} alt="Tidy" width={360} height={304} fetchPriority="high" decoding="async" />
          <span aria-hidden className="tidy-loader-sparkles">✦</span>
        </div>
        <p className="tidy-loader-tagline">HOME CONCIERGE</p>
        <p className="tidy-loader-message">{message}</p>
        <span className="tidy-loader-spinner" aria-hidden />
      </div>
    </div>
  );
}
