/**
 * Booking confirmation → Tidy account (owner brief Jan 1 2027). Shown on the /founding welcome screen in place of
 * the plain "Open my Customer Center" link. Three states from reservation-submit's `account`:
 *   linked   — the booking is already in the signed-in account → open the dashboard
 *   existing — this email already has a login → email the private link that adds the booking to it
 *   new      — email the private activation link (the booking email carries one too)
 * Uses the existing fv5 welcome pieces (fv-nextsteps, fv-nextline, fv-btn); no new visual system.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Camera, CreditCard, Sparkles, Loader2, MailCheck, UserRound } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { openTidyChat } from '@/lib/chatLauncher';

type Lang = 'en' | 'es';
export type AccountState = 'linked' | 'existing' | 'new';

export default function AccountActivationCard({ lang, state, reservationId, sessionId }: { lang: Lang; state: AccountState; reservationId: string | null; sessionId: string }) {
  const L = (en: string, es: string) => (lang === 'es' ? es : en);
  const [phase, setPhase] = useState<'idle' | 'sending' | 'sent' | 'failed' | 'too_many'>('idle');
  const [masked, setMasked] = useState('');

  const send = async () => {
    if (!reservationId) return;
    setPhase('sending');
    const { data, error } = await supabase.functions.invoke('account-activate', { body: { action: 'send', reservation_id: reservationId, session_id: sessionId } });
    let d = data as Record<string, unknown> | null;
    if (!d) { try { d = (await (error as { context?: Response } | null)?.context?.json()) as Record<string, unknown>; } catch { d = null; } }
    if (d?.email_masked) setMasked(String(d.email_masked));
    if (d?.already_active) { window.location.assign('/dashboard?welcome=1'); return; }
    setPhase(d?.ok ? 'sent' : d?.error === 'too_many' ? 'too_many' : 'failed');
  };

  const perks: [typeof CalendarDays, string, string][] = [
    [CalendarDays, L('Your visits', 'Tus visitas'), L('Your first visit day as soon as it is confirmed, and schedule requests.', 'El día de tu primera visita en cuanto se confirme, y cambios de horario.')],
    [Camera, L('Photo reports', 'Informes con fotos'), L('Photos from your Pro after every visit.', 'Fotos de tu Pro después de cada visita.')],
    [CreditCard, L('Plan and billing', 'Plan y facturación'), L('Your price, card and receipts in one place.', 'Tu precio, tarjeta y recibos en un solo lugar.')],
    [Sparkles, L('Every Tidy service', 'Todos los servicios Tidy'), L('Add home, lawn or car care whenever you like.', 'Añade casa, grama o carro cuando quieras.')],
  ];

  return (
    <section className="fv-nextsteps fv-account" data-testid="fv-account-card" data-account-state={state}>
      <p className="fv-eyebrow">{L('Your Tidy account', 'Tu cuenta Tidy')}</p>
      <h3>{state === 'linked' ? L('Your booking is in your account.', 'Tu reserva está en tu cuenta.') : state === 'existing' ? L('Add this booking to your account.', 'Añade esta reserva a tu cuenta.') : L('Your account is ready to activate.', 'Tu cuenta está lista para activar.')}</h3>
      {perks.map(([Icon, title, body], i) => <div key={i} className="fv-nextline"><span className="fv-n"><Icon aria-hidden="true" /></span><div><b>{title}</b><p>{body}</p></div></div>)}
      {state === 'linked'
        ? <Link to="/dashboard?welcome=1" className="fv-btn" data-testid="fv-open-account">{L('Open my account', 'Abrir mi cuenta')}<ArrowRight aria-hidden="true" /></Link>
        : !reservationId
          ? <p className="fv-welcome-note">{L('Your activation link is in your booking email. Lost it? Use Member login → Activate my account.', 'Tu enlace de activación está en el correo de tu reserva. ¿No lo encuentras? Usa Acceso de miembros → Activar mi cuenta.')} <Link to="/login?activate=1" className="fv-inline">{L('Member login', 'Acceso de miembros')}</Link></p>
        : phase === 'sent'
          ? <div className="fv-account-sent" role="status" data-testid="fv-account-sent">
              <div className="fv-nextline"><span className="fv-n"><MailCheck aria-hidden="true" /></span><div><b>{L('Check your email.', 'Revisa tu correo.')}</b><p>{L(`We sent your private link to ${masked}. It works for 14 days. Check spam if you don't see it.`, `Enviamos tu enlace privado a ${masked}. Funciona por 14 días. Revisa spam si no lo ves.`)}</p></div></div>
              <button type="button" className="fv-inline" onClick={send}>{L('Send it again', 'Enviarlo de nuevo')}</button>
            </div>
          : <>
              <button type="button" className="fv-btn" onClick={send} disabled={phase === 'sending' || !reservationId} data-testid="fv-activate-account">
                {phase === 'sending' ? <Loader2 aria-hidden="true" className="animate-spin" /> : <UserRound aria-hidden="true" />}
                {state === 'existing' ? L('Email me my account link', 'Envíame el enlace de mi cuenta') : L('Activate my account', 'Activar mi cuenta')}
              </button>
              <p className="fv-small fv-center">{state === 'existing'
                ? L('You already have a Tidy login with this email. The link adds this booking to it.', 'Ya tienes acceso a Tidy con este correo. El enlace añade esta reserva a tu cuenta.')
                : L('We email a private link to verify it is you. Your name, address and plan are already in your account.', 'Te enviamos un enlace privado para verificar que eres tú. Tu nombre, dirección y plan ya están en tu cuenta.')}</p>
              {phase === 'failed' && <p className="fv-welcome-note" role="alert" data-testid="fv-account-failed">{L("We couldn't send the email right now. Your booking is saved. Try again, or message Tidy Customer Care and we'll help you in.", 'No pudimos enviar el correo ahora. Tu reserva está guardada. Inténtalo de nuevo o escribe a Atención al Cliente de Tidy y te ayudamos.')} <button type="button" className="fv-inline" onClick={() => openTidyChat({ kind: 'activation', reservation_id: reservationId ?? undefined })}>{L('Message Customer Care', 'Escribir a Atención al Cliente')}</button></p>}
              {phase === 'too_many' && <p className="fv-welcome-note" role="alert">{L(`We already sent your link to ${masked}. Check your inbox and spam folder.`, `Ya enviamos tu enlace a ${masked}. Revisa tu bandeja de entrada y spam.`)}</p>}
            </>}
    </section>
  );
}
