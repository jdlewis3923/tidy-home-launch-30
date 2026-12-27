// Tidy Appreciation Benefits (owner decision 2026-12-27). Copy and math for every surface.
// Mirrors supabase/functions/_shared/appreciation.ts (percent, coupon rounding, start rule).
import { isInternalDevice } from "@/lib/internalDevice";

export const APPRECIATION_PERCENT = 10;
export const APPRECIATION_SWITCH = "appreciation_benefits";
/** Revised senior 55+ eligibility wording (owner spec Dec 27 2026). Off until the owner approves; owner devices preview with ?senior_v2=1. */
export const SENIOR_V2_SWITCH = "appreciation_senior_v2";
export type AppreciationCategory = "senior_55" | "veteran" | "active_duty";
export type Lang = "en" | "es";

/** Dollars off a monthly total (Stripe rounds a percent coupon to the cent the same way). */
export function appreciationOff(monthly: number): number {
  return Math.round(monthly * APPRECIATION_PERCENT) / 100;
}
/** Month one with no introductory credit; month two after the $50 founding / partner / referral credit. */
export function appreciationStartsMonthTwo(hasIntroCredit: boolean): boolean {
  return hasIntroCredit;
}
/** Owner devices can preview hidden appreciation pieces with ?appreciation_preview=1. Nothing is billed by a preview. */
export function appreciationPreview(): boolean {
  if (typeof window === "undefined") return false;
  return isInternalDevice() && new URLSearchParams(window.location.search).get("appreciation_preview") === "1";
}

export function seniorV2Preview(): boolean {
  if (typeof window === "undefined") return false;
  return isInternalDevice() && new URLSearchParams(window.location.search).get("senior_v2") === "1";
}

/** Senior 55+ wording from the owner-approved spec. Military wording and every rule stay as they are. */
export const APPR_V2 = {
  ask: { en: "Senior or military savings?", es: "¿Descuento para mayores o militares?" },
  senior: { en: "I am 55 or older", es: "Tengo 55 años o más" },
  helper: { en: "Confirm once. Normally, no documents are needed.", es: "Confírmalo una vez. Normalmente no necesitas documentos." },
  confirmSenior: {
    en: "I confirm that I am 55 or older and eligible for the senior benefit.",
    es: "Confirmo que tengo 55 años o más y que cumplo los requisitos del beneficio para mayores.",
  },
  family: { en: "I manage this membership for a family member who is 55 or older", es: "Manejo esta membresía para un familiar de 55 años o más" },
  confirmFamily: {
    en: "I confirm that the member at this home is 55 or older and eligible for the senior benefit, and I manage this membership for them.",
    es: "Confirmo que la persona en este hogar tiene 55 años o más y cumple los requisitos del beneficio para mayores, y que manejo esta membresía por ella.",
  },
  applied: { en: "Appreciation benefit applied: 10% off eligible monthly services.", es: "Beneficio Appreciation aplicado: 10% de descuento en los servicios mensuales elegibles." },
  scheduled: { en: "Your 10% savings begin in month two after your introductory credit.", es: "Tu 10% de descuento comienza en el segundo mes, después de tu crédito inicial." },
  review: {
    en: "We need to confirm your eligibility. Customer Care can help you privately. Your booking can still continue.",
    es: "Necesitamos confirmar que cumples los requisitos. Atención al Cliente puede ayudarte en privado. Puedes continuar con tu reserva.",
  },
  help: { en: "Where can I get help?", es: "¿Dónde puedo recibir ayuda?" },
  householdRule: {
    en: "The 55+ member lives at the home we serve. A family member or caregiver may manage and pay for the membership. One benefit per membership.",
    es: "La persona de 55 años o más vive en el hogar que atendemos. Un familiar o cuidador puede manejar y pagar la membresía. Un beneficio por membresía.",
  },
};

