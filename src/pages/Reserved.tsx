import CheckoutComplete from '@/components/dashboard/CheckoutComplete';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import CalmShell from '@/components/dashboard/CalmShell';
import FoundingCounter from '@/components/FoundingCounter';
import { RESERVATION_SERVICE_LABEL, publicLaunchDate, launchScope, startsLine, type ReservableService } from '@/lib/launch';
import { useLaunchConfig } from '@/hooks/useLaunchConfig';
import { RESERVE_RESULT_KEY } from '@/components/dashboard/steps/StepReserve';
import { useLanguage } from '@/contexts/LanguageContext';

export default function Reserved() {
  const { t, language } = useLanguage();
  const cfg = useLaunchConfig();
  const lang = language === 'es' ? 'es' : 'en';
  let r: { first?: string; services?: ReservableService[]; waitlist?: ReservableService[] } = {};
  try { r = JSON.parse(sessionStorage.getItem(RESERVE_RESULT_KEY) ?? '{}'); } catch { /* ignore */ }
  const waitlist = r.waitlist ?? [];
  const reserved = (r.services ?? []).filter((s) => !waitlist.includes(s));
  const steps = [
    [t('Now'), t('we hold your spot and your preferred day.')],
    [(() => { const d = publicLaunchDate(cfg, reserved.map((s) => cfg?.[launchScope(s)]?.conversion_date).filter(Boolean).sort()[0] as string | undefined, lang, 'short'); return d ? `${lang === 'es' ? 'Semana del' : 'Week of'} ${d}` : (lang === 'es' ? 'Antes de su primera visita' : 'Before your first visit'); })(), t('Confirm and add your card. Your first month is charged when you confirm, then on the same date each month.')],
    [startsLine(cfg, lang, reserved, 'long', true), t('your first visit.')],
  ];
  return <><CheckoutComplete reservation={{ first:r.first, services:reserved, waitlist, firstVisit:startsLine(cfg,lang,reserved,'long',true), nextSteps:steps.map(([when,what])=>`${when} — ${what}`).join(' ') }} /><div className="bg-background py-6"><FoundingCounter /></div></>;
}
