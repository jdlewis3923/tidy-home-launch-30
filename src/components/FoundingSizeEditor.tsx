import { useRef, useState } from 'react';
import { CalendarDays, CarFront, Check, House, Leaf, ArrowRight, ArrowLeft, Info, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CLEANING_BANDS, LAWN_BANDS, type CanonService, type CanonCadence, type CleaningSize, type SizeSelection } from '@/lib/pricing-canon';
import { firstMissingSizeService } from '@/lib/foundingSizeEditor';
import { stepTitle } from '@/lib/membershipCard';
import { FLOW, typicalLine } from '@/lib/foundingFlow';
import { StepTitle, HomeScale, BathPill, FrequencySegment, LawnAerial, type ScaleOption } from '@/components/founding/FunnelParts';

// Section header icons; the size pickers themselves use real photos (FunnelParts).
const icons = { cleaning: House, lawn: Leaf, detailing: CarFront };
type Props = {
  language: string; services: CanonService[]; bathrooms: string;
  frequencyFor: (service: CanonService) => CanonCadence | null;
  sizeFor: (service: CanonService) => SizeSelection | null;
  onSize: (service: CanonService, size: SizeSelection) => void;
  onCadence: (service: CanonService, cadence: CanonCadence) => void;
  onBathrooms: (value: string) => void; onContinue: () => void; onBack: () => void;
  /** Shown under a service's heading when its size was pre-selected from county records. */
  estimateNote?: Partial<Record<CanonService, string | undefined>>;
  /** Optional helper shown under the heading (collapsed address auto-size). */
  header?: React.ReactNode;
  /** The size the home is priced as once bathrooms are counted; the highlight follows it so a bump is never silent. */
  effectiveCleaning?: SizeSelection | null;
  /** How the bathroom count changes the size. */
  bathNote?: string;
};