export const APPR = {
  label: { en: "TIDY® / Appreciation Benefits", es: "TIDY® / Beneficios de Agradecimiento" },
  head1: { en: "Less to do.", es: "Menos tareas." },
  head2: { en: "More to enjoy.", es: "Más para disfrutar." },
  offer: { en: "10% off every month.", es: "10% de descuento cada mes." },
  who: { en: "For seniors 55+, veterans and active-duty military.", es: "Para personas de 55 años o más, veteranos y militares en servicio activo." },
  line: { en: "Your home, lawn and car. Taken care of.", es: "Tu casa, tu grama y tu carro. Atendidos." },
  cta: { en: "See my price", es: "Ver mi precio" },
  stripHead: { en: "A little extra appreciation.", es: "Un agradecimiento extra." },
  stripLine: { en: "10% off recurring memberships for seniors 55+, veterans and active-duty military.", es: "10% de descuento en membresías recurrentes para personas de 55 años o más, veteranos y militares en servicio activo." },
  ask: { en: "Senior or military savings?", es: "¿Ahorro para mayores o militares?" },
  choices: {
    senior_55: { en: "I'm 55 or older", es: "Tengo 55 años o más" },
    veteran: { en: "I'm a U.S. veteran", es: "Soy veterano de EE. UU." },
    active_duty: { en: "I'm active-duty military", es: "Soy militar en servicio activo" },
  } as Record<AppreciationCategory, Record<Lang, string>>,
  attest: { en: "I confirm this is true. Customer Care may contact me to verify.", es: "Confirmo que esto es cierto. Customer Care podría contactarme para verificarlo." },
  apply: { en: "Apply my 10%", es: "Aplicar mi 10%" },
  remove: { en: "Remove", es: "Quitar" },
  lineItem: { en: "Tidy Appreciation (10%)", es: "Agradecimiento Tidy (10%)" },
  startRule: {
    en: "With a $50 introductory credit, your 10% starts in month two. Without one, it starts on your first month.",
    es: "Si recibes el crédito de bienvenida de $50, tu 10% empieza el segundo mes. Si no, empieza desde tu primer mes.",
  },
  monthTwo: { en: "From month two", es: "Desde el segundo mes" },
  prepaid: { en: "Not combined with yearly billing, which already saves 10%.", es: "No se combina con el pago anual, que ya ahorra un 10%." },
  service: {
    en: "10% senior and military savings. Available to eligible members aged 55+, veterans and active-duty military.",
    es: "10% de ahorro para mayores y militares. Disponible para miembros de 55 años o más, veteranos y militares en servicio activo.",
  },
  serviceCar: { en: "10% off every month for 55+, veterans and active-duty military.", es: "10% de descuento cada mes para 55+, veteranos y militares en servicio activo." },
  card: { en: "Tidy Appreciation", es: "Agradecimiento Tidy" },
  cardSub: { en: "10% monthly savings", es: "10% de ahorro mensual" },
  cardSaving: { en: "Monthly savings", es: "Ahorro mensual" },
  cardPending: { en: "Starts with your next monthly charge.", es: "Empieza con tu próximo cobro mensual." },
  cardMonthTwo: { en: "Starts in month two, after your introductory credit.", es: "Empieza el segundo mes, después de tu crédito de bienvenida." },
  cardDone: { en: "Thank you. Your 10% is on your membership.", es: "Gracias. Tu 10% está en tu membresía." },
  cardCare: { en: "Please contact Customer Care about this benefit.", es: "Por favor contacta a Customer Care sobre este beneficio." },
  faqQ: { en: "Do you offer senior or military savings?", es: "¿Tienen descuento para mayores o militares?" },
  faqA: {
    en: "Yes. Tidy offers 10% off recurring memberships for seniors 55 and older, veterans and active-duty military. It covers every recurring service on your membership. With a $50 introductory credit, the 10% starts in month two; without one, it starts on your first month. One per membership, and not combined with yearly billing, which already saves 10%. Bundles still earn their free premium add-ons. You confirm once; normally no documents are needed. For the senior benefit, the 55+ member lives at the home Tidy serves, and a family member or caregiver can confirm and manage it for them. Tidy never asks for an ID or birthdate by text, email or chat.",
    es: "Sí. Tidy ofrece un 10% de descuento en las membresías recurrentes para personas de 55 años o más, veteranos y militares en servicio activo. Cubre todos los servicios recurrentes de tu membresía. Si recibes el crédito de bienvenida de $50, el 10% empieza el segundo mes; si no, desde tu primer mes. Uno por membresía, y no se combina con el pago anual, que ya ahorra un 10%. Los paquetes siguen ganando sus complementos premium gratis. Lo confirmas una vez; normalmente no necesitas documentos. Para el beneficio para mayores, la persona de 55 años o más vive en el hogar que Tidy atiende, y un familiar o cuidador puede confirmarlo y manejarlo por ella. Tidy nunca pide una identificación ni fecha de nacimiento por texto, correo o chat.",
  },
};
