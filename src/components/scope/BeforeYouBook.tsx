import "@/styles/route-surfaces.css";
import { useEffect, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConsentCheckbox } from './ConsentCheckbox';
import { bookingTermsWording } from '@/lib/booking-consent';
import { Switch } from '@/components/ui/switch';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAddonCatalog } from '@/hooks/useAddonCatalog';
import { addonQuote } from '@/lib/deep-clean';
import { DEEP_CLEAN_INCLUDES, toggleAddonSelection } from '@/lib/addon-overlap';
import { checkboxText, GROUP_NAME, GROUP_SCOPES, SCOPE_TITLE, txt, useServiceScope, type ScopeGroup } from '@/lib/serviceScope';

export interface ReviewProps {
  groups: ScopeGroup[]; checked: Partial<Record<ScopeGroup, boolean>>;
  onChange: (next: Partial<Record<ScopeGroup, boolean>>) => void;
  cleaningSize?: number | null; selectedAddons?: string[];
  onAddonsChange?: (keys: string[]) => void;
  /** One agreement sentence covering every listed service (no per-service checkbox). */
  single?: string;
  /** With `single`: only the agreement shows; an inline "view" opens the per-service lists. Same records, same gate. */
  collapsed?: boolean;
}
function ReviewCard({ group, checked, onCheck, cleaningSize, selectedAddons = [], onAddonsChange, single }: {
  group: ScopeGroup; checked: boolean; onCheck: (v: boolean) => void;
  cleaningSize?: number | null; selectedAddons?: string[]; onAddonsChange?: (keys: string[]) => void; single?: string;
}) {
  const { language, t } = useLanguage(); const es = language === 'es';
  const scope = useServiceScope(); const catalog = useAddonCatalog();
  const scopes = GROUP_SCOPES[group].filter(s => s !== 'cleaning_deep_clean');
  const rows = (scope.data ?? []).filter(r => scopes.some(s => s === r.service));
  const name = GROUP_NAME[group][es ? 1 : 0];
  const service = group === 'cleaning' ? 'cleaning' : group === 'lawn' ? 'lawn' : 'detail';
  const addons = (catalog.data ?? []).filter(a => a.services.includes(service))
    .map(a => ({ a, q: addonQuote(a, cleaningSize ?? null) })).filter(x => x.q);
  const deep = addons.find(x => x.a.addon_key === 'deep_clean');
  const deepRows = (scope.data ?? []).filter(r => r.addon_key === 'deep_clean' && r.active);
  const toggle = (key: string) => onAddonsChange?.(toggleAddonSelection(selectedAddons, key));
  const coveredByDeep = (key: string) => selectedAddons.includes('deep_clean') && (DEEP_CLEAN_INCLUDES as readonly string[]).includes(key);
  return <article className="rounded-lg border border-border bg-card p-4">
    <h3 className="mb-3 text-lg font-bold text-foreground">{name}</h3>
    {!scope.isError && rows.length > 0 && <ul className="space-y-1.5">{rows.filter(r => r.section === 'included').slice(0, 3).map(r => <li key={r.id} className="flex gap-2 text-sm text-foreground"><Check className="mt-1 h-4 w-4 shrink-0 text-success" />{txt(r, language).split(', ')[0]}</li>)}</ul>}
    <details className="mt-3 group">
      <summary className="cursor-pointer text-sm font-semibold text-primary underline">{es ? 'Ver todo lo incluido y no incluido' : 'See everything included and not included'}</summary>
    <div className="mt-3 space-y-5">
      {scope.isError ? <p role="alert" className="text-destructive">{es ? 'No se pudo cargar el alcance.' : 'Could not load what is included.'}</p> : !rows.length ? <p>{es ? 'Cargando…' : 'Loading…'}</p> : <>
        {(['included', 'not_included'] as const).map(section => <section key={section} className="space-y-2">
          <h4 className="font-semibold text-foreground">{section === 'included' ? es ? 'Cada visita incluye' : 'Every visit includes' : es ? 'No incluido' : 'Not included'}</h4>
          {scopes.map(service => <div key={service} className="space-y-2">
          {scopes.length > 1 && <h5 className="font-semibold">{SCOPE_TITLE[service][es ? 1 : 0]}</h5>}
          <ul className="space-y-2">{rows.filter(r => r.section === section && r.service === service).map(r => <li key={r.id} className="flex gap-2 text-sm text-foreground">
            {section === 'included' ? <Check className="mt-1 h-4 w-4 shrink-0 text-success" /> : <X className="mt-1 h-4 w-4 shrink-0 text-destructive" />}{txt(r, language)}
          </li>)}</ul></div>)}
        </section>)}
        {group === 'cleaning' && <aside className="space-y-3 border-l-4 border-primary bg-primary/5 p-3 text-sm text-foreground">
          <p>{es ? 'Tu plan es una limpieza de todo el hogar que lo mantiene limpio, visita tras visita. La limpieza profunda añade más tiempo para la acumulación y los detalles intensivos.' : 'Your plan is a whole-home cleaning that keeps your home clean, visit after visit. Deep cleaning adds extra time for buildup and intensive details.'}</p>
          <p>{deep?.q ? es ? `¿Quieres una? Añade una Limpieza profunda completa ($${deep.q.cents / 100} para tu hogar, incluye el interior del horno y del refrigerador) a cualquier visita:` : `Want one? Add a Full Deep Clean ($${deep.q.cents / 100} for your home, including inside the oven and fridge) to any visit:` : es ? 'La Limpieza profunda se cotiza según el tamaño verificado de tu hogar.' : 'Deep Clean is quoted for your verified home size.'} {deepRows.map(r => txt(r, language)).join(' · ')}.</p>
          <p>{es ? 'Las membresías semanales incluyen la Mejora trimestral a limpieza profunda: una visita regular cada trimestre se convierte en una limpieza más profunda, sin costo adicional. El interior del horno y del refrigerador siguen siendo adicionales.' : 'Weekly memberships include the Quarterly Deep-Clean Upgrade: one regular visit each quarter becomes a deeper clean, at no additional charge. Inside the oven and fridge stay add-ons.'}</p>
          {deep?.q && onAddonsChange && <label className="flex items-center justify-between gap-3">
            <span>{es ? `Empezar con una Limpieza profunda completa en mi primera visita (+$${deep.q.cents / 100})` : `Start with a Full Deep Clean on my first visit (+$${deep.q.cents / 100})`}</span>
            <Switch checked={selectedAddons.includes('deep_clean')} onCheckedChange={() => toggle('deep_clean')} />
          </label>}
        </aside>}
        {onAddonsChange && <section className="space-y-2"><h4 className="font-semibold">{es ? 'Servicios adicionales' : 'Add-ons'}</h4>
          {addons.map(({ a, q }) => <div key={a.addon_key} className="flex items-center justify-between gap-3 border-b border-border py-2 text-sm">
            <span>{es ? a.display_name_es ?? t(a.display_name) : a.display_name} · ${((q?.cents ?? 0) / 100).toFixed(2)}</span>
            {coveredByDeep(a.addon_key) ? <span className="text-xs font-semibold text-muted-foreground">{es ? 'Incluido en tu Limpieza profunda completa' : 'Included in your Full Deep Clean'}</span>
              : <Button size="sm" variant={selectedAddons.includes(a.addon_key) ? 'secondary' : 'outline'} onClick={() => toggle(a.addon_key)}><Plus className="mr-1 h-3 w-3" />{selectedAddons.includes(a.addon_key) ? es ? 'Añadido' : 'Added' : es ? 'Añadir' : 'Add'}</Button>}
          </div>)}
        </section>}
      </>}
    </div>
    </details>
    {!single && <div className="mt-4"><ConsentCheckbox disabled={scope.isError} checked={checked} onCheckedChange={onCheck}>{checkboxText(group, language)}</ConsentCheckbox></div>}
  </article>;
}
export default function BeforeYouBook({ groups, checked, onChange, ...props }: ReviewProps) {
  const { language } = useLanguage(); const es = language === 'es'; const [terms, setTerms] = useState(false);
  const fold = !!(props.collapsed && props.single); const [view, setView] = useState(false);
  const [serviceChecks, setServiceChecks] = useState<Partial<Record<ScopeGroup, boolean>>>({});
  const groupKey = groups.join(',');
  useEffect(() => { setTerms(false); setServiceChecks({}); onChange({}); }, [groupKey]);
  const commit = (next: Partial<Record<ScopeGroup, boolean>>, agreed: boolean) => onChange(Object.fromEntries(groups.map(g => [g, agreed && next[g] === true])));
  return <section className="space-y-4" data-before-you-book>
    {!fold && <h2 className="text-xl font-bold text-foreground">{es ? 'Antes de reservar' : 'Before you book'}</h2>}
    {(!fold || view) && groups.map(g => <ReviewCard key={g} group={g} checked={serviceChecks[g] === true} onCheck={v => { const next = { ...serviceChecks, [g]: v }; setServiceChecks(next); commit(next, terms); }} {...props} />)}
    {props.single && <div data-testid="scope-agree-all"><ConsentCheckbox checked={groups.length > 0 && groups.every(g => serviceChecks[g] === true)} onCheckedChange={v => { const next = Object.fromEntries(groups.map(g => [g, v])); setServiceChecks(next); commit(next, terms); }}>{props.single}</ConsentCheckbox>{fold && <button type="button" className="scope-view-toggle" data-testid="scope-view-toggle" aria-expanded={view} onClick={() => setView(v => !v)}>{view ? (es ? 'Ocultar lo que incluye' : "Hide what's included") : (es ? 'Ver lo que incluye' : "View what's included")}</button>}</div>}
    <ConsentCheckbox checked={terms} onCheckedChange={v => { setTerms(v); commit(serviceChecks, v); }}>{bookingTermsWording(language)}</ConsentCheckbox>
    <p className="checkout-legal flex flex-wrap gap-4 text-sm"><a href="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline">{es ? 'Términos de Servicio' : 'Terms of Service'}</a><a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline">{es ? 'Política de Privacidad' : 'Privacy Policy'}</a></p>
  </section>;
}