import { Sparkles } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useServiceScope, txt } from '@/lib/serviceScope';
import { CAR_DETAIL_ONCE_PRICES, SIZE_LABELS } from '@/lib/pricing-canon';
import { CAR_CARD } from '@/lib/foundingTrust';

/** Full Detail, anytime: the one-time car service members add to any plan. Scope comes from service_scope. */
export default function FullDetailCard() {
  const { language, t } = useLanguage(); const es = language === 'es';
  const scope = useServiceScope();
  const rows = (scope.data ?? []).filter(r => r.service === 'car_detail' && r.section === 'included');
  return <section className="mt-8 border-y border-border py-8 text-left" data-testid="full-detail-card">
    <h2 className="flex items-center gap-2 text-2xl font-bold text-foreground"><Sparkles className="text-primary" />{es ? 'Detallado completo, cuando quieras' : 'Full Detail, anytime'}</h2>
    <p className="mt-2 text-sm text-muted-foreground">{CAR_CARD.detail[es ? 'es' : 'en']} {es ? 'Pago único, solo para miembros. Incluye todo lo del lavado, más:' : 'One-time, for members. Everything in the wash, plus:'}</p>
    {rows.length > 0 && <ul className="my-4 grid gap-2 text-sm text-foreground sm:grid-cols-2">{rows.map(r => <li key={r.id}>✓ {txt(r, language)}</li>)}</ul>}
    <dl className="grid grid-cols-3 gap-3">{([1, 2, 3] as const).map(size => <div key={size}><dt className="text-xs text-muted-foreground">{t(SIZE_LABELS.detailing[size])}</dt><dd className="font-bold text-foreground">${CAR_DETAIL_ONCE_PRICES[size]}</dd></div>)}</dl>
  </section>;
}
