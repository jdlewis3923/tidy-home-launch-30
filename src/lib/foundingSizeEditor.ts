import type { CanonService, CanonCadence, SizeSelection } from './pricing-canon';

/** Presentation-only completion; canonical quote math remains in the Founding wizard. */
export function sizeEditorReady(service: CanonService, size: SizeSelection | null, cadence: CanonCadence | null, bathrooms: string) {
  if (size === null) return false;
  if (service === 'detailing') return true;
  if (size === 'quote') return true;
  return cadence !== null && (service !== 'cleaning' || bathrooms !== '');
}

export function nextSizeEditor(services: CanonService[], completed: CanonService[], current: CanonService): CanonService | null {
  return services.find(service => service !== current && !completed.includes(service)) ?? null;
}