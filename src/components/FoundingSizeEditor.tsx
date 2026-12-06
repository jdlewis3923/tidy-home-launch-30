import { Bath, CalendarDays, CarFront, Check, House, Leaf, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CLEANING_BANDS, LAWN_BANDS, LAWN_GRASS_ONLY_NOTE, type CanonService, type CanonCadence, type SizeSelection } from '@/lib/pricing-canon';
import { sizeEditorReady } from '@/lib/foundingSizeEditor';

const assets = import.meta.glob<{ url: string }>('/src/assets/founding-sizes/*-framed.webp.asset.json', { eager: true, import: 'default' });
const art = (group: string, index: number) => assets[`/src/assets/founding-sizes/${group}-${index}-framed.webp.asset.json`]?.url;
const icons = { cleaning: House, lawn: Leaf, detailing: CarFront };
const names = { cleaning: ['House Cleaning', 'Limpieza del hogar'], lawn: ['Lawn Care', 'Cuidado del césped'], detailing: ['Car Care', 'Cuidado del auto'] };
const cadenceNames = { weekly: ['Every week', 'Cada semana'], biweekly: ['Every 2 weeks', 'Cada 2 semanas'], monthly: ['Every month', 'Cada mes'] };
const bathroomOptions = ['1', '2', '2.5', '3', '3.5', '4', '5', '5.5', '6', '6.5', '7'];

type Props = {
  language: string; services: CanonService[]; active: CanonService;
  size: SizeSelection | null; cadence: CanonCadence | null; bathrooms: string;
  frequencyFor: (service: CanonService) => CanonCadence | null;
  sizeFor: (service: CanonService) => SizeSelection | null;
  onService: (service: CanonService) => void; onSize: (size: SizeSelection) => void;
  onCadence: (cadence: CanonCadence) => void; onBathrooms: (value: string) => void;
  onContinue: () => void; onBack: () => void; t: (text: string) => string;
};

