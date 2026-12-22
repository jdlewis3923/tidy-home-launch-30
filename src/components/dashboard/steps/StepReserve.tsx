import { isInternalDevice } from "@/lib/internalDevice";
import "@/styles/route-surfaces.css";
import { leadEventId, metaBrowserIds, metaTags, metaTrack } from '@/lib/metaPixel';
import HeardFromField from '@/components/HeardFromField';
import { validHeardFrom } from '@/lib/heard-from';
import RatingLine from '@/components/reviews/RatingLine';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { ConfigState, calculatePricing, sizeFor, VALID_ZIPS, clearState } from '@/lib/dashboard-pricing';
import { useLaunchConfig } from '@/hooks/useLaunchConfig';
import { startsLine, RESERVATION_SERVICE_LABEL, RESERVABLE_SERVICES, type ReservableService } from '@/lib/launch';
import FoundingCounter from '@/components/FoundingCounter';
import { useLanguage } from '@/contexts/LanguageContext';
import { ScopeAcceptChecks, ScopeSummary, SpigotQuestion, OutletQuestion, allScopeChecked, checkboxText } from '@/components/scope/ServiceScope';
import { groupsFor, recordScopeAcceptance, type ScopeGroup } from '@/lib/serviceScope';
import { utilityAnswersComplete } from '@/lib/utility-use';
import { ConsentCheckbox, ConsentContinue } from '@/components/scope/ConsentCheckbox';
import { Button } from '@/components/ui/button';
import { validateBookingConsents } from '@/lib/booking-consent';
import { cleaningBand } from '@/lib/pricing-canon';
import { useBookingDays } from '@/hooks/useBookingDays';
import { BOOKING_STEP } from '@/lib/foundingReserve';


const input = 'w-full rounded-lg border border-hairline bg-white px-4 py-3 text-sm text-ink placeholder:text-ink-faint/60 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10';
const label = 'text-[11px] font-medium uppercase tracking-[0.18em] text-ink-faint';

export const RESERVE_RESULT_KEY = 'tidy_reservation_result';

