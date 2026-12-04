import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';

export default function AccountEmail() {
  const { language } = useLanguage();
  const es = language === 'es';
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? '')); }, []);
  return <form className="space-y-3 border border-border rounded-lg p-6" onSubmit={async event => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const { error } = await supabase.auth.updateUser({ email: email.trim() }, {
        emailRedirectTo: `${window.location.origin}/auth/confirm`,
      });
      setMessage(error ? error.message : es ? 'Confirma el cambio en ambos correos.' : 'Confirm the change in both email inboxes.');
    } catch { setMessage(es ? 'No se pudo cambiar el correo. Inténtalo de nuevo.' : 'Could not change your email. Please retry.'); }
    finally { setBusy(false); }
  }}>
    <label className="block text-sm font-semibold" htmlFor="account-email">{es ? 'Correo de la cuenta' : 'Account email'}</label>
    <input id="account-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} className="w-full min-w-0 border border-input rounded-md bg-background px-3 py-2 text-foreground" />
    <Button type="submit" disabled={busy}>{es ? 'Cambiar correo' : 'Change email'}</Button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}