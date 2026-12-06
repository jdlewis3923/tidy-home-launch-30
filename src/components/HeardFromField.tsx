import { useId } from 'react';
import { HEARD_FROM, HEARD_LABELS } from '@/lib/heard-from';
import { useLanguage } from '@/contexts/LanguageContext';
export default function HeardFromField({ value, onChange, optional = false }: { value: string; onChange: (value: string) => void; optional?: boolean }) {
  const id = useId();
  const { language } = useLanguage();
  return <div className="space-y-2"><label htmlFor={id} className="text-sm font-semibold text-foreground">{language === 'es' ? '¿Cómo nos conociste?' : 'How did you hear about us?'}{optional ? (language === 'es' ? ' (opcional)' : ' (optional)') : ' *'}</label>
    <select id={id} required={!optional} value={value} onChange={e => onChange(e.target.value)} className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-base text-foreground">
      <option value="">{language === 'es' ? 'Selecciona una opción' : 'Select one'}</option>
      {HEARD_FROM.map(key => <option key={key} value={key}>{HEARD_LABELS[key][language === 'es' ? 1 : 0]}</option>)}
    </select></div>;
}