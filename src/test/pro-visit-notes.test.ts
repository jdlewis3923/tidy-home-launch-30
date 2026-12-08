import { describe, expect, it } from 'vitest';
import { checklistSeed } from '../../supabase/functions/_shared/pro-checklist-seed';
import { renderShiftNotes, scopeCoverageGaps, type ShiftNotesModel } from '../../supabase/functions/_shared/pro-visit-notes';
import scopeRows from './fixtures/service-scope-2026-12-08.json';

const base: ShiftNotesModel = {
  serviceLine: 'cleaning', visitKind: 'standard', sizeTier: 2, cadence: 'biweekly',
  startAt: '2026-12-08T14:00:00Z', windowLabel: '9 AM – 12 PM', memberName: 'QA B.', visitId: 'QA-VISIT-123',
  address: '9999 SW Test Ln, Miami, FL 33156', assigned: true, gateCode: 'TEST-1234',
  details: [{ en: 'Pets: TEST dog crated', es: 'Mascotas: perro TEST en jaula' }],
  reportNotes: [{ date: '2026-12-01', note: 'TEST use side door' }],
  redoHistory: [{ date: '2026-12-02', note: 'TEST bathroom mirror' }],
  addons: [{ addon_key: 'inside_oven_clean', addon_name: 'Inside Oven Clean', addon_name_es: 'Limpieza interior del horno', is_free: true }],
  deepCleanDue: false,
  checklist: checklistSeed,
};

describe('Connecteam shift notes', () => {
  it('releases entry codes only on an assigned shift', () => {
    expect(renderShiftNotes(base, 'en').text).toContain('Gate code: TEST-1234');
    const open = renderShiftNotes({ ...base, assigned: false }, 'en').text;
    expect(open).toContain('Entry details released when assigned');
    expect(open).not.toContain('TEST-1234');
  });

  it('includes only the booked add-on and marks a free gift', () => {
    const text = renderShiftNotes(base, 'en').text;
    expect(text).toContain('Inside Oven Clean · GIFT [PHOTO]');
    expect(text).not.toContain('Inside Fridge Clean');
    expect(text).toContain('TEST use side door');
    expect(text).toContain('TEST bathroom mirror');
  });

  it('renders the full checklist in natural Spanish', () => {
    const text = renderShiftNotes(base, 'es').text;
    expect(text).toContain('LISTA DE TRABAJO');
    expect(text).toContain('Limpieza interior del horno · REGALO [FOTO]');
    expect(text).toContain('Mascotas: perro TEST en jaula');
    expect(text).toContain('Notas para la próxima visita');
  });

  it('keeps arrival first, booked add-ons after service work, and finish last even when database rows arrive shuffled', () => {
    const text = renderShiftNotes({ ...base, checklist: [...checklistSeed].reverse() }, 'en').text;
    expect(text.indexOf('Arrive')).toBeLessThan(text.indexOf('Kitchen'));
    expect(text.indexOf('Cleaning finish')).toBeLessThan(text.indexOf('BOOKED ADD-ONS'));
    expect(text.indexOf('BOOKED ADD-ONS')).toBeLessThan(text.lastIndexOf('Finish'));
  });

  it('translates section headings as well as item text', () => {
    const text = renderShiftNotes(base, 'es').text;
    expect(text).toContain('COCINA');
    expect(text).toContain('BAÑOS (CADA UNO)');
    expect(text).toContain('FINAL DE LA LIMPIEZA');
  });

  it('adds detail work only to a full-detail visit', () => {
    const wash = renderShiftNotes({ ...base, serviceLine: 'detailing', addons: [] }, 'en').text;
    const detail = renderShiftNotes({ ...base, serviceLine: 'detailing', visitKind: 'full_detail', addons: [] }, 'en').text;
    expect(wash).not.toContain('Spray wax');
    expect(detail).toContain('Spray wax');
  });
});

describe('scope coverage flags', () => {
  it('flags a customer inclusion with no operational checklist coverage', () => {
    const gaps = scopeCoverageGaps([{ id: 'missing', service: 'lawn', section: 'included', text_en: 'Aerate every turf blade with a proprietary quantum rake', active: true }], checklistSeed);
    expect(gaps.map((gap) => gap.id)).toEqual(['missing']);
  });

  it('does not flag not-included lines', () => {
    expect(scopeCoverageGaps([{ id: 'excluded', service: 'lawn', section: 'not_included', text_en: 'Tree removal', active: true }], checklistSeed)).toEqual([]);
  });

  it('reviews the authoritative fixture without missing current included work', () => {
    expect(scopeCoverageGaps(scopeRows as never, checklistSeed)).toEqual([]);
  });
});
