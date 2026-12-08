import { ORIENTATION_COPY, type OrientationBlock, type OrientationSectionId } from './orientation';
import type { ScopeRow, ScopeService } from './serviceScope';
import { addonQuote, isSizedAddon, type CatalogAddon } from './deep-clean';

type Lang = 0 | 1;
type Page = { title: [string, string]; tiles: [string[], string[]] };
const money = (cents: number) => `$${Number.isInteger(cents / 100) ? cents / 100 : (cents / 100).toFixed(2)}`;
const clean = (s: string) => s.trim().replace(/\.$/, '');
/** One tile per sentence: each group ends with a single period and holds no sentence break inside. */
const sentence = (s: string) => `${clean(s).replace(/([.!?])\s+/g, '; ')}.`;
const chunk = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));
const text = (row: ScopeRow, lang: Lang) => clean(lang ? row.text_es : row.text_en);
const group = (rows: ScopeRow[], size: number, lang: Lang, prefix = '') => chunk(rows, size).map(part => sentence(prefix + part.map(r => text(r, lang)).join('; ')));
const both = (make: (lang: Lang) => string[]): [string[], string[]] => [make(0), make(1)];

/** Pro pay for a scope add-on line; sized add-ons list Size 1 / 2 / 3 / Estate / Estate Plus. Empty until pay is loaded. */
function payFor(row: ScopeRow, catalog: CatalogAddon[], lang: Lang) {
  const addon = catalog.find(a => a.addon_key === row.addon_key);
  if (!addon || !(addon.pro_pay_pct > 0)) return '';
  const pays = (isSizedAddon(addon) ? [1, 2, 3, 4, 5] : [null]).map(size => addonQuote(addon, size)?.payCents).filter((n): n is number => !!n);
  return pays.length ? ` → Pro ${pays.map(money).join(' / ')}` : '';
}

function cleaningPages(rows: ScopeRow[], catalog: CatalogAddon[]): Page[] {
  const of = (service: ScopeService, section: string) => rows.filter(r => r.active && r.service === service && r.section === section).sort((a, b) => a.sort_order - b.sort_order);
  const quarterly = of('cleaning_deep_clean', 'included').filter(r => !/everything in the standard visit/i.test(r.text_en));
  const addons = of('cleaning', 'add_on');
  const deepRows = addons.filter(r => r.addon_key === 'deep_clean');
  const deep = catalog.find(a => a.addon_key === 'deep_clean');
  const deepPay = deep && deep.pro_pay_pct > 0 ? [1, 2, 3, 4, 5].map(size => money(addonQuote(deep, size)?.payCents ?? 0)).join(' / ') : '';
  const anyPay = catalog.some(a => a.pro_pay_pct > 0);
  const minutes = deep && deepPay ? [1, 5].map(size => addonQuote(deep, size)?.minutes ?? 0) : [];
  const time = minutes.length && minutes[0] ? `; +${minutes[0]}${minutes[1] !== minutes[0] ? `–${minutes[1]}` : ''} min` : '';
  return [
    { title: ['Cleaning scope: Included', 'Limpieza: incluido'], tiles: both(lang => [
      ...of('cleaning', 'included').map(r => sentence(text(r, lang))),
      ...(quarterly.length ? [sentence(`${lang ? 'Planes semanales, cada 13 semanas' : 'Weekly plans, every 13th week'}: ${quarterly.map(r => text(r, lang)).join('; ')}`)] : []),
    ]) },
    { title: ['Cleaning scope: Not included', 'Limpieza: no incluido'], tiles: both(lang => group(of('cleaning', 'not_included'), 2, lang)) },
    { title: ['Cleaning scope: Add-ons and Pro pay', 'Limpieza: adicionales y pago al Pro'], tiles: both(lang => [
      ...chunk(addons.filter(r => r.addon_key !== 'deep_clean'), 3).map(part => sentence(part.map(r => text(r, lang) + payFor(r, catalog, lang)).join('; '))),
      ...(deepRows.length ? [sentence(`Deep Clean${lang ? ' (Limpieza profunda)' : ''}: ${deepRows.map(r => text(r, lang)).join(', ')}${deepPay ? ` → Pro ${deepPay}${lang ? ' por equipo' : ' per team'}` : ''}${time}; ${lang ? 'una foto final por cada trabajo; nunca es regalo' : 'one after-photo per item; never a gift'}${anyPay ? (lang ? '; los montos por tamaño van Tamaño 1 / 2 / 3 / Estate / Estate Plus' : '; amounts by size run Size 1 / 2 / 3 / Estate / Estate Plus') : ''}`)] : []),
    ]) },
    { title: ['Cleaning scope: Customer must', 'Limpieza: lo que hace el cliente'], tiles: both(lang => of('cleaning', 'customer_must').map(r => sentence(text(r, lang)))) },
  ].filter(page => page.tiles[0].length) as Page[];
}

