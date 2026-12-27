/**
 * Corporate brand canon (Dec 8 2026): one support-line name, one legal footer, one trust-badge
 * order and the named policies, shared by every customer page. Policy wording reuses the
 * existing FAQ, Terms and member-change rules; nothing here adds a new promise.
 */
import { PHONE_DISPLAY } from "@/lib/landing";
import { WHO_COMES } from "@/lib/faq";

type Copy = { en: string; es: string };
export type BrandLang = "en" | "es";

export const CUSTOMER_CARE = {
  name: { en: "Tidy Customer Care", es: "Atención al Cliente Tidy" } as Copy,
  tail: { en: "call or text", es: "llama o escribe" } as Copy,
  lead: { en: "Questions?", es: "¿Preguntas?" } as Copy,
};
/** "Tidy Customer Care · (786) 829-1141 · call or text". No hours: none are confirmed. */
export const customerCareLine = (lang: BrandLang) => `${CUSTOMER_CARE.name[lang]} · ${PHONE_DISPLAY} · ${CUSTOMER_CARE.tail[lang]}`;

/** Used once in the SEO description and once on the home page. */
export const POSITIONING: Copy = { en: "The home care membership for South Florida.", es: "La membresía de cuidado del hogar del sur de Florida." };

/** The same badges, in the same order, on home, /founding and service pages. */
export const TRUST_BADGES: { key: "insured" | "vetted" | "photo" | "guarantee" | "cancel"; label: Copy }[] = [
  { key: "insured", label: { en: "Licensed & Insured", es: "Con licencia y seguro" } },
  { key: "vetted", label: { en: "Background-Checked Tidy Pros", es: "Pros de Tidy con verificación de antecedentes" } },
  { key: "photo", label: { en: "Photo Report After Every Visit", es: "Reporte con fotos después de cada visita" } },
  { key: "guarantee", label: { en: "48-Hour Service Guarantee", es: "Garantía de Servicio de 48 horas" } },
  { key: "cancel", label: { en: "Cancel Anytime", es: "Cancela cuando quieras" } },
];

export const LEGAL = {
  copyright: { en: "© 2026 Tidy Home Concierge LLC. All rights reserved.", es: "© 2026 Tidy Home Concierge LLC. Todos los derechos reservados." } as Copy,
  insured: { en: "Licensed & Insured", es: "Con licencia y seguro" } as Copy,
  serving: { en: "Serving Pinecrest, Kendall and Kendall West · 33156 · 33183 · 33186", es: "Servimos Pinecrest, Kendall y Kendall West · 33156 · 33183 · 33186" } as Copy,
  links: [
    { to: "/terms", label: { en: "Terms", es: "Términos" } },
    { to: "/privacy", label: { en: "Privacy", es: "Privacidad" } },
    { to: "/service-guarantee", label: { en: "Service Guarantee", es: "Garantía de Servicio" } },
    { to: "/accessibility", label: { en: "Accessibility", es: "Accesibilidad" } },
  ] as { to: string; label: Copy }[],
};

export const POLICY_PAGE = {
  title: { en: "Service Guarantee and Policies", es: "Garantía de Servicio y Políticas" } as Copy,
  intro: { en: "How Tidy Home Concierge stands behind every visit.", es: "Cómo Tidy Home Concierge responde por cada visita." } as Copy,
  blocks: [
    {
      id: "guarantee",
      h: { en: "48-Hour Service Guarantee", es: "Garantía de Servicio de 48 horas" },
      p: [
        { en: "If anything about your visit isn't right, tell Tidy Customer Care within 48 hours and we send your Pro back to fix it at no charge.", es: "Si algo de tu visita no quedó bien, avisa a Atención al Cliente Tidy dentro de las 48 horas y enviamos a tu Pro a corregirlo sin costo." },
        { en: "Founding Members: your first visit is perfect, or it's free.", es: "Miembros fundadores: tu primera visita queda perfecta, o es gratis." },
      ],
    },
    {
      id: "changes",
      h: { en: "Cancellation and Reschedule Policy", es: "Política de Cancelación y Cambios" },
      p: [
        { en: "No contract. Membership is month to month, and you can cancel at any time from the Billing page in your account. Cancellation takes effect at the end of the billing period you have already paid for, so you keep the visits in that period and no further charge is made.", es: "Sin contrato. La membresía es mes a mes y puedes cancelar cuando quieras desde la página de Facturación de tu cuenta. La cancelación entra en vigor al final del periodo ya pagado, así que conservas las visitas de ese periodo y no se hace ningún otro cobro." },
        { en: "Reschedule at least 48 hours before a visit and it moves free, within 7 days either side. Between 24 and 48 hours, it moves within the same week. Under 24 hours, the visit counts as used.", es: "Cambia una visita con al menos 48 horas de anticipación y se mueve gratis, hasta 7 días antes o después. Entre 24 y 48 horas, se mueve dentro de la misma semana. Con menos de 24 horas, la visita cuenta como usada." },
        { en: "You can pause your Membership for up to 60 days. No charges are made while it is paused.", es: "Puedes pausar tu membresía hasta 60 días. No se hacen cobros mientras está en pausa." },
      ],
    },
    {
      id: "pros",
      h: { en: "Background Checks, Insurance and Your Pro", es: "Antecedentes, Seguro y tu Pro" },
      p: [
        WHO_COMES.a,
        { en: "Your Pro arrives in a Tidy uniform vest with a Tidy ID badge, follows the Tidy checklist for your service, and files a photo-verified Visit Report with before and after photos.", es: "Tu Pro llega con el chaleco de uniforme Tidy y su credencial Tidy, sigue la lista de verificación Tidy de tu servicio y entrega un Reporte de Visita con fotos del antes y el después." },
        { en: "We assign a regular Pro to each service and prioritize the same person on future visits, so they get to know your home, lawn or car. If your regular Pro is unavailable, Customer Care will work with you to arrange a qualified alternate or another date. Your saved preferences travel with the service.", es: "Asignamos un Pro habitual a cada servicio y damos prioridad a la misma persona en tus próximas visitas, para que conozca tu casa, grama o carro. Si tu Pro habitual no está disponible, Customer Care coordinará contigo otro Pro calificado u otra fecha. Tus preferencias guardadas se conservan." },
      ],
    },
  ] as { id: string; h: Copy; p: Copy[] }[],
};

export const ACCESSIBILITY_PAGE = {
  title: { en: "Accessibility", es: "Accesibilidad" } as Copy,
  p: [
    { en: "Tidy Home Concierge is committed to a website and Membership that everyone can use. We work toward the Web Content Accessibility Guidelines (WCAG) 2.1, Level AA, and review our pages as they change.", es: "Tidy Home Concierge se compromete a ofrecer un sitio web y una membresía que todas las personas puedan usar. Trabajamos conforme a las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.1, nivel AA, y revisamos nuestras páginas a medida que cambian." },
    { en: "If you have trouble using any part of this site, or need information in another format, contact Tidy Customer Care and we will help you directly.", es: "Si tienes dificultad para usar alguna parte de este sitio, o necesitas la información en otro formato, comunícate con Atención al Cliente Tidy y te ayudamos directamente." },
  ] as Copy[],
};
