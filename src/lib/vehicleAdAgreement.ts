/**
 * Tidy — Vehicle Advertising Agreement. Car door magnets are required on the job (owner decision, Dec 7 2026).
 *
 * Signed by the Pro from the intake form before any magnets are ordered. Kept
 * short: the magnets are on at Tidy visits only; no routes, no hours, no
 * minimum driving.
 */

export const VEHICLE_AD_AGREEMENT_VERSION = "2026-12";
export const VEHICLE_AD_AGREEMENT_FILENAME = "22_VehicleAdvertisingAgreement.md";
export const VEHICLE_AD_CREDIT_USD = 15;

export const VEHICLE_AD_AGREEMENT_TITLE = {
  en: "Vehicle Advertising Agreement",
  es: "Acuerdo de Publicidad en Vehículo",
};

export const VEHICLE_AD_AGREEMENT_CLAUSES: { en: string; es: string }[] = [
  {
    en: "Tidy car door magnets are required on the job. You put them on your vehicle before you arrive at each Tidy visit and keep them on until you leave.",
    es: "Los imanes de Tidy para las puertas del carro son obligatorios durante el trabajo. Usted los coloca en su vehículo antes de llegar a cada visita de Tidy y los mantiene puestos hasta irse.",
  },
  {
    en: "The magnets remain Tidy property. You return them when the engagement ends.",
    es: "Los imanes siguen siendo propiedad de Tidy. Usted los devuelve cuando termina la relación de trabajo.",
  },
  {
    en: `While the magnets are displayed, Tidy adds a $${VEHICLE_AD_CREDIT_USD} per month vehicle advertising credit to your Friday deposit.`,
    es: `Mientras los imanes estén colocados, Tidy agrega un crédito de publicidad de $${VEHICLE_AD_CREDIT_USD} por mes a su depósito del viernes.`,
  },
  {
    en: "Outside Tidy visits, whether the magnets stay on is up to you. You choose when and where you drive; nothing about your routes or your hours changes because of this agreement.",
    es: "Fuera de las visitas de Tidy, usted decide si deja los imanes puestos. Usted decide cuándo y dónde conduce; nada sobre sus rutas ni sus horas cambia por este acuerdo.",
  },
  {
    en: "There is no minimum amount the vehicle must be driven, and no mileage is tracked.",
    es: "No hay un mínimo de kilometraje ni se registra cuánto conduce.",
  },
  {
    en: "You keep your own auto insurance. This agreement does not make you a Tidy driver and does not put you on any Tidy policy.",
    es: "Usted mantiene su propio seguro de carro. Este acuerdo no lo convierte en conductor de Tidy ni lo incluye en ninguna póliza de Tidy.",
  },
  {
    en: "Before magnets are ordered, you test your driver's door with a household magnet. Aluminium and composite panels will not hold; if yours does not, tell Tidy before your first visit. Nothing is ever taped or adhered to your vehicle.",
    es: "Antes de pedir los imanes, usted prueba la puerta del conductor con un imán de casa. El aluminio y los paneles compuestos no lo sostienen; si el suyo no lo sostiene, avísele a Tidy antes de su primera visita. Nunca se pega ni se adhiere nada a su vehículo.",
  },
  {
    en: "You remain an independent 1099 contractor. This agreement does not change that.",
    es: "Usted sigue siendo contratista independiente (1099). Este acuerdo no cambia eso.",
  },
];

/** Plain-text copy registered in the Documents Library. */
export function vehicleAdAgreementText(): string {
  const head = `${VEHICLE_AD_AGREEMENT_TITLE.en} / ${VEHICLE_AD_AGREEMENT_TITLE.es}
Tidy Home Concierge LLC · version ${VEHICLE_AD_AGREEMENT_VERSION}
`;
  const body = VEHICLE_AD_AGREEMENT_CLAUSES.map(
    (c, i) => `${i + 1}. ${c.en}\n   ${c.es}`,
  ).join("\n\n");
  return `${head}\n${body}\n\nSigned by the Pro from the Tidy intake form. Tidy provides the magnets at no cost to the Pro.\n`;
}
