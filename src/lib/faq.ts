/**
 * The ten customer questions, shared by the home page accordion and the /founding drawer.
 * Inclusion answers (cleaning, lawn) are rendered from service_scope, never written here.
 */
export type FaqItem = { id: string; q: [string, string]; a?: [string, string]; scope?: 'cleaning' | 'lawn' };

export const FAQ_ITEMS: FaqItem[] = [
  { id: 'cleaning', scope: 'cleaning', q: ["What's included in a cleaning?", '¿Qué incluye una limpieza?'] },
  { id: 'lawn', scope: 'lawn', q: ["What's included in lawn care?", '¿Qué incluye el cuidado de la grama?'] },
  { id: 'not-home', q: ["How does it work if I'm not home?", '¿Cómo funciona si no estoy en casa?'],
    a: ["You don't need to be home. You give us your entry instructions, such as a code, lockbox or where the key is. They are stored securely and shown only to the Pro assigned to your visit.",
      'No necesitas estar en casa. Nos das tus instrucciones de entrada, como un código, una caja de llaves o dónde está la llave. Se guardan de forma segura y solo las ve el Pro asignado a tu visita.'] },
  { id: 'yard-only', q: ['Can you do the yard without coming in the house?', '¿Pueden atender el jardín sin entrar a la casa?'],
    a: ['Yes. Lawn care stays outdoors. Your lawn Pro never enters the home, and you can book lawn care on its own.',
      'Sí. El cuidado de la grama es solo exterior. Tu Pro de grama nunca entra a la casa, y puedes reservar solo la grama.'] },
  { id: 'frequency', q: ['Can each service have a different frequency?', '¿Cada servicio puede tener una frecuencia distinta?'],
    a: ["Yes. Each service has its own frequency: monthly, every 2 weeks or weekly. Skip a visit with 48 hours' notice, or pause your plan for up to 60 days.",
      'Sí. Cada servicio tiene su propia frecuencia: mensual, cada 2 semanas o semanal. Omite una visita avisando con 48 horas, o pausa tu plan hasta 60 días.'] },
  { id: 'supplies', q: ['Who brings the supplies and products?', '¿Quién trae los productos y el equipo?'],
    a: ['Your Pro brings professional-grade supplies and equipment. Tell us if you prefer eco products, have allergies, or want us to use your own products, and we follow it.',
      'Tu Pro trae productos y equipo de nivel profesional. Dinos si prefieres productos ecológicos, tienes alergias o quieres que usemos tus productos, y lo seguimos.'] },
  { id: 'vetted', q: ['Are your Pros vetted and insured?', '¿Sus Pros están verificados y asegurados?'],
    a: ['Yes. Every Pro is background-checked and vetted by Tidy before a first visit, and Tidy is licensed and insured.',
      'Sí. Cada Pro pasa una verificación de antecedentes y la revisión de Tidy antes de su primera visita, y Tidy tiene licencia y seguro.'] },
  { id: 'same-pro', q: ['Do I get the same Pro every time?', '¿Tendré el mismo Pro cada vez?'],
    a: ['Yes. You get the same Pro for each service, every visit. If your Pro is ever out, we tell you who is covering before the visit.',
      'Sí. Tienes el mismo Pro para cada servicio, en cada visita. Si tu Pro no puede ir, te avisamos quién lo cubre antes de la visita.'] },
  { id: 'guarantee', q: ["What if something isn't right?", '¿Y si algo no queda bien?'],
    a: ["Tell us within 48 hours of your visit and we come back to fix it, free. That is our 48-hour guarantee.",
      'Avísanos dentro de las 48 horas de tu visita y volvemos a corregirlo, gratis. Es nuestra garantía de 48 horas.'] },
  { id: 'contract', q: ['Is there a contract, and do I need a card?', '¿Hay contrato y necesito tarjeta?'],
    a: ['No contract. Tidy is month to month. Reserving takes no card, and nothing is charged until your first visit is confirmed.',
      'Sin contrato. Tidy es mes a mes. Reservar no requiere tarjeta, y no se cobra nada hasta que tu primera visita esté confirmada.'] },
];