export default function FoundingSizeEditor(p: Props) {
  const es = p.language === 'es';
  const local = (en: string, spanish: string) => es ? spanish : en;
  const Icon = icons[p.active];
  const options: { value: SizeSelection; title: string; range: string; hint?: string; image?: string }[] = p.active === 'cleaning'
    ? [...CLEANING_BANDS.map(band => ({ value: band.size, title: es ? band.name.replace('Size', 'Tamaño').replace('Estate', 'Residencia') : band.name, range: es ? band.range.replace('Up to', 'Hasta').replace('sq ft', 'pies²') : band.range, hint: es ? band.hint.replace('Usually', 'Generalmente').replace('bedrooms', 'habitaciones') : band.hint, image: art('house', band.size) })), { value: 'quote', title: local('Over 7,000 sq ft', 'Más de 7,000 pies²'), range: local("Let's get a custom quote", 'Solicitemos una cotización personalizada'), image: art('house', 6) }]
    : p.active === 'lawn'
      ? [...LAWN_BANDS.map((band, i) => ({ value: band.size, title: es ? ['Pequeño', 'Estándar', 'Grande'][i] : band.name, range: i === 0 ? local(`Up to ${band.maxSqFt.toLocaleString('en-US')} sq ft of grass`, `Hasta ${band.maxSqFt.toLocaleString('en-US')} pies² de césped`) : `${LAWN_BANDS[i - 1]?.maxSqFt.toLocaleString('en-US')}–${band.maxSqFt.toLocaleString('en-US')} ${local('sq ft', 'pies²')}`, image: art('lawn', band.size) })), { value: 'quote', title: local('Over 12,000 sq ft', 'Más de 12,000 pies²'), range: local("Let's get a custom quote", 'Solicitemos una cotización personalizada'), image: art('lawn', 4) }]
      : [1, 2, 3].map((n) => ({ value: n as 1 | 2 | 3, title: local(['Sedan', 'SUV', 'Truck / 3-row / Van'][n - 1], ['Sedán', 'SUV', 'Camioneta / 3 filas / Van'][n - 1]), range: '', image: art('car', n) }));
  const details = { 'data-service': p.active, 'data-size': p.size ?? '', 'data-frequency': p.active === 'detailing' ? 'none' : p.cadence ?? '' };
  return <div className="founding-size-editor" {...details}>
    <div className="founding-editor-chips" aria-label={local('Selected services', 'Servicios seleccionados')}>
      {p.services.map(service => {
        const ServiceIcon = icons[service];
        const frequency = p.frequencyFor(service);
        return <Button key={service} variant="ghost" type="button" className="founding-editor-chip" aria-pressed={p.active === service} data-service={service} data-size={p.sizeFor(service) ?? ''} data-frequency={service === 'detailing' ? 'none' : frequency ?? ''} data-track={`Edit ${names[service][0]}`} onClick={() => p.onService(service)}>
          <ServiceIcon aria-hidden="true" /><span><strong>{names[service][es ? 1 : 0]}</strong><small>{service === 'detailing' ? local('Shine Complete', 'Shine Complete') : frequency ? cadenceNames[frequency][es ? 1 : 0] : local('Choose frequency', 'Elige la frecuencia')}</small></span><Check className="founding-chip-check" aria-hidden="true" />
        </Button>;
      })}
    </div>
    <fieldset className="founding-editor-section" key={p.active}>
      <legend className="founding-editor-heading"><Icon aria-hidden="true" />{p.active === 'cleaning' ? local('How big is your home?', '¿Qué tamaño tiene tu casa?') : p.active === 'lawn' ? local('How big is your yard?', '¿Qué tamaño tiene tu jardín?') : local('What do you drive?', '¿Qué vehículo tienes?')}</legend>
      <div className="founding-size-grid" role="radiogroup" aria-label={local('Size', 'Tamaño')}>
        {options.map(option => <Button key={option.value} type="button" variant="ghost" role="radio" aria-checked={p.size === option.value} className="founding-size-option" data-track={option.title} data-size={option.value} onClick={() => p.onSize(option.value)}>
          <img src={option.image} alt="" width={360} height={240} loading="lazy" decoding="async" />
          <span className="founding-size-radio" aria-hidden="true">{p.size === option.value && <Check />}</span>
          <strong>{option.title}</strong>{option.range && <span className="founding-size-range">{option.range}</span>}{option.hint && <span className="founding-size-hint">{option.hint}</span>}
        </Button>)}
      </div>
      {p.active === 'lawn' && <><p className="founding-editor-note">{local('We confirm from aerial imagery.', 'Lo confirmamos con imágenes aéreas.')}</p><p className="founding-editor-note">{p.t(LAWN_GRASS_ONLY_NOTE)}</p></>}
    </fieldset>
    {p.active === 'cleaning' && <section className="founding-editor-section" aria-labelledby="founding-bathrooms-heading">
      <h3 id="founding-bathrooms-heading" className="founding-editor-heading"><Bath aria-hidden="true" />{local('Bathrooms', 'Baños')}</h3>
      <div className="founding-editor-segments founding-bathroom-segments" role="radiogroup" aria-label={local('Bathrooms', 'Baños')}>
        {bathroomOptions.map(value => <Button key={value} type="button" variant="ghost" role="radio" aria-checked={p.bathrooms === value} data-track={`Bathrooms ${value}`} className="founding-frequency-option" onClick={() => p.onBathrooms(value)}>{value === '7' ? '7+' : value}{p.bathrooms === value && <span className="founding-pill-check"><Check /></span>}</Button>)}
      </div>
      <p className="founding-editor-note">{local('More bathrooms than your size allows moves your home up one size.', 'Más baños de los permitidos suben tu casa un tamaño.')}</p>
    </section>}
    <section className="founding-editor-section" aria-labelledby="founding-frequency-heading">
      <h3 id="founding-frequency-heading" className="founding-editor-heading"><CalendarDays aria-hidden="true" />{local('How often?', '¿Con qué frecuencia?')}</h3>
      {p.active === 'detailing' ? <div className="founding-car-inclusion"><Check aria-hidden="true" /><span>{local('3 washes a month + 2 full details a year', '3 lavados al mes + 2 detalles completos al año')}</span></div>
        : <div className="founding-editor-segments" role="radiogroup" aria-label={local('Frequency', 'Frecuencia')}>
          {(['weekly', 'biweekly', 'monthly'] as const).map(cadence => <Button key={cadence} variant="ghost" type="button" role="radio" aria-checked={p.cadence === cadence} data-track={cadenceNames[cadence][es ? 1 : 0]} data-frequency={cadence} className="founding-frequency-option" onClick={() => p.onCadence(cadence)}>{cadenceNames[cadence][es ? 1 : 0]}{p.cadence === cadence && <span className="founding-pill-check"><Check /></span>}</Button>)}
        </div>}
    </section>
    <Button type="button" variant="ghost" className="founding-editor-continue" disabled={!sizeEditorReady(p.active, p.size, p.cadence, p.bathrooms)} onClick={p.onContinue}>{local('Continue', 'Continuar')}<ArrowRight aria-hidden="true" /></Button>
    <Button type="button" variant="link" className="founding-back" onClick={p.onBack}>← {local('Back', 'Atrás')}</Button>
  </div>;
}