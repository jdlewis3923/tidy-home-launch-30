import { useRef, useState } from 'react';
import { Bath, Minus, Plus, CalendarDays, CarFront, Check, House, Leaf, ArrowRight, ArrowLeft, ClipboardList, Info, Ruler, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { ScopeFull } from '@/components/scope/ServiceScope';
import { useServiceScope, GROUP_SCOPES, GROUP_NAME, txt, type ScopeGroup } from '@/lib/serviceScope';
import { CLEANING_BANDS, LAWN_BANDS, type CanonService, type CanonCadence, type SizeSelection } from '@/lib/pricing-canon';
import { firstMissingSizeService } from '@/lib/foundingSizeEditor';
import { frequencyLabel, stepBaths, bathsLabel, BATHS_MIN, BATHS_MAX } from '@/lib/foundingTrust';
import homePhoto from '@/assets/founding-exterior-reference-600.webp';
import lawnPhoto from '@/assets/founding-tropical-lawn-600.webp';
import carPhoto from '@/assets/founding-suv-thumb-600.webp';

// Size cards use plain icons that grow with the size: no renders or generated pictures (real photos only rule).
const icons = { cleaning: House, lawn: Leaf, detailing: CarFront };
const photos = { cleaning: homePhoto, lawn: lawnPhoto, detailing: carPhoto };
const scopeGroups: Record<CanonService, ScopeGroup> = { cleaning: 'cleaning', lawn: 'lawn', detailing: 'car_care' };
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
};

