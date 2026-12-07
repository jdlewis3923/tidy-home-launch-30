export type PhotoService = 'lawn' | 'cleaning' | 'car';
export type MemberPhotoTopic = `${'complete' | 'hero'}-${PhotoService | 'bundle'}` | `arrival-${PhotoService}` | 'planner' | 'leisure';

export function photoService(value?: string | null): PhotoService | null {
 const service = value?.toLowerCase().replace(/[ -]/g, '_');
 if (service === 'lawn' || service === 'lawn_care') return 'lawn';
 if (service === 'cleaning' || service === 'house_cleaning') return 'cleaning';
 if (['car', 'detailing', 'car_care', 'car_wash', 'auto_detailing'].includes(service ?? '')) return 'car';
 return null;
}

export function resultPhoto(services: readonly string[], placement: 'complete' | 'hero'): MemberPhotoTopic {
 const selected = [...new Set(services.map(photoService).filter((service): service is PhotoService => service !== null))];
 if (!selected.length) return 'planner';
 return `${placement}-${selected.length > 1 ? 'bundle' : selected[0]}`;
}

export function upcomingPhoto(visit?: { service?: string | null; visit_kind?: string | null; service_type?: string | null } | null): MemberPhotoTopic {
 if (!visit) return 'planner';
 const service = photoService(visit.visit_kind) ?? photoService(visit.service) ?? photoService(visit.service_type);
 return service ? `arrival-${service}` : 'planner';
}

export function memberPhotoAlt(topic: MemberPhotoTopic, es: boolean): string {
 const labels: Record<MemberPhotoTopic, [string, string]> = {
  'complete-lawn': ['Freshly mowed lawn in the sun', 'Grama recién cortada bajo el sol'],
  'hero-lawn': ['Manicured lawn after lawn care', 'Jardín cuidado después del servicio de grama'],
  'complete-cleaning': ['Sunlit spotless kitchen', 'Cocina impecable iluminada por el sol'],
  'hero-cleaning': ['Freshly cleaned sunlit living room', 'Sala recién limpiada e iluminada por el sol'],
  'complete-car': ['Clean, shining car wheel and bodywork', 'Rin y carrocería limpios y relucientes'],
  'hero-car': ['Clean SUV parked in front of a home garage', 'SUV limpio estacionado frente al garaje de una casa'],
  'complete-bundle': ['Home with a manicured front lawn', 'Hogar con grama delantera impecable'],
  'hero-bundle': ['White home with palm trees and a trimmed lawn', 'Hogar blanco con palmeras y grama recortada'],
  'arrival-lawn': ['String trimmer edging a green lawn', 'Desbrozadora bordeando una grama verde'],
  'arrival-cleaning': ['Mop, bucket and cleaning supplies ready for a visit', 'Trapeador, cubeta y productos de limpieza listos para la visita'],
  'arrival-car': ['Hand washing a car wheel with a cloth', 'Lavado a mano de un rin con un paño'],
  planner: ['Open planner on a desk', 'Agenda abierta sobre un escritorio'],
  leisure: ['Picnic table in a sunny green park', 'Mesa de pícnic en un parque verde y soleado'],
 };
 return labels[topic][es ? 1 : 0];
}