import "@/styles/route-surfaces.css";
import { ReactNode } from 'react';
import tidyLogo from '@/assets/tidy-official-logo.png';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import ProgressBar from './ProgressBar';

interface Props {
  step: number;
  totalSteps: number;
  microcopy?: string;
  stepLabel?: string;
  children: ReactNode;
}

/**
 * Calm Apple-style shell used by the checkout, login, and confirmation
 * surfaces. Cream paper background, oversized centered logo, soft warm
 * lighting cue. No clutter — the product is peace of mind.
 */
export default function CalmShell({ step, totalSteps, stepLabel, children }: Props) {
  const { language, setLanguage } = useLanguage();
  return (
    <div className="checkout-shell relative min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-5 py-4">
          <a href="/" aria-label="Tidy">
            <img
              src={tidyLogo}
              alt="Tidy"
              width={600} height={506}
              className="h-16 w-auto object-contain"
            />
          </a>
          <Button variant="outline" size="sm" onClick={() => setLanguage(language === 'es' ? 'en' : 'es')} aria-label={language === 'es' ? 'Switch to English' : 'Cambiar a español'}>{language === 'es' ? 'English' : 'Español'}</Button>
        </div>
      </header>
      <main className="relative mx-auto max-w-2xl px-5 pt-6 pb-40">
        {totalSteps > 0 && <div className="mb-7 space-y-3">
          <p className="text-sm font-medium text-muted-foreground">{language === 'es' ? 'Paso' : 'Step'} {step + 1} {language === 'es' ? 'de' : 'of'} {totalSteps}{stepLabel && <> <span aria-hidden>·</span> <span className="font-semibold text-foreground">{stepLabel}</span></>}</p>
          <ProgressBar currentStep={step} totalSteps={totalSteps} />
        </div>}
        {children}
      </main>
    </div>
  );
}
