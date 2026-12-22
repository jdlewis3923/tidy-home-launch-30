export type ProLanguage = 'en' | 'es';

export interface ProChecklistItem {
  id?: string;
  service: string;
  section: string;
  sort_order: number;
  title_en: string;
  howto_en: string;
  title_es: string;
  howto_es: string;
  photo_required: boolean;
  active: boolean;
}

export interface VisitAddonNote {
  addon_key: string;
  addon_name: string;
  addon_name_es?: string | null;
  is_free: boolean;
}

export interface VisitNoteHistory {
  date: string;
  note: string;
}

export interface ShiftNotesModel {
  serviceLine: 'cleaning' | 'lawn' | 'detailing';
  visitKind: string;
  sizeTier: number;
  cadence?: string | null;
  startAt: string;
  windowLabel: string;
  memberName: string;
  visitId: string;
  address: string;
  assigned: boolean;
  gateCode?: string | null;
  details: Array<{ en: string; es: string }>;
  reportNotes: VisitNoteHistory[];
  redoHistory: VisitNoteHistory[];
  addons: VisitAddonNote[];
  deepCleanDue: boolean;
  checklist: ProChecklistItem[];
}

const LABELS = {
  en: {
    cleaning: 'House Cleaning', lawn: 'Lawn Care', detailing: 'Car Care',
    homeProfile: 'HOME PROFILE', checklist: 'CHECKLIST', arrive: 'ARRIVE', finish: 'FINISH',
    addons: 'BOOKED ADD-ONS', gift: 'GIFT', photo: 'PHOTO', notes: 'NOTES FROM LAST VISITS',
    redo: '48-HOUR FIX / REDO HISTORY', out: 'OUT OF SCOPE',
    outText: 'Only the work listed here. Photograph and report any extra request before doing it.',
    report: 'Submit the Visit Report before leaving. Notes for next visit and Issue found are required.',
    released: 'Entry details released when assigned', member: 'Member', deep: 'Quarterly Deep Clean due',
  },
  es: {
    cleaning: 'Limpieza del hogar', lawn: 'Cuidado de la grama', detailing: 'Cuidado del carro',
    homeProfile: 'PERFIL DEL HOGAR', checklist: 'LISTA DE TRABAJO', arrive: 'LLEGADA', finish: 'FINAL',
    addons: 'ADICIONALES RESERVADOS', gift: 'REGALO', photo: 'FOTO', notes: 'NOTAS DE VISITAS ANTERIORES',
    redo: 'HISTORIAL DE CORRECCIONES / 48 HORAS', out: 'FUERA DEL ALCANCE',
    outText: 'Solo el trabajo indicado aquí. Fotografíe y reporte cualquier solicitud adicional antes de hacerla.',
    report: 'Envíe el Reporte de Visita antes de irse. Notas para la próxima visita y Problema encontrado son obligatorios.',
    released: 'Los detalles de acceso se muestran cuando se asigne el turno', member: 'Miembro', deep: 'Limpieza profunda trimestral pendiente',
  },
} as const;

function sizeLabel(model: ShiftNotesModel, lang: ProLanguage): string {
  if (model.serviceLine === 'cleaning') {
    if (model.sizeTier === 4) return 'Estate';
    if (model.sizeTier === 5) return 'Estate Plus';
    return lang === 'es' ? `Tamaño ${model.sizeTier}` : `Size ${model.sizeTier}`;
  }
  if (model.serviceLine === 'lawn') return [lang === 'es' ? 'Pequeño' : 'Small', lang === 'es' ? 'Estándar' : 'Standard', lang === 'es' ? 'Grande' : 'Large'][Math.min(Math.max(model.sizeTier, 1), 3) - 1];
  return ['Sedan', 'SUV', lang === 'es' ? 'Camioneta / 3 filas / Van' : 'Truck / 3-row / Van'][Math.min(Math.max(model.sizeTier, 1), 3) - 1];
}

function cadenceLabel(cadence: string | null | undefined, lang: ProLanguage): string {
  if (cadence === 'weekly') return lang === 'es' ? 'Cada semana' : 'Every week';
  if (cadence === 'biweekly') return lang === 'es' ? 'Cada 2 semanas' : 'Every 2 weeks';
  if (cadence === 'monthly') return lang === 'es' ? 'Cada mes' : 'Every month';
  return '';
}

function serviceChecklist(model: ShiftNotesModel): ProChecklistItem[] {
  const primary = model.serviceLine === 'cleaning' ? 'cleaning' : model.serviceLine === 'lawn' ? 'lawn' : 'car_wash';
  const services = ['arrive', primary];
  if (model.serviceLine === 'detailing' && model.visitKind === 'full_detail') services.push('car_detail');
  if (model.deepCleanDue) services.push('cleaning_deep');
  for (const addon of model.addons) services.push(`addon:${addon.addon_key}`);
  services.push('finish');
  return services.flatMap((service) => model.checklist.filter((item) => item.active && item.service === service));
}

function groupItems(items: ProChecklistItem[]): Array<[string, ProChecklistItem[]]> {
  const groups = new Map<string, ProChecklistItem[]>();
  for (const item of items) {
    const group = groups.get(item.section) ?? [];
    group.push(item);
    groups.set(item.section, group);
  }
  for (const group of groups.values()) group.sort((a, b) => a.sort_order - b.sort_order);
  return [...groups.entries()];
}

