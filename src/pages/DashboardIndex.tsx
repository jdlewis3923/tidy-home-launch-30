import { REFERRAL_COPY } from "@/lib/referralRewards";
import "@/styles/member-utilities.css";
import "@/styles/route-surfaces.css";
import { openTidyChat } from '@/lib/chatLauncher';
/**
 * Tidy — Customer command center.
 *
 * "everything is already handled" — calm, state-aware home for logged-in
 * customers. Pulls live data via useDashboardData (profiles, subscriptions,
 * visits, invoices) and lays out:
 *   • welcome strip with light hero wash
 *   • 4 summary cards: next visit, last service, next billing, plan
 *   • main grid: schedule calendar (left) + upcoming/referral/notification (right)
 *   • recent service photo card with crew + actions
 *   • quick action row (modals, never page redirects)
 *
 * If the user lands here without an account → bounce to /login.
 * If they're authed but have no subscription → calm empty state CTA.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  Star,
  ChevronRight,
  Clock,
  Sparkles,
  MessageSquare,
  Lock,
  HelpCircle,
  StickyNote,
  Camera,
  ArrowRight,
} from 'lucide-react';
import DashboardTopNav from '@/components/dashboard/DashboardTopNav';
import HomeAppHead from '@/components/dashboard/HomeAppHead';
import HomeInstallPrompt from '@/components/dashboard/HomeInstallPrompt';

import AddToNextVisitPanel from '@/components/dashboard/AddToNextVisitPanel';
import FreeAddonPicker from '@/components/dashboard/FreeAddonPicker';
import AddonsYearStat from '@/components/dashboard/AddonsYearStat';
import type { AddonService } from '@/lib/addon-catalog';
import ScheduleCalendar from '@/components/dashboard/ScheduleCalendar';
import CalmModal from '@/components/dashboard/CalmModal';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  useDashboardData,
  relativeDateLabel,
  formatLongDate,
  formatMoney,
  serviceLabel,
} from '@/lib/dashboard-data';
import {
  ARRIVAL_WINDOWS,
  ARRIVAL_WINDOW_MORNING,
  ARRIVAL_WINDOW_PENDING_LABEL,
  arrivalWindowLabel,
} from '@/lib/arrival-windows';
import { useLanguage } from '@/contexts/LanguageContext';
import heroWash from '@/assets/hero-miami-home.jpg';
import RedoButton from '@/components/dashboard/RedoButton';
import HomeProfile from '@/components/dashboard/HomeProfile';
import MemberCenterShell from '@/components/member-center/MemberCenterShell';
import { useMemberCenter, useMc, logAccountEvent } from '@/components/member-center/mc-data';
import { McCalendar, McNextCard } from '@/components/member-center/McSchedule';
import { McHero, McServiceTiles, McBundle, McLower, McFeaturedExtras, McExtraSheet, McReferral } from '@/components/member-center/McBlocks';
import type { McExtra } from '@/components/member-center/mc-extras';
import { Button } from '@/components/ui/button';
import '@/styles/member-mockups.css';

const SERVICE_ICON: Record<string, string> = {
  lawn: '🌿',
  cleaning: '🏠',
  detailing: '🚗',
};

const SERVICE_DOT_BG: Record<string, string> = {
  lawn: 'bg-emerald-500',
  cleaning: 'bg-[hsl(var(--primary))]',
  detailing: 'bg-violet-500',
};


export default function DashboardIndex() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const mc = useMemberCenter();
  const data = mc.data;
  const { t: mt } = useMc();
  const [extra, setExtra] = useState<McExtra | null>(null);
  const [params, setParams] = useSearchParams();
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [scheduleView, setScheduleView] = useState<'calendar' | 'list'>('calendar');
  const [activeModal, setActiveModal] = useState<null |
    'reschedule' | 'note' | 'access' | 'plan' | 'payment' | 'help' | 'visit'>(null);
  const [submitState, setSubmitState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [skipVisit, setSkipVisit] = useState<ReturnType<typeof useDashboardData>['upcoming'][number] | null>(null);
  const [skipBusy, setSkipBusy] = useState(false);

  // Controlled fields for support_requests modals.
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleWindow, setRescheduleWindow] = useState<string>(ARRIVAL_WINDOW_MORNING);
  const [noteText, setNoteText] = useState<string>('');

  // Reschedule guardrails: never sooner than 2 days out, never a Sunday.
  const minRescheduleDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  }, []);
  const rescheduleIsSunday = useMemo(() => {
    if (!rescheduleDate) return false;
    const [y, m, d] = rescheduleDate.split('-').map(Number);
    return new Date(y, m - 1, d).getDay() === 0;
  }, [rescheduleDate]);
  const [accessGate, setAccessGate] = useState<string>('');
  const [accessParking, setAccessParking] = useState<string>('');
  const [accessPets, setAccessPets] = useState<string>('');

  // Hydrate access fields when profile arrives or modal opens.
  // The gate code lives encrypted at rest; the member's own code is decrypted server-side on read.
  useEffect(() => {
    if (activeModal === 'access') {
      import('@/integrations/supabase/client').then(({ supabase }) =>
        supabase.rpc('my_gate_code').then(({ data: code }) => {
          setAccessGate(typeof code === 'string' && code ? code : '');
        }),
      );
      setAccessParking(data.profile?.parking_notes ?? '');
      setAccessPets(data.profile?.pets ?? '');
    }
    if (activeModal === 'reschedule') {
      setRescheduleDate(data.nextVisit?.visit_date ?? '');
      // Prefill the window from the visit itself when it is a canonical one.
      const current = data.nextVisit?.time_window ?? '';
      setRescheduleWindow(
        (ARRIVAL_WINDOWS as readonly string[]).includes(current) ? current : ARRIVAL_WINDOW_MORNING,
      );
    }
    if (activeModal === null) {
      setSubmitState('idle');
    }
  }, [activeModal, data.profile, data.nextVisit]);

  const submitSupportRequest = async (
    type: 'reschedule' | 'note' | 'access',
    payload: Record<string, unknown>
  ) => {
    setSubmitState('sending');
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user?.id;
      if (!userId) {
        setSubmitState('error');
        return;
      }
      // Written server-side: the client has no INSERT grant on public.support_requests.
      const { data: res, error } = await supabase.functions.invoke('submit-support-request', {
        body: { type, payload },
      });
      if (error || !(res as { ok?: boolean } | null)?.ok) {
        console.error('[submit-support-request]', error?.message ?? res);
        setSubmitState('error');
        return;
      }

      setSubmitState('sent');
      setTimeout(() => setActiveModal(null), 900);
    } catch (err) {
      console.error('[support_requests insert threw]', err);
      setSubmitState('error');
    }
  };

  const handleSkipVisit = async (visit: NonNullable<typeof skipVisit>) => {
    if (!visit || skipBusy) return;
    setSkipBusy(true);
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { error } = await supabase.functions.invoke('customer-skip-visit', {
        body: { visit_id: visit.id },
      });
      if (error) throw error;
      toast.success(t('Visit skipped.'));
      await data.refetch();
    } catch (err) {
      console.error('[customer-skip-visit]', err);
      toast.error(t('We could not skip this visit. Please try again.'));
    } finally {
      setSkipBusy(false);
      setSkipVisit(null);
    }
  };

  // Open the month of the next confirmed visit once it loads.
  const nextDate = data.nextVisit?.visit_date?.slice(0, 10);
  useEffect(() => { if (nextDate) setSelectedDate(nextDate); }, [nextDate]);

  // Other Customer Center pages open these dialogs with /dashboard?open=<name>.
  useEffect(() => {
    const open = params.get('open');
    if (!open || data.loading || !data.isAuthed) return;
    if (['note', 'access', 'reschedule', 'help', 'visit'].includes(open)) setActiveModal(open as 'note');
    params.delete('open'); setParams(params, { replace: true });
  }, [params, data.loading, data.isAuthed, setParams]);

  // Measurement: first login once per person (deduped server-side); a fresh activation lands with ?welcome=1.
  useEffect(() => {
    if (data.loading || !data.isAuthed) return;
    logAccountEvent('first_dashboard_login');
    logAccountEvent('dashboard_view', null, { booked: !!mc.booking, paid: mc.isPaid, services: mc.activeCount });
    if (params.get('welcome') === '1') {
      toast.success(mt('Your Tidy account is active. Everything for your home is here.', 'Tu cuenta Tidy está activa. Todo para tu hogar está aquí.'));
      params.delete('welcome'); setParams(params, { replace: true });
    }
  }, [data.loading, data.isAuthed]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bounce unauthenticated visitors to login (after the auth state resolves).
  useEffect(() => {
    if (!data.loading && !data.isAuthed) {
      navigate('/login', { replace: true });
    }
  }, [data.loading, data.isAuthed, navigate]);

  // Surface a clicked visit's date when a calendar day or list row is selected.
  const visitsOnSelected = useMemo(
    () => data.visits.filter((v) => v.visit_date === selectedDate),
    [data.visits, selectedDate]
  );

  if (data.loading) {
    return (
      <div className="min-h-screen bg-cream">
        <DashboardTopNav />
        <div className="mx-auto max-w-[1280px] px-6 py-12">
          <div className="h-8 w-64 animate-pulse rounded bg-white/70" />
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl bg-white/70" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!data.isAuthed) return null;

  // Empty-plan state — gentle nudge, doesn't shout.
  const noPlan = !data.subscription || data.subscription.services.length === 0;

  const openVisit = () => data.nextVisit && setActiveModal('visit');
  return (
    <>
      <HomeAppHead /><HomeInstallPrompt />
      <MemberCenterShell view="overview" crumbEn="Overview" crumbEs="Inicio" initials={data.initials} founding={mc.founding} footer="full">
        <McHero m={mc} />
        <div className="mc-title"><h2>{mt('Your schedule.', 'Tu horario.')}</h2><Link className="textbtn" to="/dashboard/calendar">{mt('View calendar', 'Ver calendario')} ↗</Link></div>
        <div className="mc-schedule">
          <McCalendar visits={data.visits} selected={selectedDate} onSelect={setSelectedDate} />
          <McNextCard m={mc} onView={openVisit} onChange={() => setActiveModal('reschedule')} />
        </div>
        <div className="mc-title"><h2>{mt('Your services.', 'Tus servicios.')}</h2><Link className="textbtn" to="/dashboard/services">{mt('Manage services', 'Administrar servicios')} ↗</Link></div>
        <McServiceTiles m={mc} />
        <McBundle m={mc} />
        <McLower m={mc} onNote={() => setActiveModal('note')} onAccess={() => setActiveModal('access')} />
        {!noPlan && data.subscription && <section className="mc-legacy" id="add-to-visit">
          <FreeAddonPicker />
          <AddToNextVisitPanel userId={data.subscription.user_id} services={(data.subscription.services as AddonService[]) ?? []} nextVisit={data.nextVisit as any} nextNextVisit={(data.upcoming[1] ?? null) as any} />
          <AddonsYearStat userId={data.subscription.user_id} />
        </section>}
        <McFeaturedExtras m={mc} onPick={setExtra} />
        <McReferral />
      </MemberCenterShell>
      <McExtraSheet m={mc} extra={extra} onClose={() => setExtra(null)} />

      {/* Quick action modals — shared shell, copy varies */}
      <CalmModal
        open={activeModal === 'visit'}
        title={
          data.nextVisit
            ? `${serviceLabel(data.nextVisit.service)} · ${relativeDateLabel(data.nextVisit.visit_date)}`
            : 'Visit details'
        }
        subtitle={
          data.nextVisit
            ? `${formatLongDate(data.nextVisit.visit_date)} · ${arrivalWindowLabel(data.nextVisit.time_window)}`
            : undefined
        }
        onClose={() => setActiveModal(null)}
        primaryLabel="Got it"
      >
        <div className="space-y-3 text-sm text-ink-soft">
          <p>
            <span className="font-semibold text-ink">Status:</span>{' '}
            <span className="capitalize">{data.nextVisit?.status ?? 'scheduled'}</span>
          </p>
          {data.nextVisit?.notes && <p>{data.nextVisit.notes}</p>}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveModal('reschedule')}
              className="flex-1 rounded-lg border border-[hsl(var(--hairline))] py-2 text-sm font-medium text-ink hover:bg-cream"
            >
              Reschedule
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('note')}
              className="flex-1 rounded-lg border border-[hsl(var(--hairline))] py-2 text-sm font-medium text-ink hover:bg-cream"
            >
              Add note
            </button>
          </div>
          {data.nextVisit && <button type="button" onClick={() => { const v = data.nextVisit; setActiveModal(null); if (v) setSkipVisit(v); }} className="w-full rounded-lg py-2 text-sm font-medium text-ink-soft hover:bg-cream">{t('Skip this visit')}</button>}
        </div>
      </CalmModal>

      <CalmModal
        open={activeModal === 'reschedule'}
        title="Reschedule visit"
        subtitle="Pick a new date and time window. We'll email you back the same day, Monday to Saturday, 8am to 6pm."
        onClose={() => setActiveModal(null)}
        primaryLabel={
          submitState === 'sending' ? 'Sending…' :
          submitState === 'sent' ? 'Sent ✓' :
          submitState === 'error' ? 'Try again' :
          'Request reschedule'
        }
        onPrimary={() =>
          submitSupportRequest('reschedule', {
            current_visit_id: data.nextVisit?.id ?? null,
            current_visit_date: data.nextVisit?.visit_date ?? null,
            requested_date: rescheduleDate,
            requested_window: rescheduleWindow,
          })
        }
      >
        <div className="space-y-3">
          <input
            type="date"
            value={rescheduleDate}
            min={minRescheduleDate}
            onChange={(e) => setRescheduleDate(e.target.value)}
            className="w-full rounded-lg border border-[hsl(var(--hairline))] bg-white px-3 py-2 text-sm text-ink"
          />
          {rescheduleIsSunday && (
            <p className="text-xs font-medium text-red-600">We don't run visits on Sunday.</p>
          )}
          <select
            value={rescheduleWindow}
            onChange={(e) => setRescheduleWindow(e.target.value)}
            className="w-full rounded-lg border border-[hsl(var(--hairline))] bg-white px-3 py-2 text-sm text-ink"
          >
            {ARRIVAL_WINDOWS.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
        </div>
      </CalmModal>

      <CalmModal
        open={activeModal === 'note'}
        title="Add a note"
        subtitle="Anything your Pro should know before they arrive?"
        onClose={() => setActiveModal(null)}
        primaryLabel={
          submitState === 'sending' ? 'Sending…' :
          submitState === 'sent' ? 'Sent ✓' :
          submitState === 'error' ? 'Try again' :
          'Save note'
        }
        onPrimary={() =>
          submitSupportRequest('note', {
            visit_id: data.nextVisit?.id ?? null,
            note: noteText,
          })
        }
      >
        <textarea
          rows={4}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="e.g. Gate code is 4827, dog will be inside."
          className="w-full resize-none rounded-lg border border-[hsl(var(--hairline))] bg-white px-3 py-2 text-sm text-ink"
        />
      </CalmModal>

      <CalmModal
        open={activeModal === 'access'}
        title="Update access"
        subtitle="Gate codes, parking notes, pet info — keep us in the loop."
        onClose={() => setActiveModal(null)}
        primaryLabel={
          submitState === 'sending' ? 'Sending…' :
          submitState === 'sent' ? 'Sent ✓' :
          submitState === 'error' ? 'Try again' :
          'Save changes'
        }
        onPrimary={() =>
          submitSupportRequest('access', {
            gate_code: accessGate,
            parking_notes: accessParking,
            pets: accessPets,
          })
        }
      >
        <div className="space-y-3 text-sm">
          <Field label="Gate code" value={accessGate} onChange={setAccessGate} />
          <Field label="Parking notes" value={accessParking} onChange={setAccessParking} />
          <Field label="Pets" value={accessPets} onChange={setAccessPets} />
        </div>
      </CalmModal>

      <CalmModal
        open={activeModal === 'plan'}
        title="Manage your plan"
        subtitle="Add or remove services, change frequency, pause anytime."
        onClose={() => setActiveModal(null)}
        primaryLabel="Go to Billing"
        onPrimary={() => navigate('/billing')}
      />

      <CalmModal
        open={activeModal === 'payment'}
        title="Payment method"
        subtitle="Manage your card on file."
        onClose={() => setActiveModal(null)}
        primaryLabel="Open billing"
        onPrimary={() => navigate('/billing')}
      />

      <CalmModal
        open={activeModal === 'help'}
        title="Help Center"
        subtitle="We're here. Text, email, or browse common questions."
        onClose={() => setActiveModal(null)}
        primaryLabel="Chat with us"
        onPrimary={() => { setActiveModal(null); openTidyChat({ kind: 'help', step: 'dashboard' }); }}
      >
        <ul className="space-y-2 text-sm text-ink-soft">
          <li>
            💬 <button type="button" onClick={() => { setActiveModal(null); openTidyChat({ kind: 'help', step: 'dashboard' }); }} className="font-semibold text-[hsl(var(--primary))] hover:underline">Chat with us</button>
          </li>
          <li>
            📧 Email:{' '}
            <a href="mailto:hello@jointidy.co" className="font-semibold text-[hsl(var(--primary))] hover:underline">
              hello@jointidy.co
            </a>
          </li>
          <li>🕘 Mon–Sat, 8am–6pm</li>
        </ul>
      </CalmModal>

      <AlertDialog
        open={skipVisit !== null}
        onOpenChange={(open) => {
          if (!open && !skipBusy) setSkipVisit(null);
        }}
      >
        <AlertDialogContent className="border border-[hsl(var(--hairline))]/70 bg-white text-ink">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Skip this visit?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                'We will skip this visit only. Your plan and billing are unchanged, and your next visit goes ahead as normal.'
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={skipBusy}
              className="border border-[hsl(var(--hairline))] bg-white text-ink hover:bg-cream"
            >
              {t('Keep it')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={skipBusy}
              onClick={() => skipVisit && handleSkipVisit(skipVisit)}
              className="bg-[hsl(var(--primary))] text-white hover:bg-[hsl(var(--primary))]/90"
            >
              {skipBusy ? t('Skipping...') : t('Skip this visit')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/* ---------- small helpers ---------- */

function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`motion-card rounded-2xl border border-[hsl(var(--hairline))]/70 bg-white p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  title,
  children,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  title: string;
  children?: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`tactile motion-card text-left rounded-2xl border border-[hsl(var(--hairline))]/70 bg-white p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] ${
        onClick ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
        {icon}
        {label}
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-ink">{title}</div>
      {children}
    </button>
  );
}

function QuickAction({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-2 rounded-xl border border-transparent px-3 py-4 text-center text-sm font-medium text-ink transition hover:border-[hsl(var(--hairline))] hover:bg-cream/50"
    >
      <span className="grid h-9 w-9 place-items-center rounded-full bg-cream text-ink-soft">
        {icon}
      </span>
      {label}
    </button>
  );
}

function Field({
  label,
  defaultValue,
  value,
  onChange,
}: {
  label: string;
  defaultValue?: string;
  value?: string;
  onChange?: (v: string) => void;
}) {
  const controlled = value !== undefined;
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-ink-faint">{label}</span>
      <input
        type="text"
        {...(controlled
          ? { value, onChange: (e) => onChange?.(e.target.value) }
          : { defaultValue })}
        className="w-full rounded-lg border border-[hsl(var(--hairline))] bg-white px-3 py-2 text-ink"
      />
    </label>
  );
}

