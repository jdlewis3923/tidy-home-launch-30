import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { ConsentCheckbox } from '@/components/scope/ConsentCheckbox';
import { photoSharingWording } from '@/lib/photo-sharing-consent';

export default function PhotoSharingPreference() {
  const { language } = useLanguage();
  const [checked, setChecked] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: p, error: readError } = await supabase.from('profiles').select('photo_sharing_consent').eq('user_id', data.user.id).maybeSingle();
      if (active) { setChecked(p?.photo_sharing_consent === true); setReady(!readError); setError(!!readError); }
    });
    return () => { active = false; };
  }, []);
  const save = async (next: boolean) => {
    if (!ready || saving) return;
    setSaving(true); setError(false);
    const { error: saveError } = await supabase.rpc('set_photo_sharing_consent', { _granted: next, _language: language === 'es' ? 'es' : 'en' });
    if (saveError) setError(true); else setChecked(next);
    setSaving(false);
  };
  return <section className="mt-6 border-y border-border py-4" aria-busy={saving}>
    <h2 className="text-sm font-semibold text-foreground">{language === 'es' ? 'Compartir fotos en Google' : 'Photo sharing on Google'}</h2>
    {ready && <ConsentCheckbox required={false} checked={checked} onCheckedChange={next => void save(next)}>{photoSharingWording(language)}</ConsentCheckbox>}
    {saving && <p role="status" className="text-sm text-muted-foreground">{language === 'es' ? 'Guardando…' : 'Saving…'}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{language === 'es' ? 'No se pudo guardar tu permiso. Inténtalo de nuevo.' : 'Could not save your permission. Please try again.'}</p>}
  </section>;
}