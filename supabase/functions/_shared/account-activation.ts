// Booking → account activation (owner brief Jan 1 2027): token helpers and the activation email.
// The email uses the owner-approved V3 email blocks (frame, plain title, pairs, steps, pill button); no new art.
import { frame, plain, text, pairs, steps, notice, pillButton, type Lang } from './email-v3.ts';

export const ACTIVATION_TTL_DAYS = 14;
export const SITE = 'https://jointidy.co';

/** 32 random bytes as hex: the emailed secret. Only its SHA-256 is stored. */
export function newActivationToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
export async function hashToken(t: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
}
export const isActivationToken = (t: unknown): t is string => typeof t === 'string' && /^[a-f0-9]{64}$/.test(t);
export const activationUrl = (t: string, lang: Lang) => `${SITE}/activate?t=${t}${lang === 'es' ? '&lang=es' : ''}`;

/** j***@example.com — enough for a customer to recognise their address, nothing more. */
export function maskEmail(email: string): string {
  const [u, d] = email.split('@');
  if (!d) return '***';
  return `${u.slice(0, 1)}${'*'.repeat(Math.max(2, Math.min(6, u.length - 1)))}@${d}`;
}

const SVC: Record<string, [string, string]> = { cleaning: ['House Cleaning', 'Limpieza del Hogar'], lawn: ['Lawn Care', 'Cuidado de la Grama'], detailing: ['Car Care', 'Cuidado del Carro'] };
export const planLabel = (services: string[], lang: Lang) => services.map((s) => (SVC[s] ?? [s, s])[lang === 'es' ? 1 : 0]).join(' + ');

/** The account-activation email. Plain V3 page: what the account does, one button, when the link expires. */
export function activationEmail(o: { first?: string | null; services: string[]; url: string; lang: Lang; existingAccount?: boolean }) {
  const es = o.lang === 'es', L = (en: string, sp: string) => (es ? sp : en);
  const subject = L('Activate your Tidy account', 'Activa tu cuenta Tidy');
  const hi = o.first ? L(`${o.first}, your Tidy account is ready.`, `${o.first}, tu cuenta Tidy está lista.`) : L('Your Tidy account is ready.', 'Tu cuenta Tidy está lista.');
  const body =
    plain(hi, L('Your Tidy account', 'Tu cuenta Tidy'), 36) +
    text(L('Your booking is saved. Activate your account to manage everything in one place. Your name, address and plan are already in it.',
      'Tu reserva está guardada. Activa tu cuenta para manejar todo en un solo lugar. Tu nombre, dirección y plan ya están en ella.')) +
    pairs([{ icon: 'house', label: L('Your plan', 'Tu plan'), value: planLabel(o.services, o.lang) || L('Your Tidy plan', 'Tu plan Tidy') }, { icon: 'shield-check', label: L('Charged today', 'Cobrado hoy'), value: '$0' }], { white: true }) +
    steps([
      ['calendar-check', L('Your visits', 'Tus visitas'), L('See your first visit day as soon as Customer Care confirms it, and request changes.', 'Mira el día de tu primera visita en cuanto Atención al Cliente lo confirme, y pide cambios.')],
      ['camera', L('Photo reports', 'Informes con fotos'), L('Photos from your Pro after every completed visit.', 'Fotos de tu Pro después de cada visita completada.')],
      ['receipt-text', L('Plan and billing', 'Plan y facturación'), L('Your price, your card and every receipt.', 'Tu precio, tu tarjeta y cada recibo.')],
      ['house', L('Every Tidy service', 'Todos los servicios Tidy'), L('Add lawn or car care whenever you like. Nothing changes until you approve it.', 'Añade grama o carro cuando quieras. Nada cambia hasta que lo apruebes.')],
    ]) +
    pillButton(o.url, o.existingAccount ? L('Open my Tidy account', 'Abrir mi cuenta Tidy') : L('Activate my account', 'Activar mi cuenta')) +
    notice('lock', L('A private link for you', 'Un enlace privado para ti'), L(`It works for ${ACTIVATION_TTL_DAYS} days. If it expires, open it anyway and we'll send a fresh one.`, `Funciona por ${ACTIVATION_TTL_DAYS} días. Si vence, ábrelo igual y te enviamos uno nuevo.`));
  return { subject, html: frame({ lang: o.lang, title: subject, preview: L('Manage visits, photo reports and billing in one place.', 'Maneja tus visitas, fotos y facturación en un solo lugar.'), body, top: 30 }) };
}
