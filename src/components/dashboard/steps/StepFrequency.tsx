import {
  ConfigState,
  ServiceType,
  Frequency,
  frequencyLabels,
  frequencyVisitCopy,
  serviceLabels,
  serviceIcons,
  sizeFor,
  getServicePrice,
  formatPlanCardDetail,
  serviceUnits,
  formatMonthly,
} from '@/lib/dashboard-pricing';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { cleaningAnnualCents, type CleaningSize } from '@/lib/pricing-canon';


interface Props {
  state: ConfigState;
  onChange: (s: ConfigState) => void;
}

// Cadence no longer changes the price, so every service offers all three.
const freqOptions: Record<ServiceType, Frequency[]> = {
  cleaning: ['monthly', 'biweekly', 'weekly'],
  lawn:     ['monthly', 'biweekly', 'weekly'],
  detailing:['monthly', 'biweekly', 'weekly'],
};

const popularBy: Record<ServiceType, Frequency> = {
  cleaning: 'biweekly',
  lawn:     'biweekly',
  detailing:'biweekly',
};

export default function StepFrequency({ state, onChange }: Props) {
  const { language } = useLanguage();
  const es = language === 'es';
  const setFreq = (service: ServiceType, freq: Frequency) => {
    onChange({ ...state, frequencies: { ...state.frequencies, [service]: freq } });
  };

  return (
    <div className="space-y-7">
      {state.services.map((svc, idx) => (
        <div
          key={svc}
          className="space-y-3 animate-calm-in"
          style={{ animationDelay: `${idx * 70}ms` }}
        >
          <h3 className="text-sm font-semibold text-ink-soft flex items-center gap-2">
            <span>{serviceIcons[svc]}</span>
            <span>{es ? ({cleaning:'Limpieza del Hogar',lawn:'Cuidado del Césped',detailing:'Cuidado del Auto'})[svc] : serviceLabels[svc]}</span>
          </h3>

          {serviceUnits[svc] === 'per_month' ? (
            <p className="text-[11px] text-ink-faint">
              {es ? 'Car Care tiene un precio mensual fijo: 3 lavados de mantenimiento al mes y 2 detalles completos al año.' : 'Car Care is a flat monthly price — 3 maintenance washes a month plus 2 full details a year.'}
            </p>
          ) : (
          <div className="grid grid-cols-3 gap-2">
            {freqOptions[svc].map(freq => {
              const selected = state.frequencies[svc] === freq;
              const popular = freq === popularBy[svc];
              return (
                <Button variant="outline"
                  aria-pressed={selected}
                  key={freq}
                  type="button"
                  onClick={() => setFreq(svc, freq)}
                  className={`relative block h-auto whitespace-normal rounded-xl border-2 px-2 py-4 text-sm transition-all ${
                    selected
                      ? 'border-ink bg-ink text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground hover:border-ink/40'
                  }`}
                >
                  <span className="font-semibold block text-xs">{es ? ({monthly:'Mensual',biweekly:'Cada 2 semanas',weekly:'Semanal'})[freq] : ({monthly:'Monthly',biweekly:'Every 2 weeks',weekly:'Weekly'})[freq]}</span>
                  <span className={`block text-[10px] mt-0.5 lowercase ${selected ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                    {es ? `${({monthly:1,biweekly:2,weekly:4})[freq]} visitas al mes` : frequencyVisitCopy[freq]}
                  </span>
                  {popular && selected && (
                    <span className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-primary-foreground animate-calm-in" />
                  )}
                </Button>
              );
            })}
          </div>
          )}

          {(() => {
            const size = sizeFor(state, svc);
            if (!size || size === 'quote') return null;
            const monthly = getServicePrice(state, svc);
            return (
              <p className="text-[11px] text-ink-faint animate-calm-in">
                {serviceUnits[svc] === 'per_month'
                  ? `${formatMonthly(monthly)} — the same every month.`
                  : `${formatMonthly(monthly)} — ${formatPlanCardDetail(state, svc)}.`}
              </p>
            );
          })()}
        </div>
      ))}

      <p className="text-xs text-ink-faint">
        {es ? 'Cada 2 semanas cuesta 8% menos por visita; semanal, 18% menos. Se cobra mensualmente. Puedes cambiar la frecuencia cuando quieras.' : 'More frequent visits lower the price per visit — biweekly is 8% less, weekly is 18% less. Billed monthly. Change anytime.'}
      </p>
      {state.services.includes('cleaning') && <div className="space-y-2">
        <div className="flex gap-2" role="group" aria-label={language==='es'?'Pago de limpieza':'Cleaning payment period'}>{(['monthly','yearly'] as const).map(period=><Button key={period} variant={(state.billingPeriod??'monthly')===period?'default':'outline'} aria-pressed={(state.billingPeriod??'monthly')===period} onClick={()=>onChange({...state,billingPeriod:period})}>{period==='yearly'?(language==='es'?'Paga el año, ahorra 10%':'Pay for the year, save 10%'):(language==='es'?'Mensual':'Monthly')}</Button>)}</div>
        {state.billingPeriod==='yearly' && typeof sizeFor(state,'cleaning')==='number' && <p className="font-bold">${(cleaningAnnualCents(sizeFor(state,'cleaning') as CleaningSize,state.frequencies.cleaning??'monthly')/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} {language==='es'?'por año · mismas visitas':'per year · same visits'}</p>}
      </div>}

    </div>
  );
}