function sectionLabel(section: string, lang: ProLanguage): string {
  if (lang === 'en') return section;
  return ({
    'Arrive': 'LLEGADA', 'Kitchen': 'COCINA', 'Bathrooms (each)': 'BAÑOS (CADA UNO)', 'Every room': 'TODAS LAS HABITACIONES',
    'Cleaning finish': 'FINAL DE LA LIMPIEZA', 'Quarterly Deep Clean': 'LIMPIEZA PROFUNDA TRIMESTRAL',
    'Lawn care': 'CUIDADO DE LA GRAMA', 'Wash arrival': 'LLEGADA PARA EL LAVADO', 'Exterior': 'EXTERIOR',
    'Interior clean': 'LIMPIEZA INTERIOR', 'Wash finish': 'FINAL DEL LAVADO', 'Full detail': 'DETALLADO COMPLETO', 'Finish': 'FINAL',
  } as Record<string, string>)[section] ?? section;
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
}

export function renderShiftNotes(model: ShiftNotesModel, language: ProLanguage): { text: string; html: string } {
  const es = language === 'es';
  const L = LABELS[language];
  const service = L[model.serviceLine];
  const cadence = cadenceLabel(model.cadence, language);
  const date = new Intl.DateTimeFormat(es ? 'es-US' : 'en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(model.startAt));
  const lines: string[] = [
    `${service} · ${sizeLabel(model, language)}${cadence ? ` · ${cadence}` : ''}`,
    `${date} · ${model.windowLabel}`,
    `${L.member}: ${model.memberName}`,
    `${es ? 'ID de visita' : 'Visit ID'}: ${model.visitId}`,
    model.address,
  ];
  if (model.deepCleanDue) lines.push(L.deep);
  lines.push('', L.homeProfile);
  for (const detail of model.details) {
    const value = es ? detail.es : detail.en;
    if (value.trim()) lines.push(`• ${value}`);
  }
  if (model.assigned && model.gateCode) lines.push(`• ${es ? 'Código de acceso' : 'Gate code'}: ${model.gateCode}`);
  if (!model.assigned) lines.push(`• ${L.released}`);
  if (model.reportNotes.length) {
    lines.push('', L.notes);
    for (const entry of model.reportNotes) lines.push(`• ${entry.date}: ${entry.note}`);
  }
  if (model.redoHistory.length) {
    lines.push('', L.redo);
    for (const entry of model.redoHistory) lines.push(`• ${entry.date}: ${entry.note}`);
  }
  lines.push('', L.checklist);
  const items = serviceChecklist(model);
  const addonKeys = new Set(model.addons.map((addon) => `addon:${addon.addon_key}`));
  for (const [section, sectionItems] of groupItems(items)) {
    const addonSection = sectionItems.some((item) => addonKeys.has(item.service));
    lines.push('', addonSection ? L.addons : sectionLabel(section, language));
    for (const item of sectionItems) {
      const addon = model.addons.find((entry) => `addon:${entry.addon_key}` === item.service);
      const title = addon ? (es ? addon.addon_name_es || item.title_es : addon.addon_name) : es ? item.title_es : item.title_en;
      const howto = es ? item.howto_es : item.howto_en;
      const gift = addon?.is_free ? ` · ${L.gift}` : '';
      const photo = item.photo_required ? ` [${L.photo}]` : '';
      lines.push(`□ ${title}${gift}${photo}`);
      if (howto.trim()) lines.push(`  ${howto}`);
    }
  }
  for (const addon of model.addons) {
    if (items.some((item) => item.service === `addon:${addon.addon_key}`)) continue;
    lines.push('', L.addons, `□ ${es ? addon.addon_name_es || addon.addon_name : addon.addon_name}${addon.is_free ? ` · ${L.gift}` : ''}`, `  ${es ? 'Adicional reservado; el administrador debe configurar su lista de trabajo.' : 'Booked add-on; an admin must configure its checklist.'}`);
  }
  lines.push('', `${L.out}: ${L.outText}`, '', L.report);
  const text = lines.join('\n');
  const html = text.split(/\n{2,}/).map((block) => {
    const blockLines = block.split('\n');
    const heading = blockLines.length === 1 && blockLines[0] === blockLines[0].toUpperCase();
    return `<p>${heading ? '<b>' : ''}${blockLines.map(esc).join('<br>')}${heading ? '</b>' : ''}</p>`;
  }).join('');
  return { text, html };
}

const STOP_WORDS = new Set('the a an and or of to in on for with from every all only if it its is are be been by at as out up down plus everything standard visit cleaned cleaning wiped vacuumed'.split(' '));
function tokens(value: string): Set<string> {
  return new Set((value.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((word) => word.length > 2 && !STOP_WORDS.has(word)).map((word) => word.endsWith('s') ? word.slice(0, -1) : word));
}

/** Admin-only consistency check: scope remains authoritative; this only flags missing operational coverage. */
export function scopeCoverageGaps(
  scopeRows: Array<{ id: string; service: string; section: string; text_en: string; active: boolean }>,
  checklist: ProChecklistItem[],
): Array<{ id: string; service: string; text_en: string; coverage: number }> {
  const gaps: Array<{ id: string; service: string; text_en: string; coverage: number }> = [];
  for (const row of scopeRows) {
    if (!row.active || row.section !== 'included') continue;
    if (row.service === 'cleaning_deep_clean' && /everything in the standard visit/i.test(row.text_en)) continue;
    const checklistService = row.service === 'cleaning_deep_clean' ? 'cleaning_deep' : row.service;
    const serviceText = checklist.filter((item) => item.active && item.service === checklistService).map((item) => `${item.title_en} ${item.howto_en}`).join(' ');
    const available = tokens(serviceText);
    const wanted = [...tokens(row.text_en)];
    if (!wanted.length) continue;
    const matched = wanted.filter((word) => available.has(word) || [...available].some((candidate) => candidate.startsWith(word) || word.startsWith(candidate))).length;
    const coverage = matched / wanted.length;
    if (coverage < 0.45) gaps.push({ id: row.id, service: row.service, text_en: row.text_en, coverage });
  }
  return gaps;
}
