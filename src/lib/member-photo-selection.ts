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
  'complete-lawn': ['Freshly mowed striped lawn with an edged walkway', 'Césped recién cortado con franjas y sendero bordeado'],
  'hero-lawn': ['Manicured lawn after lawn care', 'Jardín cuidado después del servicio de césped'],
  'complete-cleaning': ['Sunlit spotless kitchen and living room', 'Cocina y sala impecables iluminadas por el sol'],
  'hero-cleaning': ['Freshly cleaned sunlit living room', 'Sala recién limpiada e iluminada por el sol'],
  'complete-car': ['Freshly detailed car in a driveway', 'Auto recién detallado en la entrada'],
  'hero-car': ['Gleaming clean car after car care', 'Auto reluciente después del servicio'],
  'complete-bundle': ['Tidy home with a manicured lawn and clean car', 'Hogar cuidado con césped impecable y auto limpio'],
  'hero-bundle': ['Cared-for home exterior, lawn and car', 'Exterior del hogar, jardín y auto cuidados'],
  'arrival-lawn': ['Lawn Pro arriving with a mower and trimmer', 'Pro de césped llegando con cortadora y desbrozadora'],
  'arrival-cleaning': ['Cleaning Pro arriving with cleaning supplies and vacuum', 'Pro de limpieza llegando con productos y aspiradora'],
  'arrival-car': ['Car care Pro arriving with detailing equipment', 'Pro de cuidado del auto llegando con equipo de detallado'],
  planner: ['Open planner on a sunny kitchen counter', 'Agenda abierta sobre una encimera soleada'],
  leisure: ['Family enjoying a weekend picnic together', 'Familia disfrutando un pícnic de fin de semana'],
 };
 return labels[topic][es ? 1 : 0];
}