function ScheduleList({
  visits,
  onSelect,
}: {
  visits: ReturnType<typeof useDashboardData>['upcoming'];
  onSelect: (iso: string) => void;
}) {
  if (visits.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-ink-faint">
        No upcoming visits — we'll keep you posted.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-[hsl(var(--hairline))]/70">
      {visits.map((v) => (
        <li key={v.id}>
          <button
            type="button"
            onClick={() => onSelect(v.visit_date)}
            className="flex w-full items-center justify-between py-3 text-left hover:bg-cream/40"
          >
            <span className="flex items-center gap-3">
              <span className={`h-2 w-2 rounded-full ${SERVICE_DOT_BG[v.service]}`} />
              <span>
                <span className="block text-sm font-semibold text-ink">
                  {serviceLabel(v.service)}
                </span>
                <span className="block text-xs text-ink-soft">
                  {relativeDateLabel(v.visit_date)} · {arrivalWindowLabel(v.time_window)}
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-ink-faint" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function ReferralCard() {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[hsl(var(--hairline))]/70 bg-gradient-to-br from-[hsl(var(--primary))]/8 via-white to-cream p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)]">
      <div className="relative">
        <div className="text-xs font-medium text-ink-soft">Love Tidy?</div>
        <h3 className="mt-1 text-lg font-bold tracking-tight text-ink">{REFERRAL_COPY.headline.en}</h3>
        <p className="mt-1 max-w-[16rem] text-sm text-ink-soft">{REFERRAL_COPY.support.en}</p>
        <Link
          to="/refer"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--primary))] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_22px_-8px_hsl(var(--primary)/0.6)] transition hover:bg-[hsl(var(--primary-deep))]"
        >
          See your referrals <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {/* Minimal gift glyph corner */}
      <div className="absolute -bottom-3 -right-2 text-7xl opacity-90 select-none" aria-hidden>
        🎁
      </div>
    </div>
  );
}
