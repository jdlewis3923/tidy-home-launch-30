import TidyLogo from '@/components/TidyLogo';
import LanguageToggle from '@/components/LanguageToggle';
import { CheckoutStepper } from '@/components/dashboard/CheckoutShell';

export default function FoundingCompactHeader({ current, language, onSelect, furthest, onFaq }: { current: number; language: string; onSelect?: (index: number) => void; furthest?: number; onFaq?: () => void }) {
  const es = language === 'es';
  return <header className="founding-compact-header checkout-premium">
    <svg className="founding-header-palm" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M115 0Q66 42 22 112M107 9Q61 1 21 22M98 19Q53 15 12 41M88 32Q45 30 5 62M77 45Q42 43 5 82M65 60Q37 61 12 100M108 9Q121 44 111 78M98 21Q110 59 95 91M88 33Q96 72 77 104M75 48Q82 84 57 115M62 64Q62 91 35 119" /></svg>
    <div className="founding-compact-inner">
      <div className="founding-compact-brand-row">
        <div className="founding-compact-brand"><TidyLogo size="sm" priority /><span className="founding-brand-divider" /><span><strong>TIDY®</strong><small>HOME CONCIERGE</small></span></div>
        <div className="founding-compact-right"><span className="founding-compact-services">{es ? 'HOGAR' : 'HOME'} <b>•</b> {es ? 'GRAMA' : 'LAWN'} <b>•</b> {es ? 'AUTO' : 'CAR'}</span>{onFaq && <button type="button" className="founding-header-faq" data-testid="founding-header-faq" onClick={onFaq}>{es ? '¿Preguntas?' : 'Questions?'}</button>}<div className="founding-language"><LanguageToggle /></div></div>
      </div>
      <CheckoutStepper labels={es ? ['ZIP', 'Servicios', 'Tamaño', 'Precio', 'Reserva'] : ['ZIP', 'Services', 'Size', 'Price', 'Reserve']} current={current} onSelect={onSelect} furthest={furthest} />
    </div>
  </header>;
}