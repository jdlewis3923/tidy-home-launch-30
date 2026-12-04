import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadSupabase } from '@/lib/supabase-lazy';
import { confirmAuthLink } from '@/lib/auth-confirmation';
import { useLanguage } from '@/contexts/LanguageContext';

export default function AuthConfirm() {
  const { language } = useLanguage();
  const es = language === 'es';
  const [status, setStatus] = useState<'loading' | 'confirmed' | 'pending' | 'error'>('loading');
  useEffect(() => {
    let active = true;
    void loadSupabase().then(client => confirmAuthLink(client, window.location.href)).then(result => {
      if (!active) return;
      window.history.replaceState({}, '', window.location.pathname);
      setStatus(result.error ? 'error' : result.session ? 'confirmed' : 'pending');
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, []);
  const title = status === 'loading' ? (es ? 'Confirmando…' : 'Confirming…')
    : status === 'error' ? (es ? 'Enlace no válido o vencido.' : 'Link invalid or expired.')
    : status === 'pending' ? (es ? 'Confirma también el otro correo.' : 'Confirm your other email too.')
    : (es ? 'Correo confirmado.' : 'Email confirmed.');
  return <main className="min-h-screen bg-background text-foreground flex items-center justify-center px-6">
    <div className="max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {status === 'error' && <p>{es ? 'Solicita un nuevo enlace desde tu cuenta.' : 'Request a new link from your account.'}</p>}
      {status !== 'loading' && <Link className="text-primary underline" to={status === 'confirmed' ? '/account' : '/login'}>{es ? 'Continuar' : 'Continue'}</Link>}
    </div>
  </main>;
}