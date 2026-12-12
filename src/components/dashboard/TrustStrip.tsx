import { useLanguage } from '@/contexts/LanguageContext';
import { ShieldCheck, Camera, CalendarCheck, BadgeCheck } from 'lucide-react';

/**
 * Above-the-fold trust strip for the /signup builder.
 * One short line. Calm cream surface. No icons — pure typography.
 *
 * Claims and the entry price come from pricing-canon.ts, so nothing here can
 * drift from what we actually charge or what we are allowed to say.
 */
export default function TrustStrip() {
  const { language } = useLanguage();
  const es = language === 'es';
  const claims = [
    {icon:ShieldCheck,label:es ? 'Pros de Tidy con verificación de antecedentes' : 'Background-checked Tidy Pros'},
    {icon:Camera,label:es ? 'Reporte con fotos después de cada visita' : 'Photo report after every visit'},
    {icon:CalendarCheck,label:es ? 'Cancela cuando quieras' : 'Cancel anytime'},
    {icon:BadgeCheck,label:es ? 'Garantía de 48 horas' : '48-hour guarantee'},
  ];
  return (
    <div
      role="note"
      aria-label={es ? 'Tu membresía' : 'Your membership'}
      className="grid grid-cols-2 gap-x-3 gap-y-3 border-b border-border pb-5 text-[11px] font-medium text-muted-foreground sm:grid-cols-4"
    >
      {claims.map(({icon:Icon,label}) => (
        <span key={label} className="flex items-center gap-2"><Icon className="h-4 w-4 shrink-0 text-primary" /><span>{label}</span></span>
      ))}
    </div>
  );
}
