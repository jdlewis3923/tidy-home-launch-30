/**
 * The ten customer questions, shared by the home page accordion and the /founding drawer.
 * Inclusion answers (cleaning, lawn) are rendered from service_scope, never written here.
 */
export type FaqItem = { id: string; q: [string, string]; a?: [string, string]; scope?: 'cleaning' | 'lawn' };

/** "Who comes to my home?" (owner wording, Dec 12 2026): the one answer shared by the FAQ, the price step and the policy page. */
export const WHO_COMES = {
  q: { en: 'Who comes to my home?', es: '¿Quién va a mi casa?' },
  a: { en: "A Tidy Pro, the same one every visit. Every Pro is background-checked, trained to Tidy's standard and wears the Tidy uniform. Tidy is licensed and insured, and we stand behind every visit: not right? Tell us within 48 hours and we'll come back and fix it, free.", es: "Un Pro de Tidy, el mismo en cada visita. Cada Pro tiene verificación de antecedentes, está entrenado con el estándar de Tidy y usa el uniforme de Tidy. Tidy tiene licencia y seguro, y respondemos por cada visita: si algo no queda bien, avísanos dentro de 48 horas y regresamos a corregirlo, gratis." },
} as const;

export const FAQ_ITEMS: FaqItem[] = [
  { id: 'cleaning', scope: 'cleaning', q: ["What's included in a cleaning?", '¿Qué incluye una limpieza?'] },
  { id: 'lawn', scope: 'lawn', q: ["What's included in lawn care?", '¿Qué incluye el cuidado de la grama?'] },
  { id: 'not-home', q: ["How does it work if I'm not home?", '¿Cómo funciona si no estoy en casa?'],
    a: ["You don't need to be home. You give us your entry instructions, such as a code, lockbox or where the key is. They are stored securely and shown only to the Tidy Pro assigned to your visit.",
      'No necesitas estar en casa. Nos das tus instrucciones de entrada, como un código, una caja de llaves o dónde está la llave. Se guardan de forma segura y solo las ve el Pro de Tidy asignado a tu visita.'] },
  { id: 'yard-only', q: ['Can you do the yard without coming in the house?', '¿Pueden atender la grama sin entrar a la casa?'],
    a: ['Yes. Lawn care stays outdoors. Your Tidy Pro never enters the home, and you can book lawn care on its own.',
      'Sí. El cuidado de la grama es solo exterior. Tu Pro de Tidy nunca entra a la casa, y puedes reservar solo la grama.'] },
  { id: 'frequency', q: ['Can each service have a different frequency?', '¿Cada servicio puede tener una frecuencia distinta?'],
    a: ["Yes. Each service has its own frequency: monthly, every 2 weeks or weekly. Skip a visit with 48 hours' notice, or pause your plan for up to 60 days.",
      'Sí. Cada servicio tiene su propia frecuencia: mensual, cada 2 semanas o semanal. Omite una visita avisando con 48 horas, o pausa tu plan hasta 60 días.'] },
  { id: 'supplies', q: ['Who brings the supplies and products?', '¿Quién trae los productos y el equipo?'],
    a: ['Your Tidy Pro brings professional-grade supplies and equipment. Tell us if you prefer eco products, have allergies, or want us to use your own products, and we follow it.',
      'Tu Pro de Tidy trae productos y equipo de nivel profesional. Dinos si prefieres productos ecológicos, tienes alergias o quieres que usemos tus productos, y lo seguimos.'] },
  { id: 'vetted', q: [WHO_COMES.q.en, WHO_COMES.q.es], a: [WHO_COMES.a.en, WHO_COMES.a.es] },
  { id: 'same-pro', q: ['Do I get a regular Tidy Pro, visit after visit?', '¿Tendré tu Pro habitual de Tidy, visita tras visita?'],
    a: ['We assign a regular Pro to each service and prioritize the same person on future visits, so they get to know your home, lawn or car. If your regular Pro is unavailable, Customer Care will work with you to arrange a qualified alternate or another date. Your saved preferences travel with the service.',
      'Asignamos un Pro habitual a cada servicio y damos prioridad a la misma persona en tus próximas visitas, para que conozca tu casa, grama o carro. Si tu Pro habitual no está disponible, Customer Care coordinará contigo otro Pro calificado u otra fecha. Tus preferencias guardadas se conservan.'] },
  { id: 'guarantee', q: ["What if something isn't right?", '¿Y si algo no queda bien?'],
    a: ["Tell us within 48 hours of your visit and we come back to fix it, free. That is our 48-hour guarantee.",
      'Avísanos dentro de las 48 horas de tu visita y volvemos a corregirlo, gratis. Es nuestra garantía de 48 horas.'] },
  { id: 'contract', q: ['Is there a contract, and do I need a card?', '¿Hay contrato y necesito tarjeta?'],
    a: ['No contract. Tidy is month to month. Booking takes no card, and nothing is charged until after your first visit.',
      'Sin contrato. Tidy es mes a mes. Contratar no requiere tarjeta, y no se cobra nada hasta después de tu primera visita.'] },
];