export default function FoundingSizeEditor(p: Props) {
  const es = p.language === 'es';
  const local = (en: string, spanish: string) => es ? spanish : en;
  const bumped = p.effectiveCleaning != null && p.effectiveCleaning !== p.sizeFor('cleaning');
  // Bathrooms are optional: the count is always pre-filled, so the stepper waits behind a link unless it already moved the size.
  const [bathsOpen, setBathsOpen] = useState(bumped);
  const [missing, setMissing] = useState<CanonService | null>(null);
  const sections = useRef<Partial<Record<CanonService, HTMLElement | null>>>({});
  const incomplete = firstMissingSizeService(p.services, p.sizeFor, p.frequencyFor, p.bathrooms);
  const selected = (['cleaning', 'lawn', 'detailing'] as const).filter(service => p.services.includes(service));
  const subjects = selected.map(service => service === 'cleaning' ? local('home', 'hogar') : service === 'lawn' ? local('lawn', 'grama') : local('car', 'auto'));
  const subjectLine = subjects.length === 1 ? subjects[0] : `${subjects.slice(0, -1).join(', ')} ${local('and', 'y')} ${subjects.at(-1)}`;
  const continueToPrice = () => {
    if (incomplete) {
      setMissing(incomplete);
      sections.current[incomplete]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => setMissing(null), 1800);
      return;
    }
    p.onContinue();
  };
  const lang = es ? 'es' : 'en';
  return <div className="founding-size-editor fz">
    <StepTitle index={3} label={local('Size', 'Tamaño')} parts={stepTitle('sizes', lang, !selected.includes('cleaning'))} lang={lang} sub={es ? `Cuéntanos sobre tu ${subjectLine}. Nosotros nos encargamos del resto.` : `Tell us about your ${subjectLine}. We'll handle the rest.`}>
      {p.header}
    </StepTitle>
    {p.header && <p className="fz-or"><span>{FLOW.orPick[lang]}</span></p>}
    {selected.map(service => {
      const Icon = icons[service];
      const size = p.sizeFor(service);
      const cadence = p.frequencyFor(service);
      const options: ScaleOption[] = service === 'cleaning'
        ? [...CLEANING_BANDS.map(band => ({ value: band.size as SizeSelection, title: es ? band.name.replace('Size', 'Tamaño').replace('Estate', 'Residencia') : band.name, range: es ? band.range.replace('Up to', 'Hasta').replace('sq ft', 'pies²') : band.range, typical: typicalLine(band.size as CleaningSize, lang) })), { value: 'quote' as SizeSelection, title: local('Over 7,000 sq ft', 'Más de 7,000 pies²'), range: FLOW.overHome[lang] }]
        : service === 'lawn' ? LAWN_BANDS.map((band, i) => ({ value: band.size as SizeSelection, title: es ? ['Pequeño', 'Estándar', 'Grande'][i] : band.name, range: i === 0 ? local(`Up to ${band.maxSqFt.toLocaleString('en-US')} sq ft`, `Hasta ${band.maxSqFt.toLocaleString('en-US')} pies²`) : `${LAWN_BANDS[i - 1]?.maxSqFt.toLocaleString('en-US')} – ${band.maxSqFt.toLocaleString('en-US')} ${local('sq ft', 'pies²')}` }))
          : [1, 2, 3].map(n => ({ value: n as SizeSelection, title: local(['Sedan', 'SUV', 'Truck · 3-row · Van'][n - 1], ['Sedán', 'SUV', 'Camioneta · 3 filas · Van'][n - 1]), range: '' }));
      const sizeLabel = service === 'cleaning' ? local('Home size', 'Tamaño del hogar') : service === 'lawn' ? local('Lawn size', 'Tamaño de la grama') : local('Vehicle size', 'Tamaño del vehículo');
      return <section key={service} ref={node => { sections.current[service] = node; }} className={`fz-service ${missing === service ? 'is-missing' : ''}`} data-service={service} data-size={size ?? ''} data-frequency={service === 'detailing' ? 'none' : cadence ?? ''} aria-labelledby={`founding-${service}-heading`}>
        <header className="fz-head"><span className="fz-icon"><Icon aria-hidden="true" /></span><div><h3 id={`founding-${service}-heading`}>{service === 'cleaning' ? local('Your home', 'Tu hogar') : service === 'lawn' ? local('Your lawn', 'Tu grama') : local('Your car', 'Tu auto')}</h3><p>{service === 'cleaning' ? local('How big is your home?', '¿Qué tamaño tiene tu casa?') : service === 'lawn' ? local("What's the size of your yard?", '¿Qué tamaño tiene tu grama?') : local('What do you drive?', '¿Qué vehículo tienes?')}</p></div></header>
        <div className="fz-body">
          {p.estimateNote?.[service] && <p className="fz-note" data-testid={`founding-estimate-${service}`}><Info aria-hidden="true" />{p.estimateNote[service]}</p>}
          {service === 'cleaning' && <>
            <HomeScale options={options} size={p.effectiveCleaning ?? size} onSize={value => p.onSize(service, value)} lang={lang} label={sizeLabel} />
            {!bathsOpen && <Button type="button" variant="link" className="fz-baths-link" data-testid="founding-baths-link" aria-expanded={false} onClick={() => setBathsOpen(true)}>{FLOW.moreBaths[lang]}</Button>}
            {bathsOpen && <>
              <BathPill value={p.bathrooms} onChange={p.onBathrooms} lang={lang} />
              {p.bathNote && <p className={`fz-note ${bumped ? 'is-bumped' : ''}`} data-testid="founding-bath-note" aria-live="polite"><Info aria-hidden="true" />{p.bathNote}</p>}
            </>}
          </>}
          {service === 'lawn' && <>
            <LawnAerial options={options} size={size} onSize={value => p.onSize(service, value)} lang={lang} label={sizeLabel} quoteLabel={local('Larger than 12,000 sq ft', 'Más de 12,000 pies²')} />
            <p className="fz-note">{local("That's grass only — we don't count your house, driveway or pool. Not sure? Pick your best guess. We check it from above and tell you before your first visit.", 'Es solo grama — no contamos tu casa, entrada ni piscina. ¿No estás seguro? Elige tu mejor estimación. Lo revisamos desde arriba y te avisamos antes de tu primera visita.')}</p>
          </>}
          {service === 'detailing' && <>
            <div className="la-options" role="radiogroup" aria-label={sizeLabel}>{options.map(o => <Button key={String(o.value)} type="button" variant="ghost" role="radio" aria-checked={size === o.value} className="la-option" data-track={o.title} data-size={o.value} onClick={() => p.onSize(service, o.value)}><b>{o.title}</b></Button>)}</div>
            <div className="fz-car"><LockKeyhole aria-hidden="true" /><span>{local('3 washes a month + 2 full details a year', '3 lavados al mes + 2 detalles completos al año')}</span><Check aria-hidden="true" /></div>
          </>}
          {service !== 'detailing' && <div className="fz-frequency">
            <div className="fz-subhead"><CalendarDays aria-hidden="true" /><div><h4>{local('How often?', '¿Con qué frecuencia?')}</h4><p>{service === 'cleaning' ? local('Choose your cleaning frequency.', 'Elige la frecuencia de limpieza.') : local('Choose your lawn care frequency.', 'Elige la frecuencia del cuidado de la grama.')}</p></div></div>
            <FrequencySegment service={service} size={typeof size === 'number' ? size : null} cadence={cadence} onCadence={value => p.onCadence(service, value)} lang={lang} />
          </div>}
        </div>
      </section>;
    })}
    <div className="fz-footer is-ready" data-testid="founding-size-footer">
      <Button type="button" variant="ghost" className="fz-back" aria-label={local('Back', 'Atrás')} onClick={p.onBack}><ArrowLeft aria-hidden="true" /></Button>
      <span className="fz-plan" aria-hidden="true" />
      <Button type="button" variant="ghost" className="fz-continue" data-testid="founding-size-continue" onClick={continueToPrice}>{local('See my price', 'Ver mi precio')}<ArrowRight aria-hidden="true" /></Button>
    </div>
  </div>;
}
