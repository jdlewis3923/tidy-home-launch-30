export const HOME_PHOTO_LIMIT = 6;
export type HomeProfile = { offLimits?: string; presentation?: string; surfaces?: string; products?: string; ownProducts?: boolean; notes?: string; photos?: string[]; gateAccess?: string; pets?: string; sprinklers?: string; lawnAvoid?: string; parking?: string; utilities?: string };
export const HOME_PROFILE_FIELDS = [
  ['offLimits', 'Off-limits rooms', 'Habitaciones restringidas'],
  ['presentation', 'Beds, pillows and towels', 'Camas, almohadas y toallas'],
  ['surfaces', 'Marble, stone, hardwood or other surfaces', 'Mármol, piedra, madera u otras superficies'],
  ['products', 'Products to use or avoid', 'Productos para usar o evitar'],
  ['notes', 'Notes', 'Notas'],
] as const;
const LAWN_PROFILE_FIELDS = [
  ['gateAccess', 'Gate and yard access', 'Acceso al portón y al jardín'],
  ['pets', 'Pets in the yard', 'Mascotas en el jardín'],
  ['sprinklers', 'Sprinklers and irrigation', 'Aspersores y riego'],
  ['lawnAvoid', 'Areas to avoid', 'Áreas que se deben evitar'],
] as const;
const CAR_PROFILE_FIELDS = [
  ['parking', 'Parking spot', 'Lugar de estacionamiento'],
  ['utilities', 'Water and power access', 'Acceso al agua y a la electricidad'],
] as const;
export function homeProfileFields(services: readonly string[]) {
  return [...(services.includes('cleaning') ? HOME_PROFILE_FIELDS : []),
    ...(services.includes('lawn') ? LAWN_PROFILE_FIELDS : []),
    ...(services.some(s => ['detailing', 'car_wash', 'car'].includes(s)) ? CAR_PROFILE_FIELDS : [])];
}
export function homeProfileCanAddPhotos(current: number, added: number) { return current + added <= HOME_PHOTO_LIMIT; }
export function estateFirstVisitCost(size: number) { return size === 4 ? 85 : size === 5 ? 119 : 0; }