export default function StepReserve({ state, onChange }: { state: ConfigState; onChange: (s: ConfigState) => void }) {
  const { t, language } = useLanguage();
  const launchCfg = useLaunchConfig();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const heard = state.heardFrom ?? '';
  const setHeard = (v: string) => onChange({ ...state, heardFrom: v });
  const [heardOther, setHeardOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof ConfigState, v: unknown) => onChange({ ...state, [k]: v });
  useEffect(() => {
    if (!/\S+@\S+\.\S+/.test(state.email) || isInternalDevice()) return;
    const timer = setTimeout(() => { void supabase.functions.invoke('lifecycle-capture', { body: { event: 'RES_STARTED', email: state.email, phone: state.phone.replace(/\D/g, '').length >= 10 ? state.phone : undefined, first_name: state.firstName, zip: /^\d{5}$/.test(state.zip) ? state.zip : undefined, lang: language, sms_service: state.smsConsent } }); }, 1200);
    return () => clearTimeout(timer);
  }, [state.email, state.phone, state.firstName, state.zip, state.smsConsent, language]);

  const services = state.services.filter((s): s is ReservableService => (RESERVABLE_SERVICES as readonly string[]).includes(s));
  const zipOk = VALID_ZIPS.includes(state.zip);
  // Only days a Pro covers for every chosen service are offered; with none on file, Customer Care confirms the day.
  const booking = useBookingDays(state.zip, services, zipOk);
  useEffect(() => {
    if (!booking.loaded) return;
    if (!booking.days.length) { if (state.preferredDay !== 'Any day') set('preferredDay', 'Any day'); }
    else if (state.preferredDay && state.preferredDay !== 'Any day' && !booking.days.includes(state.preferredDay)) set('preferredDay', '');
  }, [booking.loaded, booking.days, state.preferredDay]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !!(state.firstName.trim() && /\S+@\S+\.\S+/.test(state.email) && state.phone.replace(/\D/g, '').length >= 10
    && state.address.trim().length >= 3 && zipOk && state.preferredDay && state.preferredTime && validHeardFrom(heard) && services.length);
  const scopeGroups = groupsFor(services);
  const [scopeChecked, setScopeChecked] = useState<Partial<Record<ScopeGroup, boolean>>>({});
  const hasCar = services.includes('detailing' as ReservableService);
  const scopeOk = allScopeChecked(scopeGroups, scopeChecked) && (!hasCar || utilityAnswersComplete(state.hasWaterSpigot, state.hasElectricalOutlet));

  const submit = async () => {
    if (!scopeOk) { validateBookingConsents(); return; }
    if (!ready || busy) return;
    setBusy(true); setErr(null);
    const acc = await recordScopeAcceptance({
      groups: scopeGroups, email: state.email.trim(), language: language === 'es' ? 'es' : 'en', surface: 'quote',
      checkboxText: Object.fromEntries(scopeGroups.map((g) => [g, checkboxText(g, language)])),
    });
    if (!acc.ok) { setBusy(false); setErr(t("That didn't go through. Please try again, or call (786) 829-1141.")); return; }
    const pricing = calculatePricing(state);
    const lines = pricing.servicePrices.map((sp) => ({
      service: sp.service, size: (sizeFor(state, sp.service) ?? null) as number | string | null,
      cadence: state.frequencies[sp.service] ?? null, monthly: sp.price, visits_per_month: sp.visitsPerMonth,
    }));
    const { password: _p, ...quote } = state;
    const { data, error } = await supabase.functions.invoke('reservation-submit', {
      body: {
        first_name: state.firstName.trim(), last_name: state.lastName.trim(), email: state.email.trim(), phone: state.phone.trim(),
        sms_consent: state.smsConsent, services, lines, quote, internal: isInternalDevice() || undefined,
        street: state.address.trim(), city: state.city.trim(), zip: state.zip, preferred_day: state.preferredDay,
        preferred_time: state.preferredTime, heard_from: heard, heard_other: heardOther || undefined, lang: language === 'es' ? 'es' : 'en',
        scope_acceptance_ref: acc.ref, spigot_at_parking: hasCar ? state.hasWaterSpigot : undefined,
        cleaning_selected_size: state.cleaningRange === 'quote' ? 'custom' : state.cleaningRange ? String(state.cleaningRange) : undefined,
        cleaning_selected_range: typeof state.cleaningRange === 'number' ? cleaningBand(state.cleaningRange)?.range : undefined,
        cleaning_bathrooms: state.bathrooms ? Number(state.bathrooms) : undefined,
        meta: metaBrowserIds(),
      },
    });
    setBusy(false);
    if (error || !data?.ok) {
      const refused = data ?? await (error as { context?: Response } | null)?.context?.json?.().catch(() => null);
      if (refused?.error === 'day_not_offered') { set('preferredDay', ''); void booking.refetch(); setErr(BOOKING_STEP.dayGone[language === 'es' ? 'es' : 'en']); return; }
      setErr(t("That didn't go through. Please try again, or call (786) 829-1141.")); return;
    }
    if (data.id && !data.updated) metaTrack('Lead', { value: Math.round(lines.reduce((n, l) => n + (l.monthly || 0), 0)), currency: 'USD', content_name: 'Reservation', content_category: [...services].sort().join(','), ...metaTags(null, language) }, leadEventId(String(data.id)));
    try { sessionStorage.setItem(RESERVE_RESULT_KEY, JSON.stringify({ first: state.firstName.trim(), services, waitlist: data.waitlist ?? [] })); } catch { /* ignore */ }
    qc.invalidateQueries({ queryKey: ['founding-spot-counts'] });
    clearState();
    navigate('/reserved');
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-hairline bg-white p-5 text-sm text-ink-soft space-y-2" data-testid="reserve-framing">
        <p>{t("No card today, nothing to pay now. We'll confirm your day and time before service begins.")} {startsLine(launchCfg, language === 'es' ? 'es' : 'en', services, 'long', true)}.</p>
        <p className="font-semibold text-ink">{t('Founding members pick their day first — the earlier you book, the better your choice of day and time.')}</p>
        <div className="pt-1"><FoundingCounter zip={state.zip} /></div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5"><label className={label}>{t('first name')} *</label><input className={input} autoComplete="given-name" value={state.firstName} onChange={(e) => set('firstName', e.target.value)} /></div>
        <div className="space-y-1.5"><label className={label}>{t('last name')}</label><input className={input} autoComplete="family-name" value={state.lastName} onChange={(e) => set('lastName', e.target.value)} /></div>
        <div className="space-y-1.5"><label className={label}>{t('email')} *</label><input className={input} type="email" autoComplete="email" value={state.email} onChange={(e) => set('email', e.target.value)} /></div>
        <div className="space-y-1.5"><label className={label}>{t('mobile')} *</label><input className={input} type="tel" autoComplete="tel" value={state.phone} onChange={(e) => set('phone', e.target.value)} /></div>
        <div className="space-y-1.5 md:col-span-2"><label className={label}>{t('street address')} *</label><input className={input} autoComplete="street-address" value={state.address} onChange={(e) => set('address', e.target.value)} /></div>
        <div className="space-y-1.5"><label className={label}>ZIP *</label><input className={input} inputMode="numeric" maxLength={5} value={state.zip} onChange={(e) => set('zip', e.target.value.replace(/\D/g, ''))} />
          {state.zip.length === 5 && !zipOk && <p className="text-[11px] text-destructive">{t('We serve 33156, 33183 and 33186 for now.')}</p>}</div>
        <p className="text-sm font-semibold text-ink md:col-span-2" data-testid="reserve-first-visit">{BOOKING_STEP.lead[language === 'es' ? 'es' : 'en']}</p>
        {booking.days.length > 0
          ? <div className="space-y-1.5"><label className={label}>{t('preferred day')} *</label>
              <select className={input} value={state.preferredDay} onChange={(e) => set('preferredDay', e.target.value)}>
                <option value="">{t('Pick a day')}</option>{[...booking.days, 'Any day'].map((d) => <option key={d} value={d}>{t(d)}</option>)}
              </select></div>
          : <p className="text-sm text-ink-faint" data-testid="reserve-day-pending">{BOOKING_STEP.pending[language === 'es' ? 'es' : 'en']}</p>}
      </div>

      <div className="space-y-1.5">
        <span className={label}>{BOOKING_STEP.window[language === 'es' ? 'es' : 'en']} *</span>
        <div className="grid grid-cols-2 gap-2">
          {(['morning', 'afternoon'] as const).map((v) => (
            <button key={v} type="button" onClick={() => set('preferredTime', v)} aria-pressed={state.preferredTime === v} style={state.preferredTime === v ? { backgroundColor: 'hsl(var(--ink))', color: '#ffffff' } : undefined}
              className={`rounded-lg border px-4 py-3 text-sm font-semibold ${state.preferredTime === v ? 'border-ink text-white' : 'border-hairline bg-white text-ink'}`}>
              {t(v === 'morning' ? 'Morning' : 'Afternoon')}
            </button>
          ))}
        </div>
      </div>

      <HeardFromField value={heard} onChange={setHeard} />
      {heard === 'other' && <input className={input} placeholder={t('Tell us where')} value={heardOther} onChange={e => setHeardOther(e.target.value)} />}

      <ConsentCheckbox required={false} checked={state.smsConsent === true} onCheckedChange={v => set('smsConsent', v)}>
        {t('Text me my booking confirmation and schedule updates from Tidy Home Concierge. Msg & data rates may apply. Reply STOP to opt out.')}
      </ConsentCheckbox>

      {scopeGroups.map((g) => (
        <div key={g} className="rounded-2xl border border-hairline bg-white p-4">
          <ScopeSummary compact group={g} monthlyLawn={g === 'lawn' && state.frequencies.lawn === 'monthly'} weekly={g === 'cleaning' ? state.frequencies.cleaning === 'weekly' : undefined} />
        </div>
      ))}
      {hasCar && <SpigotQuestion value={typeof state.hasWaterSpigot === 'boolean' ? state.hasWaterSpigot : null} onChange={(v) => set('hasWaterSpigot', v)} />}
      {hasCar && <OutletQuestion value={typeof state.hasElectricalOutlet === 'boolean' ? state.hasElectricalOutlet : null} onChange={(v) => set('hasElectricalOutlet', v)} />}
      <ScopeAcceptChecks groups={scopeGroups} checked={scopeChecked} onChange={setScopeChecked} />
      {err && <p className="text-sm text-destructive">{err}</p>}
      <RatingLine />
      <ConsentContinue disabled={!scopeOk}>
        <Button type="button" onClick={submit} disabled={!ready || !scopeOk || busy} data-testid="reserve-submit" className="booking-submit">
          {busy ? t('Booking…') : t('Book my Tidy')}
        </Button>
      </ConsentContinue>
    </div>
  );
}