export default function FoundingSizeEditor(p: Props) {
  const es = p.language === 'es';
  const local = (en: string, spanish: string) => es ? spanish : en;
  const { data: rows = [] } = useServiceScope();
  const [scopeOpen, setScopeOpen] = useState<ScopeGroup | null>(null);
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
  return <div className="founding-size-editor">
    <div className="founding-stacked-title">
      <img src={homePhoto} alt="" width={600} height={400} loading="lazy" decoding="async" />
      <h2 className="founding-size-title"><span>{es ? 'Tamaño' : 'Size'}</span>{es ? ' y frecuencia' : ' and frequency'}</h2>
      <p className="founding-size-subtitle">{es ? `Cuéntanos sobre tu ${subjectLine}. Nosotros nos encargamos del resto.` : `Tell us about your ${subjectLine}. We'll handle the rest.`}</p>
      {p.header}
    </div>
    {selected.map(service => {
      const Icon = icons[service];
      const size = p.sizeFor(service);
      const cadence = p.frequencyFor(service);
      const group = scopeGroups[service];
      const options: { value: SizeSelection; title: string; range: string; hint?: string; step: number }[] = service === 'cleaning'
        ? [...CLEANING_BANDS.map(band => ({ value: band.size, title: es ? band.name.replace('Size', 'Tamaño').replace('Estate', 'Residencia') : band.name, range: es ? band.range.replace('Up to', 'Hasta').replace('sq ft', 'pies²') : band.range, hint: es ? band.hint.replace('Usually', 'Generalmente').replace('bedrooms', 'habitaciones') : band.hint, step: band.size })), { value: 'quote', title: local('Over 7,000 sq ft', 'Más de 7,000 pies²'), range: local("Let's get a custom quote", 'Solicitemos una cotización personalizada'), step: 6 }]
        : service === 'lawn' ? LAWN_BANDS.map((band, i) => ({ value: band.size, title: es ? ['Pequeño', 'Estándar', 'Grande'][i] : band.name, range: i === 0 ? local(`Up to ${band.maxSqFt.toLocaleString('en-US')} sq ft`, `Hasta ${band.maxSqFt.toLocaleString('en-US')} pies²`) : `${LAWN_BANDS[i - 1]?.maxSqFt.toLocaleString('en-US')} – ${band.maxSqFt.toLocaleString('en-US')} ${local('sq ft', 'pies²')}`, step: band.size + 1 }))
          : [1, 2, 3].map(n => ({ value: n as 1 | 2 | 3, title: local(['Sedan', 'SUV', 'Truck · 3-row · Van'][n - 1], ['Sedán', 'SUV', 'Camioneta · 3 filas · Van'][n - 1]), range: '', step: n + 1 }));
      const included = rows.filter(row => row.service === GROUP_SCOPES[group][0] && row.section === 'included').slice(0, 4);
      return <section key={service} ref={node => { sections.current[service] = node; }} className={`founding-stacked-service ${missing === service ? 'founding-section-missing' : ''}`} data-service={service} data-size={size ?? ''} data-frequency={service === 'detailing' ? 'none' : cadence ?? ''} aria-labelledby={`founding-${service}-heading`}>
        <div className="founding-stacked-service-header">
          <img src={photos[service]} alt="" width={600} height={400} loading="lazy" decoding="async" />
          <span className="founding-editor-icon"><Icon aria-hidden="true" /></span>
          <div><h3 id={`founding-${service}-heading`}>{service === 'cleaning' ? local('Your home', 'Tu hogar') : service === 'lawn' ? local('Your lawn', 'Tu grama') : local('Your car', 'Tu auto')}</h3><p>{service === 'cleaning' ? local('How big is your home?', '¿Qué tamaño tiene tu casa?') : service === 'lawn' ? local("What's the size of your yard?", '¿Qué tamaño tiene tu grama?') : local('What do you drive?', '¿Qué vehículo tienes?')}</p></div>
        </div>
        {p.estimateNote?.[service] && <p className="founding-editor-note founding-estimate-note" data-testid={`founding-estimate-${service}`}><Info aria-hidden="true" />{p.estimateNote[service]}</p>}
        <div className={`founding-size-grid ${service !== 'cleaning' ? 'founding-size-grid-three' : ''}`} role="radiogroup" aria-label={service === 'cleaning' ? local('Home size', 'Tamaño del hogar') : service === 'lawn' ? local('Lawn size', 'Tamaño de la grama') : local('Vehicle size', 'Tamaño del vehículo')}>
          {options.map(option => <Button key={option.value} type="button" variant="ghost" role="radio" aria-checked={size === option.value} className="founding-size-option" data-track={option.title} data-size={option.value} onClick={() => p.onSize(service, option.value)}>
            <span className="founding-size-icon" aria-hidden="true"><Icon /></span><span className="founding-size-radio" aria-hidden="true">{size === option.value && <Check />}</span>
            <strong>{option.title}</strong>{option.range && <span className="founding-size-range">{option.range}</span>}{option.hint && <span className="founding-size-hint">{option.hint}</span>}
          </Button>)}
        </div>
        {service === 'cleaning' && <div className="founding-stacked-block">
          <h4 className="founding-stacked-subheading"><Bath aria-hidden="true" />{local('How many bathrooms?', '¿Cuántos baños?')}</h4>
          <div className="founding-bath-stepper" role="group" aria-label={local('Bathrooms', 'Baños')}>
            <Button type="button" variant="outline" aria-label={local('Fewer bathrooms', 'Menos baños')} data-track={`Bathrooms ${stepBaths(p.bathrooms, -1)}`} disabled={!p.bathrooms || Number(p.bathrooms) <= BATHS_MIN} onClick={() => p.onBathrooms(stepBaths(p.bathrooms, -1))}><Minus aria-hidden="true" /></Button>
            <output data-testid="founding-baths" aria-live="polite">{p.bathrooms ? bathsLabel(p.bathrooms) : '–'}</output>
            <Button type="button" variant="outline" aria-label={local('More bathrooms', 'Más baños')} data-track={`Bathrooms ${p.bathrooms ? stepBaths(p.bathrooms, 1) : '1'}`} disabled={Number(p.bathrooms) >= BATHS_MAX} onClick={() => p.onBathrooms(p.bathrooms ? stepBaths(p.bathrooms, 1) : '1')}><Plus aria-hidden="true" /></Button>
          </div>
          <p className="founding-editor-note founding-bathroom-note"><Info aria-hidden="true" />{local('More bathrooms than your size allows moves your home up one size.', 'Más baños de los permitidos suben tu casa un tamaño.')}</p>
        </div>}
        {service === 'lawn' && <>
          <p className="founding-editor-note">{local("That's grass only — we don't count your house, driveway or pool. Not sure? Pick your best guess. We check it from above and tell you before your first visit.", 'Es solo grama — no contamos tu casa, entrada ni piscina. ¿No estás seguro? Elige tu mejor estimación. Lo revisamos desde arriba y te avisamos antes de tu primera visita.')}</p>
          <Button type="button" variant="ghost" className="founding-lawn-custom" data-track="Over 12,000 sq ft" data-size="quote" aria-pressed={size === 'quote'} onClick={() => p.onSize('lawn', 'quote')}><Ruler aria-hidden="true" /><span>{local('Larger than 12,000 sq ft — request a quote', 'Más de 12,000 pies² — solicita una cotización')} →</span></Button>
        </>}
        <div className="founding-stacked-block">
          {service === 'detailing' ? <div className="founding-car-inclusion"><LockKeyhole aria-hidden="true" /><span>{local('3 washes a month + 2 full details a year', '3 lavados al mes + 2 detalles completos al año')}</span><Check aria-hidden="true" /></div>
            : <><div className="founding-frequency-heading"><span className="founding-editor-icon"><CalendarDays aria-hidden="true" /></span><div><h4>{local('How often?', '¿Con qué frecuencia?')}</h4><p>{service === 'cleaning' ? local('Choose your cleaning frequency.', 'Elige la frecuencia de limpieza.') : local('Choose your lawn care frequency.', 'Elige la frecuencia del cuidado de la grama.')}</p></div></div>
              <div className="founding-editor-segments founding-frequency-list" role="radiogroup" aria-label={local('Frequency', 'Frecuencia')}>
                {(['monthly', 'biweekly', 'weekly'] as const).map(value => <Button key={value} variant="ghost" type="button" role="radio" aria-checked={cadence === value} data-track={frequencyLabel(service, null, value, 'en').split(' · ')[0]} data-frequency={value} className="founding-frequency-option" onClick={() => p.onCadence(service, value)}>{frequencyLabel(service, typeof size === 'number' ? size : null, value, es ? 'es' : 'en')}{cadence === value && <span className="founding-pill-check"><Check /></span>}</Button>)}
              </div></>}
        </div>
        <div className="founding-included-box"><div className="founding-included-heading"><span className="founding-editor-icon"><ClipboardList aria-hidden="true" /></span><h4>{local("What's included", 'Qué incluye')}</h4></div><ul>{included.map(row => <li key={row.id}>{txt(row, p.language)}</li>)}</ul></div>
        <Button type="button" variant="link" className="founding-included-link" onClick={() => setScopeOpen(group)}>{local('See everything included and not included', 'Ver todo lo que incluye y no incluye')} →</Button>
      </section>;
    })}
    <div className={`founding-editor-footer ${incomplete === null ? 'is-ready' : ''}`} data-testid="founding-size-footer"><Button type="button" variant="outline" className="founding-editor-back" onClick={p.onBack}><ArrowLeft aria-hidden="true" />{local('Back', 'Atrás')}</Button><Button type="button" variant="ghost" className="founding-editor-continue" aria-disabled={incomplete !== null} onClick={continueToPrice}>{local('See my price', 'Ver mi precio')}<ArrowRight aria-hidden="true" /></Button></div>
    <Sheet open={scopeOpen !== null} onOpenChange={open => { if (!open) setScopeOpen(null); }}><SheetContent side="bottom" className="founding-landing founding-editor-scope-sheet"><SheetHeader><SheetTitle>{scopeOpen ? GROUP_NAME[scopeOpen][es ? 1 : 0] : ''}</SheetTitle><SheetDescription>{local("Exactly what each visit includes and doesn't.", 'Exactamente lo que incluye y no incluye cada visita.')}</SheetDescription></SheetHeader>{scopeOpen && <ScopeFull group={scopeOpen} opts={{ monthlyLawn: p.frequencyFor('lawn') === 'monthly', weekly: p.frequencyFor('cleaning') === 'weekly' }} />}</SheetContent></Sheet>
  </div>;
}
