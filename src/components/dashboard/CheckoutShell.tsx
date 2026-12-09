import "@/styles/route-surfaces.css";
import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Lock, ShieldCheck, CalendarCheck, BadgeCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import logo from '@/assets/tidy-official-logo.webp';


function PlanTrust() {
 const {language}=useLanguage();const es=language==='es';
 return <div className="mockup-plan-trust"><span><ShieldCheck />{es?'Se cobra al confirmar · luego mensual':'Billed at confirmation · then monthly'}</span><span><CalendarCheck />{es?'Horarios flexibles':'Flexible scheduling'}</span><span><BadgeCheck />{es?'Garantía de 48 horas':'48-Hour Guarantee'}</span></div>;
}

export const CHECKOUT_LABELS = ['Plan', 'Add-ons', 'Details', 'Review', 'Payment', 'Complete'];
const LABELS_ES = ['Plan', 'Extras', 'Datos', 'Revisión', 'Pago', 'Listo'];

/** Numbered checkout stepper; reused by the founding flow, reservations and member menus. */
export function CheckoutStepper({ labels, current, onSelect, furthest = current }: {
  labels: string[]; current: number;
  /** When given, each step is a button: completed and unlocked steps call it with their index. */
  onSelect?: (index: number) => void;
  /** Highest step index the visitor may open; later steps stay locked. */
  furthest?: number;
}) {
  const { language } = useLanguage();
  const es = language === 'es';
  const stepLabel = (label: string, index: number) => {
    const base = es ? `Paso ${index + 1} de ${labels.length}: ${label}` : `Step ${index + 1} of ${labels.length}: ${label}`;
    if (index === current) return `${base} — ${es ? 'paso actual' : 'current step'}`;
    if (index > furthest) return `${base} — ${es ? 'bloqueado' : 'locked'}`;
    return `${base} — ${index < current ? (es ? 'completado, volver a este paso' : 'completed, go back to this step') : (es ? 'ir a este paso' : 'go to this step')}`;
  };
  return <nav className="checkout-steps" aria-label={es ? 'Progreso' : 'Checkout progress'}>
    <ol style={{ gridTemplateColumns: `repeat(${labels.length},minmax(0,1fr))` }}>{labels.map((label, index) => {
      const body = <>
        <span className="checkout-step-circle">{index < current ? <Check aria-label={es ? 'Completado' : 'Completed'} size={16} /> : index + 1}</span>
        <span className="checkout-step-label">{label}</span>
      </>;
      return <li key={label} className={index < current ? 'is-complete' : index === current ? 'is-current' : ''} aria-current={!onSelect && index === current ? 'step' : undefined}>
        {onSelect
          ? <button type="button" className="checkout-step-button" data-step-index={index} aria-label={stepLabel(label, index)} aria-current={index === current ? 'step' : undefined} disabled={index !== current && index > furthest} onClick={() => { if (index !== current) onSelect(index); }}>{body}</button>
          : body}
        {index < labels.length - 1 && <span className="checkout-step-line" aria-hidden><span /></span>}
      </li>;
    })}</ol>
  </nav>;
}

export function CheckoutBand({ title, subtitle, level = 1 }: { title: string; subtitle?: string; level?: 1 | 2 }) {
  const H = level === 1 ? 'h1' : 'h2';
  return <section className="checkout-header-band"><div><H>{title}</H>{subtitle && <p>{subtitle}</p>}</div></section>;
}

export default function CheckoutShell({ current, title, subtitle, children, labels, backTo, appearance }: {
  current: number; title: string; subtitle: string; children: ReactNode;
  /** Custom step labels; pass null for single-screen member menus (no stepper). */
  labels?: string[] | null;
  /** Optional back link shown above the content (member menus). */
  backTo?: string;
  appearance?: 'plan';
}) {
  const { language, setLanguage } = useLanguage();
  const es = language === 'es';
  const steps = labels === undefined ? (es ? LABELS_ES : CHECKOUT_LABELS) : labels;
  return <div className={`checkout-shell checkout-premium${appearance==='plan'?' mockup-page mockup-plan':''}`}>
    <header className="checkout-topbar">
      <div className="checkout-topbar-inner">
        <a href={backTo ?? '/founding'} aria-label="Tidy"><img src={logo} alt="TIDY®" width={600} height={506} /></a>
        <span className="checkout-brand tidy-tagline"><sup>®</sup> Home Concierge</span>
        <span className="checkout-secure"><Lock aria-hidden size={13} /><span>{es ? 'Pago seguro' : 'Secure Checkout'}</span></span>
        <Button className="checkout-language" size="sm" variant="ghost" onClick={() => setLanguage(es ? 'en' : 'es')} aria-label={es ? 'Switch to English' : 'Cambiar a español'}>{es ? 'EN' : 'ES'}</Button>
      </div>
    </header>
    {steps && <CheckoutStepper labels={steps} current={current} />}
    {appearance==='plan' ? <><section className="checkout-header-band"><div><h1>{es?'Elige tu':'Choose Your'} <em>{es?'Plan':'Plan'}</em> <span className="mockup-sparkle">✦</span></h1><p>{subtitle}</p></div></section><PlanTrust /></> : <CheckoutBand title={title} subtitle={subtitle} />}
    <main className={`checkout-content${steps ? '' : ' checkout-content-menu'}`}>
      {backTo && <Link to={backTo} className="checkout-back-link"><ArrowLeft aria-hidden size={14} />{es ? 'Volver al panel' : 'Back to dashboard'}</Link>}
      {children}
    </main>
  </div>;
}
