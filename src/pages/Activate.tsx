/**
 * /activate?t=… — booking → account activation (owner brief Jan 1 2027).
 * The emailed single-purpose link proves the email; the customer only chooses a password (new) or taps once
 * (existing login). Name, address, phone and plan come from the booking. On success → /dashboard?welcome=1.
 * Same visual system as /login (tidy-login hero, card, gold CTA); no new design.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, Eye, EyeOff, ChevronRight, CalendarDays, Camera, CreditCard, Sparkles } from 'lucide-react';
import heroImg from '@/assets/login-miami-dusk-hd.webp';
import tidyLogo from '@/assets/tidy-official-logo.png';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { openTidyChat } from '@/lib/chatLauncher';
import { TERMS_VERSION, TERMS_CONSENT_WORDING, recordConsentWithRetry } from '@/lib/consent';

type Check = { ok: boolean; state?: 'ready' | 'used' | 'expired' | 'superseded' | 'canceled'; email_masked?: string; first_name?: string | null; plan?: string; existing_account?: boolean; lang?: 'en' | 'es'; error?: string };

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('account-activate', { body });
  if (data) return data as Record<string, unknown>;
  // A non-2xx answer still carries JSON (expired, used, too many); read it instead of a generic failure.
  const ctx = (error as { context?: Response } | null)?.context;
  try { return (await ctx?.json()) as Record<string, unknown>; } catch { return { ok: false, error: 'network' }; }
}

export default function Activate() {
  const [params] = useSearchParams();
  const t = params.get('t') ?? '';
  const navigate = useNavigate();
  const { language, setLanguage } = useLanguage();
  const [info, setInfo] = useState<Check | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resent, setResent] = useState<string | null>(null);
  const es = language === 'es';
  const L = (en: string, sp: string) => (es ? sp : en);

  useEffect(() => { if (params.get('lang') === 'es' && language !== 'es') setLanguage('es'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true;
    void call({ action: 'check', t }).then((d) => {
      if (!live) return;
      setInfo(d as Check);
      if ((d as Check).lang === 'es' && language !== 'es') setLanguage('es');
    });
    return () => { live = false; };
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => navigate('/dashboard?welcome=1', { replace: true });

  const activate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    const isNew = !info?.existing_account;
    if (isNew) {
      if (password.length < 8) return setError(L('Use at least 8 characters.', 'Usa al menos 8 caracteres.'));
      if (password !== confirm) return setError(L('The passwords do not match.', 'Las contraseñas no coinciden.'));
      if (!agree) return setError(L('Please accept the Terms of Service and Privacy Policy.', 'Acepta los Términos de Servicio y la Política de Privacidad.'));
    }
    setBusy(true);
    try {
      const d = await call({ action: 'activate', t, ...(isNew ? { password } : {}) });
      if (d.ok && d.created && typeof d.email === 'string') {
        const { error: signErr } = await supabase.auth.signInWithPassword({ email: d.email, password });
        if (signErr) { navigate('/login?redirect=/dashboard%3Fwelcome%3D1', { replace: true }); return; }
        void recordConsentWithRetry({ kind: 'terms', version: TERMS_VERSION, wording: TERMS_CONSENT_WORDING, email: d.email }).catch(() => {});
        return finish();
      }
      if (d.ok && d.linked) {
        const s = d.sign_in as { token_hash: string; type: 'magiclink' } | null;
        if (s) {
          const { error: vErr } = await supabase.auth.verifyOtp({ token_hash: s.token_hash, type: 'magiclink' });
          if (!vErr) return finish();
        }
        navigate('/login?redirect=/dashboard%3Fwelcome%3D1&linked=1', { replace: true });
        return;
      }
      const code = String(d.error ?? '');
      if (['used', 'expired', 'superseded', 'canceled'].includes(code)) setInfo((i) => ({ ...(i ?? { ok: true }), state: code as Check['state'] }));
      else setError(L('We could not activate your account. Try again, or message Tidy Customer Care.', 'No pudimos activar tu cuenta. Inténtalo de nuevo o escribe a Atención al Cliente de Tidy.'));
    } finally { setBusy(false); }
  };

  const resend = async () => {
    setBusy(true); setError('');
    const d = await call({ action: 'resend', t });
    setBusy(false);
    if (d.already_active) { setInfo((i) => ({ ...(i ?? { ok: true }), state: 'used' })); return; }
    if (d.ok) setResent(String(d.email_masked ?? ''));
    else if (d.error === 'too_many') setError(L('We just sent several links. Please check your inbox and spam folder.', 'Acabamos de enviar varios enlaces. Revisa tu bandeja de entrada y spam.'));
    else setError(L("We couldn't send the email right now. Message Tidy Customer Care and we'll help.", 'No pudimos enviar el correo ahora. Escribe a Atención al Cliente de Tidy y te ayudamos.'));
  };

  const perks = [
    { Icon: CalendarDays, en: 'Your visits', sp: 'Tus visitas' },
    { Icon: Camera, en: 'Photo reports', sp: 'Fotos' },
    { Icon: CreditCard, en: 'Plan & billing', sp: 'Plan y pagos' },
    { Icon: Sparkles, en: 'Add services', sp: 'Más servicios' },
  ];
  const card = (children: React.ReactNode) => <div className="tidy-login-card mt-5 rounded-2xl p-4" data-testid="activate-card">{children}</div>;
  const cta = 'tidy-login-cta w-full inline-flex items-center justify-center gap-2 rounded-full px-6 py-4 text-lg font-bold transition-transform hover:-translate-y-0.5 disabled:opacity-50';
  const input = 'w-full tidy-login-input rounded-xl border px-4 py-3 text-base focus:outline-none focus:ring-2';

  let body: React.ReactNode;
  if (!info) body = card(<p className="flex items-center gap-2 tidy-login-text"><Loader2 className="h-4 w-4 animate-spin" />{L('Opening your account…', 'Abriendo tu cuenta…')}</p>);
  else if (!info.ok) body = card(<>
    <h2 className="text-xl font-bold tidy-login-text">{L("This link isn't valid.", 'Este enlace no es válido.')}</h2>
    <p className="mt-2 text-sm tidy-login-text">{L('Open the newest email from Tidy, or request a new link with the email you booked with.', 'Abre el correo más reciente de Tidy, o pide un enlace nuevo con el correo con el que reservaste.')}</p>
    <Link to="/login?activate=1" className={`${cta} mt-4`}>{L('Request a new link', 'Pedir un enlace nuevo')}<ChevronRight className="h-5 w-5" /></Link>
  </>);
  else if (info.state === 'used') body = card(<>
    <h2 className="text-xl font-bold tidy-login-text" data-testid="activate-used">{L('Your account is already active.', 'Tu cuenta ya está activa.')}</h2>
    <p className="mt-2 text-sm tidy-login-text">{L(`Sign in with ${info.email_masked ?? 'your email'} to see your booking.`, `Inicia sesión con ${info.email_masked ?? 'tu correo'} para ver tu reserva.`)}</p>
    <Link to="/login?redirect=/dashboard" className={`${cta} mt-4`}>{L('Member login', 'Acceso de miembros')}<ChevronRight className="h-5 w-5" /></Link>
  </>);
  else if (info.state === 'canceled') body = card(<>
    <h2 className="text-xl font-bold tidy-login-text">{L('This booking was canceled.', 'Esta reserva fue cancelada.')}</h2>
    <p className="mt-2 text-sm tidy-login-text">{L('Message Tidy Customer Care if you would like to book again.', 'Escribe a Atención al Cliente de Tidy si quieres reservar de nuevo.')}</p>
    <button type="button" className={`${cta} mt-4`} onClick={() => openTidyChat({ kind: 'activation' })}>{L('Message Customer Care', 'Escribir a Atención al Cliente')}</button>
  </>);
  else if (info.state === 'expired' || info.state === 'superseded') body = card(<>
    <h2 className="text-xl font-bold tidy-login-text" data-testid="activate-expired">{L('This link has expired.', 'Este enlace venció.')}</h2>
    <p className="mt-2 text-sm tidy-login-text">{resent ? L(`A new link is on its way to ${resent}. It works for 14 days.`, `Un enlace nuevo va en camino a ${resent}. Funciona por 14 días.`) : L('Your booking is safe. We will email you a fresh activation link.', 'Tu reserva está segura. Te enviaremos un enlace de activación nuevo.')}</p>
    {!resent && <button type="button" disabled={busy} className={`${cta} mt-4`} onClick={resend} data-testid="activate-resend">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{L('Email me a new link', 'Enviarme un enlace nuevo')}</button>}
    {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
  </>);
  else if (info.existing_account) body = card(<>
    <h2 className="text-xl font-bold tidy-login-text">{L(`Welcome back${info.first_name ? `, ${info.first_name}` : ''}.`, `Bienvenido de nuevo${info.first_name ? `, ${info.first_name}` : ''}.`)}</h2>
    <p className="mt-2 text-sm tidy-login-text">{L(`You already have a Tidy account with ${info.email_masked}. We'll add this booking (${info.plan}) to it.`, `Ya tienes una cuenta Tidy con ${info.email_masked}. Añadiremos esta reserva (${info.plan}) a ella.`)}</p>
    <button type="button" disabled={busy} className={`${cta} mt-4`} onClick={() => activate()} data-testid="activate-existing">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{L('Open my account', 'Abrir mi cuenta')}{!busy && <ChevronRight className="h-5 w-5" />}</button>
    {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
  </>);
  else body = card(
    <form onSubmit={activate} className="space-y-4" autoComplete="on" data-testid="activate-form">
      <div>
        <h2 className="text-xl font-bold tidy-login-text">{L(`${info.first_name ? `${info.first_name}, your` : 'Your'} Tidy account is ready.`, `${info.first_name ? `${info.first_name}, tu` : 'Tu'} cuenta Tidy está lista.`)}</h2>
        <p className="mt-1 text-sm tidy-login-text">{L(`Your booking (${info.plan}), name and address are already in it. Just choose a password.`, `Tu reserva (${info.plan}), nombre y dirección ya están en ella. Solo elige una contraseña.`)}</p>
      </div>
      <p className="rounded-xl border px-4 py-3 text-sm tidy-login-text" aria-label={L('Account email', 'Correo de la cuenta')}>{L('Email', 'Correo')}: <b>{info.email_masked}</b> · {L('verified', 'verificado')}</p>
      <div className="space-y-1.5">
        <label htmlFor="act-pw" className="text-xs font-semibold tidy-login-text">{L('Create a password', 'Crea una contraseña')}</label>
        <div className="relative">
          <input id="act-pw" type={show ? 'text' : 'password'} name="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} className={input} required />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? L('Hide password', 'Ocultar contraseña') : L('Show password', 'Mostrar contraseña')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
        </div>
        <p className="text-[11px] tidy-login-text">{password.length >= 8 ? L('Strong enough.', 'Suficientemente segura.') : L('At least 8 characters.', 'Al menos 8 caracteres.')}</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="act-pw2" className="text-xs font-semibold tidy-login-text">{L('Confirm password', 'Confirma la contraseña')}</label>
        <input id="act-pw2" type={show ? 'text' : 'password'} name="confirm-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={8} className={input} required />
      </div>
      <label className="flex items-start gap-2 text-xs tidy-login-text">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" data-testid="activate-terms" />
        <span>{L('I agree to the', 'Acepto los')} <Link to="/terms" target="_blank" className="underline">{L('Terms of Service', 'Términos de Servicio')}</Link> {L('and', 'y la')} <Link to="/privacy" target="_blank" className="underline">{L('Privacy Policy', 'Política de Privacidad')}</Link>.</span>
      </label>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className={cta} data-testid="activate-submit">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? L('Activating…', 'Activando…') : L('Activate my account', 'Activar mi cuenta')}{!busy && <ChevronRight className="h-5 w-5" />}</button>
    </form>,
  );

  return (
    <div className="tidy-login relative min-h-screen overflow-hidden">
      <img src={heroImg} alt="" aria-hidden width={1280} height={1920} fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      <div aria-hidden className="tidy-login-shade absolute inset-0" />
      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col px-5 pb-8 pt-5">
        <a href="/" aria-label="Tidy"><img src={tidyLogo} alt="Tidy" className="h-20 w-auto drop-shadow-lg" /></a>
        <h1 className="tidy-login-title mt-6"><span>{L('Your home.', 'Tu hogar.')}</span><span className="tidy-login-gold">{L('Handled.', 'En buenas manos.')}</span></h1>
        <p className="mt-2 text-lg font-medium tidy-login-text">{L('Your Tidy account: one place for every service.', 'Tu cuenta Tidy: un lugar para todos tus servicios.')}</p>
        {body}
        <ul className="mt-6 grid grid-cols-4 gap-1 text-center tidy-login-text">
          {perks.map(({ Icon, en, sp }) => <li key={en} className="flex flex-col items-center gap-1.5 text-xs"><Icon className="h-6 w-6" />{L(en, sp)}</li>)}
        </ul>
      </div>
    </div>
  );
}