function lawnPages(rows: ScopeRow[], catalog: CatalogAddon[]): Page[] {
  const of = (section: string) => rows.filter(r => r.active && r.service === 'lawn' && r.section === section).sort((a, b) => a.sort_order - b.sort_order);
  const must = of('customer_must');
  return [
    { title: ['Lawn scope: Included and not included', 'Grama: incluido y no incluido'], tiles: both(lang => [
      ...group(of('included'), 3, lang, lang ? 'Incluido: ' : 'Included: '), ...group(of('not_included'), 3, lang, lang ? 'No incluido: ' : 'Not included: '),
    ]) },
    { title: ['Lawn scope: Add-ons and Pro pay', 'Grama: adicionales y pago al Pro'], tiles: both(lang => [
      ...chunk(of('add_on'), 3).map(part => sentence(part.map(r => text(r, lang) + payFor(r, catalog, lang)).join('; '))),
      ...(must.length ? [sentence(`${lang ? 'El cliente debe' : 'Customer must'}: ${must.map(r => text(r, lang)).join('; ')}`)] : []),
      ...of('notice').map(r => sentence(text(r, lang))),
    ]) },
  ].filter(page => page.tiles[0].length) as Page[];
}

/** Legacy page-per-chunk layout, kept only for Car Care while it sits behind carCareLive. */
function carPages(block: OrientationBlock, rows: ScopeRow[]): OrientationBlock[] {
  const titles: Partial<Record<ScopeService, [string, string]>> = { car_wash: ['Maintenance wash', 'Lavado de mantenimiento'], car_detail: ['Full detail — everything in the wash, plus', 'Detallado completo — todo lo del lavado, más'] };
  const labels: Record<string, [string, string]> = { included: ['Included', 'Incluido'], not_included: ['Not included', 'No incluido'], customer_must: ['Before the visit', 'Antes de la visita'], notice: ['Notice', 'Aviso'], add_on: ['Paid add-ons', 'Adicionales de pago'] };
  const result: OrientationBlock[] = [];
  for (const service of ['car_wash', 'car_detail'] as ScopeService[]) {
    const active = rows.filter(row => row.active && row.service === service).sort((a, b) => a.sort_order - b.sort_order);
    for (const section of Object.keys(labels)) {
      const selected = active.filter(row => row.section === section);
      for (let i = 0; i < selected.length; i += 3) {
        const part = selected.slice(i, i + 3);
        result.push({ service: block.service, title: `${titles[service]![0]}: ${labels[section][0]} ${i / 3 + 1}`, esTitle: `${titles[service]![1]}: ${labels[section][1]} ${i / 3 + 1}`, body: part.map(r => r.text_en).join('\n'), es: part.map(r => r.text_es).join('\n') });
      }
    }
  }
  return result;
}

/**
 * Active service_scope supplies the words. Cleaning condenses to at most four pages
 * (Included, Not included, Add-ons and Pro pay, Customer must) and lawn to two.
 */
export function orientationCopyWithScope(rows: ScopeRow[], catalog: CatalogAddon[] = []): Record<OrientationSectionId, OrientationBlock[]> {
  const copy = { ...ORIENTATION_COPY };
  copy['on-the-job'] = ORIENTATION_COPY['on-the-job'].flatMap(block => {
    if (block.title === 'Car care scope') return carPages(block, rows);
    const pages = block.title === 'Cleaning scope' ? cleaningPages(rows, catalog) : block.title === 'Lawn scope' ? lawnPages(rows, catalog) : null;
    if (!pages) return [block];
    return pages.map(page => ({ service: block.service, title: page.title[0], esTitle: page.title[1], body: page.tiles[0].join(' '), es: page.tiles[1].join(' ') }));
  });
  return copy;
}
