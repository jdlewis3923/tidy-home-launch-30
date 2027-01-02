import "@/styles/member-utilities.css";
import "@/styles/route-surfaces.css";
import FreeAddonPicker from '@/components/dashboard/FreeAddonPicker';
import FullDetailOrder from '@/components/dashboard/FullDetailOrder';
import { addonQuote, type CatalogAddon } from '@/lib/deep-clean';
import CleaningSizePicker from '@/components/CleaningSizePicker';
import { CLEANING_BANDS, CLEANING_MONTHLY, BILLED_MONTHLY, SHINE_MONTHLY, cleaningSizeFromRange, type CleaningSize, type SizeSelection } from '@/lib/pricing-canon';
/**
 * Tidy — /dashboard/services
 *
 * The redemption surface for the bundle gift plus the self-serve upsell:
 *
 *  1. "Your free add-on this month" — one free premium add-on per month when
 *     the plan carries two or more services (subscriptions.free_addons_per_month).
 *     Redeeming calls attach-addon-to-visit with redeem_free: true, which skips
 *     Stripe entirely. The gift is never a percentage discount.
 *  2. Paid add-ons for the next visit — same function, charged on the next invoice.
 *  3. Add a service — routes through stripe-create-checkout exactly like the
 *     initial plan builder does.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { addonIcon } from '@/lib/addonIcons';
import { ArrowRight, Check, Gift, Loader2, Plus, Sparkles, User, X } from 'lucide-react';
import DashboardTopNav from '@/components/dashboard/DashboardTopNav';
import { McPaidWrap, McServicesPending } from '@/components/member-center/McMemberPages';
import CheckoutShell from '@/components/dashboard/CheckoutShell';
import RouteFallback from '@/components/RouteFallback';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useDashboardData, formatLongDate, serviceLabel } from '@/lib/dashboard-data';
import { useLanguage } from '@/contexts/LanguageContext';
import { startAddServiceCheckout, type CheckoutServiceLine } from '@/lib/checkout';
import { ScopeAcceptChecks, ScopeSummary, SpigotQuestion, allScopeChecked, checkboxText } from '@/components/scope/ServiceScope';
import { groupsFor, recordScopeAcceptance, type ScopeGroup } from '@/lib/serviceScope';
import { trackPreferredProSet, pushEvent } from '@/lib/tracking';
import {
  SERVICE_NAMES,
  SIZE_LABELS,
  SIZE_HELPERS,
  SIZE_PRICES,
  SERVICE_UNIT,
  CLEANING_SURCHARGE,
  LAWN_SURCHARGE,
  LAWN_GRASS_ONLY_NOTE,
  LAWN_OVER_OPTION,
  type CanonService,
  type CanonSize,
} from '@/lib/pricing-canon';
import {
  sizeForCleaning,
  sizeForLawnReconciled,
  sizeForCarCare,
  lawnChoiceLabels,
  lawnChoiceHelpers,
  vehicleClassLabels,
  type Frequency,
  type ServiceType,
  type LawnChoice,
  type VehicleClass,
} from '@/lib/dashboard-pricing';

import { isServiceAvailable } from '@/lib/service-availability';
import { useServiceAvailability } from '@/hooks/useServiceAvailability';

type CatalogRow = {
  addon_key: string;
  display_name: string;
  price_cents: number;
  services: string[];
  lucide_icon: string | null;
  sort_order: number;
  is_specialist: boolean;
  gift_eligible: boolean;
  display_name_es: string | null; description_en: string | null; description_es: string | null;
  estate_bundle_only: boolean; size_prices: unknown; added_minutes: unknown; pro_pay_pct: number; lookup_key: string | null;
};

type ProOption = {
  pro_id: string;
  first_name: string;
  last_name: string;
  high_demand: boolean;
  preferred_by_count: number;
};

type AttachRow = {
  id: string;
  addon_key: string;
  addon_name: string;
  status: string;
  attached_at: string;
  is_free: boolean;
  free_period: string | null;
};

const SERVICE_DB_KEY: Record<CanonService, string> = {
  cleaning: 'cleaning',
  lawn: 'lawn',
  detailing: 'detail',
};

const FREQUENCIES: Frequency[] = ['monthly', 'biweekly', 'weekly'];
const FREQUENCY_LABEL: Record<Frequency, string> = {
  monthly: 'Monthly',
  biweekly: 'Every 2 weeks',
  weekly: 'Weekly',
};


function IconFor({ name }: { name: string | null }) {
  const Cmp = addonIcon(name);
  return <Cmp className="h-4 w-4" />;
}

const currentPeriod = () => new Date().toISOString().slice(0, 7);

function Card({ children, className = '', id }: { children: React.ReactNode; className?: string; id?: string }) {
  return (
    <div
      id={id}
      className={`checkout-card ${className}`}
    >
      {children}
    </div>
  );
}

export default function DashboardServices() {
  const data = useDashboardData();
  const navigate = useNavigate();
  const location = useLocation();
  const preselected = useRef(false);
  const { toast } = useToast();
  const { t, language } = useLanguage();

  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [attaches, setAttaches] = useState<AttachRow[]>([]);
  const [loadingAddons, setLoadingAddons] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [activeService, setActiveService] = useState<CanonService | null>(null);

  // Preferred Pro
  const [proOptions, setProOptions] = useState<ProOption[]>([]);
  const [loadingPros, setLoadingPros] = useState(true);
  const [preferredProId, setPreferredProId] = useState<string | null>(null);
  const [savingPreferredPro, setSavingPreferredPro] = useState(false);

  // Add-a-service state. The size is DERIVED from the same inputs the first
  // plan collects — the server recomputes it and rejects a mismatch, and the
  // square footage is what triggers the surcharge.
  const [newService, setNewService] = useState<CanonService | null>(null);
  const [newFrequency, setNewFrequency] = useState<Frequency>('monthly');
  const [addScopeChecked, setAddScopeChecked] = useState<Partial<Record<ScopeGroup, boolean>>>({});
  const [addSpigot, setAddSpigot] = useState<boolean | null>(null);
  const [newBedrooms, setNewBedrooms] = useState<string>('');
  const [newCleaningRange, setNewCleaningRange] = useState<SizeSelection | null>(null);
  const [newBathrooms, setNewBathrooms] = useState<string>('');
  const [newHomeSqFt, setNewHomeSqFt] = useState<string>('');
  const [newLawnChoice, setNewLawnChoice] = useState<LawnChoice | null>(null);
  const [newTurfSqFt, setNewTurfSqFt] = useState<string>('');
  const [newVehicleClass, setNewVehicleClass] = useState<VehicleClass | null>(null);
  const [startingCheckout, setStartingCheckout] = useState(false);
  const availability = useServiceAvailability();

  const newSqFt =
    newService === 'cleaning'
      ? Number(newHomeSqFt) || 0
      : newService === 'lawn'
        ? Number(newTurfSqFt) || 0
        : 0;

  const newSizeSelection =
    newService === 'cleaning'
      ? newCleaningRange && newBathrooms ? cleaningSizeFromRange(newCleaningRange, Number(newBathrooms)) : null
      : newService === 'lawn'
        ? sizeForLawnReconciled(newLawnChoice, Number(newTurfSqFt) || null)
        : sizeForCarCare(newVehicleClass);

  const newSize: CleaningSize | null =
    typeof newSizeSelection === 'number' ? newSizeSelection : null;

  const newNeedsQuote =
    newSizeSelection === 'quote' ||
    (newService === 'cleaning' && newSqFt > 7000) ||
    (newService === 'lawn' && newSqFt > LAWN_SURCHARGE.maxSqFt);

  const newReady = !!newService && !!newSize && !newNeedsQuote &&
    (newService !== 'cleaning' || newSqFt > 0);

  const resetNewService = (s: CanonService) => {
    setNewService(s);
    setNewFrequency(SERVICE_UNIT[s] === 'per_month' ? 'monthly' : 'biweekly');
    setNewBedrooms('');
    setNewCleaningRange(null);
    setNewBathrooms('');
    setNewHomeSqFt('');
    setNewLawnChoice(null);
    setNewTurfSqFt('');
    setNewVehicleClass(null);
  };


  const sub = data.subscription;
  const planServices = ((sub?.services ?? []) as CanonService[]).filter(Boolean);
  const missingServices = (['cleaning', 'lawn', 'detailing'] as CanonService[]).filter(
    (s) => !planServices.includes(s) && isServiceAvailable(s as unknown as ServiceType) && availability.of(s).dashboard,
  );

  useEffect(() => {
    if (!data.loading && !data.isAuthed) navigate(`/login${location.search ? `?redirect=${encodeURIComponent(location.pathname + location.search)}` : ''}`, { replace: true });
  }, [data.loading, data.isAuthed, navigate, location]);

  // Links from member emails (?add=lawn) open with that service already chosen. Runs once, so a later choice sticks.
  const wanted = new URLSearchParams(location.search).get('add') as CanonService | null;
  const canPreselect = !data.loading && !!sub && !!wanted && missingServices.includes(wanted);
  useEffect(() => {
    if (!canPreselect || !wanted || preselected.current) return;
    preselected.current = true;
    resetNewService(wanted);
    requestAnimationFrame(() => document.getElementById('add-service')?.scrollIntoView({ block: 'start' }));
  }, [canPreselect, wanted]);

  useEffect(() => {
    if (planServices.length && !activeService) setActiveService(planServices[0]);
  }, [planServices, activeService]);

  useEffect(() => {
    if (sub?.preferred_pro_id !== undefined) setPreferredProId(sub?.preferred_pro_id ?? null);
  }, [sub?.preferred_pro_id]);

  useEffect(() => {
    if (!sub?.user_id) return;
    let cancelled = false;
    setLoadingPros(true);
    supabase
      .rpc('get_customer_preferred_pro_options', { p_user_id: sub.user_id })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error) setProOptions((data as ProOption[]) ?? []);
        setLoadingPros(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sub?.user_id]);

  useEffect(() => {
    if (!sub?.user_id) return;
    let cancelled = false;
    const load = async () => {
      const since60 = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
      const [catalogRes, attachRes] = await Promise.all([
        supabase
          .from('addon_catalog')
          .select('addon_key, display_name, display_name_es, description_en, description_es, price_cents, services, lucide_icon, sort_order, is_specialist, gift_eligible, estate_bundle_only, size_prices, added_minutes, pro_pay_pct, lookup_key')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('addon_attaches')
          .select('id, addon_key, addon_name, status, attached_at, is_free, free_period')
          .eq('user_id', sub.user_id)
          .gte('attached_at', since60),
      ]);
      if (cancelled) return;
      setCatalog((catalogRes.data as CatalogRow[]) ?? []);
      setAttaches((attachRes.data as AttachRow[]) ?? []);
      setLoadingAddons(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [sub?.user_id]);

  const targetVisit = data.nextVisit;
  const period = currentPeriod();

  const freeAllowance = Number(sub?.free_addons_per_month ?? 0);
  const freeUsedThisMonth = attaches.filter(
    (a) => a.is_free && a.free_period === period && a.status !== 'removed',
  );
  const freeRemaining = Math.max(freeAllowance - freeUsedThisMonth.length, 0);

  const pendingForVisit = attaches.filter((a) => a.status === 'pending_visit');
  const isAttached = (key: string) => pendingForVisit.some((a) => a.addon_key === key);

  const visibleAddons = useMemo(() => {
    if (!activeService) return [];
    const dbKey = SERVICE_DB_KEY[activeService];
    const size = Number(targetVisit?.size_tier ?? sub?.size_tier ?? sub?.size ?? 0);
    return catalog.filter((a) => a.services.includes(dbKey)).flatMap(a => {
      const q = addonQuote(a as CatalogAddon, size || null, targetVisit?.visit_kind === 'quarterly_deep_clean');
      return q ? [{...a,price_cents:q.cents,display_name:language === 'es' ? a.display_name_es ?? a.display_name : a.display_name}] : [];
    });
  }, [catalog, activeService, targetVisit, sub, language]);

  const giftPool = visibleAddons.filter((a) => a.gift_eligible);

  const attach = async (addon: CatalogRow, free: boolean) => {
    setWorking(addon.addon_key);
    const { data: res, error } = await supabase.functions.invoke('attach-addon-to-visit', {
      body: {
        addon_key: addon.addon_key,
        visit_id: targetVisit?.id,
        jobber_visit_id: targetVisit?.jobber_visit_id ?? undefined,
        visit_date: targetVisit?.visit_date ?? undefined,
        redeem_free: free || undefined,
      },
    });
    setWorking(null);

    if (error || !res?.ok) {
      toast({
        title: t('Could not add'),
        description: res?.stripe_error ?? res?.error ?? error?.message ?? t('Try again in a moment.'),
        variant: 'destructive',
      });
      return;
    }
    setAttaches((prev) => [
      ...prev,
      {
        id: res.attach_id,
        addon_key: addon.addon_key,
        addon_name: addon.display_name,
        status: 'pending_visit',
        attached_at: new Date().toISOString(),
        is_free: !!res.is_free,
        free_period: res.free_period ?? null,
      },
    ]);
    toast({
      title: free ? t('Free add-on redeemed') : t('Added'),
      description: free
        ? `${t(addon.display_name)} — ${t('on us this month.')}`
        : `${t(addon.display_name)} — ${t('on your next invoice.')}`,
    });
  };

  const detach = async (addon: CatalogRow) => {
    const row = pendingForVisit.find((a) => a.addon_key === addon.addon_key);
    if (!row) return;
    setWorking(addon.addon_key);
    const { error } = await supabase.functions.invoke('detach-addon-from-visit', {
      body: { attach_id: row.id },
    });
    setWorking(null);
    if (error) {
      toast({ title: t('Could not remove'), description: error.message, variant: 'destructive' });
      return;
    }
    setAttaches((prev) => prev.filter((a) => a.id !== row.id));
    toast({ title: t('Removed') });
  };

  const savePreferredPro = async (proId: string | null) => {
    if (!sub?.user_id) return;
    setSavingPreferredPro(true);
    const { error } = await supabase
      .from('subscriptions')
      .update({ preferred_pro_id: proId })
      .eq('user_id', sub.user_id);
    setSavingPreferredPro(false);
    if (error) {
      toast({
        title: t('Could not save your preference'),
        description: error.message,
        variant: 'destructive',
      });
      return;
    }
    setPreferredProId(proId);
    const opt = proId ? proOptions.find((p) => p.pro_id === proId) : null;
    trackPreferredProSet({ pro_id: proId, high_demand: opt?.high_demand });
    // The Pro is told once, ever, by the notify-preferred-pro trigger — so this
    // fires only when a Pro is actually named, never on clearing the choice.
    if (proId) pushEvent('preferred_pro_notified', { pro_id: proId, high_demand: opt?.high_demand });
    toast({ title: t('Preference saved') });
  };

  const addScopeGroups: ScopeGroup[] = newService ? groupsFor([newService]) : [];
  const addScopeOk = allScopeChecked(addScopeGroups, addScopeChecked) && (newService !== 'detailing' || addSpigot !== null);
  const addService = async () => {
    if (!newService || !newSize || !newReady || !addScopeOk) return;
    const zip = data.profile?.zip ?? sub?.founding_zip ?? '';
    if (!/^\d{5}$/.test(zip)) {
      toast({
        title: t('We need your ZIP first'),
        description: t('Add your service address in Account, then try again.'),
        variant: 'destructive',
      });
      return;
    }
    setStartingCheckout(true);
    const acc = await recordScopeAcceptance({
      groups: addScopeGroups, language: language === 'es' ? 'es' : 'en', surface: 'upgrade',
      checkboxText: Object.fromEntries(addScopeGroups.map((g) => [g, checkboxText(g, language)])),
    });
    if (acc.ok === false) {
      setStartingCheckout(false);
      toast({ title: t('Could not start checkout'), description: t('Try again in a moment.'), variant: 'destructive' });
      return;
    }
    // Lawn is measured from above before it joins the plan: nothing is billed
    // and no lawn visit is scheduled until Tidy verifies the size.
    if (newService === 'lawn') {
      const { data: res, error } = await supabase.functions.invoke('lawn-plan-change', {
        body: { action: 'request', size: String(newSize), cadence: newFrequency, scope_acceptance_ref: acc.ref },
      });
      setStartingCheckout(false);
      if (error || !res?.ok) {
        toast({ title: t('Could not add lawn'), description: t('Try again in a moment.'), variant: 'destructive' });
        return;
      }
      toast({
        title: t('Lawn requested'),
        description: t("We'll check your lawn size from above and tell you before anything is billed or scheduled."),
      });
      data.refetch();
      return;
    }
    const lines: CheckoutServiceLine[] = [
      {
        service: newService,
        size: newSize,
        frequency: newFrequency,
        sq_ft: newSqFt || null,
      },
    ];
    try {
      await startAddServiceCheckout({
        lines,
        zip,
        lang: language === 'es' ? 'es' : 'en',
        bedrooms: newService === 'cleaning' ? Number(newBedrooms.replace('+', '')) || null : null,
        cleaning_range: newService === 'cleaning' ? newCleaningRange : null,
        bathrooms: newService === 'cleaning' ? Number(newBathrooms.replace('+', '')) || null : null,
        lawn_choice: null,
        vehicle_class: newService === 'detailing' ? newVehicleClass : null,
        scopeRef: acc.ref,
      });
      setStartingCheckout(false);
      toast({
        title: t('Service added'),
        description: t('It will appear on your next combined monthly bill.'),
      });
      data.refetch();
    } catch (err) {
      setStartingCheckout(false);
      toast({
        title: t('Could not start checkout'),
        description: err instanceof Error ? err.message : t('Try again in a moment.'),
        variant: 'destructive',
      });
    }
  };

  if (data.loading) return <RouteFallback />;

  const noPlan = !sub;
  if (noPlan) return <McServicesPending />;

  return (
    <McPaidWrap view="services" titleEn="My services." titleEs="Mis servicios." subtitle={t('Redeem your free add-on, attach extras to your next visit, or add a service.')}>
      <div className="space-y-5">

        {noPlan ? (
          <Card className="text-center">
            <h2 className="text-xl font-bold text-ink">{t('No plan yet.')}</h2>
            <p className="mt-2 text-sm text-ink-soft">
              {t('Set up your home and your add-ons unlock right after.')}
            </p>
            <Link
              to="/dashboard/plan"
              className="checkout-primary mt-5 inline-flex items-center justify-center gap-2"
            >
              {t('set up your home')} <ArrowRight className="h-4 w-4" />
            </Link>
          </Card>
        ) : (
          <div className="space-y-6">
            <FreeAddonPicker />
            <FullDetailOrder />

            {/* ---------------- Paid add-ons ---------------- */}
            <Card>
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <Sparkles className="h-4 w-4 text-[hsl(var(--primary))]" />
                  {t('Add to your next visit')}
                </h2>
                {targetVisit && (
                  <p className="text-sm text-ink-soft">
                    {serviceLabel(targetVisit.service)} · {formatLongDate(targetVisit.visit_date)}
                  </p>
                )}
              </div>

              {planServices.length > 1 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {planServices.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setActiveService(s)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        activeService === s ? 'bg-ink text-white' : 'bg-cream text-ink-soft hover:bg-cream-deep/40'
                      }`}
                    >
                      {SERVICE_NAMES[s]}
                    </button>
                  ))}
                </div>
              )}

              {loadingAddons ? (
                <div className="mt-5 flex items-center gap-2 text-ink-soft">
                  <Loader2 className="h-4 w-4 animate-spin" /> {t('Loading…')}
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleAddons.map((addon) => {
                    const added = isAttached(addon.addon_key);
                    return (
                      <div
                        key={addon.addon_key}
                        className={`rounded-2xl border p-4 transition ${
                          added
                            ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))]/5'
                            : 'border-[hsl(var(--hairline))] bg-white hover:border-[hsl(var(--primary))]/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[hsl(var(--primary))]">
                              <IconFor name={addon.lucide_icon} />
                              <span className="text-sm font-semibold text-ink">{t(addon.display_name)}</span>
                            </div>
                            <div className="mt-1 text-sm text-ink-soft">
                              ${(addon.price_cents / 100).toFixed(0)}
                              {addon.is_specialist && (
                                <span className="ml-2 text-[11px] text-ink-faint">{t('scheduled separately')}</span>
                              )}
                            </div>
                          </div>
                          {added ? (
                            <button
                              type="button"
                              disabled={working === addon.addon_key}
                              onClick={() => detach(addon)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[hsl(var(--hairline))] px-2 py-1 text-xs font-semibold text-ink-soft hover:text-ink"
                            >
                              {working === addon.addon_key ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <X className="h-3 w-3" />
                              )}
                              {t('Remove')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={working === addon.addon_key}
                              onClick={() => attach(addon, false)}
                              className="inline-flex items-center gap-1 rounded-lg bg-ink px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-ink-soft disabled:opacity-60"
                            >
                              {working === addon.addon_key ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Plus className="h-3 w-3" />
                              )}
                              {t('Add')}
                            </button>
                          )}
                        </div>
                        {added && (
                          <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-[hsl(var(--primary))]/10 px-2 py-0.5 text-[10px] font-semibold text-[hsl(var(--primary))]">
                            <Check className="h-3 w-3" /> {t('Added')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              <p className="mt-4 text-[11px] text-ink-faint">
                {t('Charged on your next invoice · remove any time before the visit')}
              </p>
            </Card>

            {/* ---------------- Preferred Pro ---------------- */}
            <Card>
              <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                <User className="h-4 w-4 text-[hsl(var(--primary))]" />
                {t('Preferred Pro')}
              </h2>
              <p className="mt-2 text-sm text-ink-soft">
                {t("Choose a Tidy Pro for this service whenever possible. A regular Pro for each service, visit after visit.")}
              </p>

              {loadingPros ? (
                <div className="mt-4 flex items-center gap-2 text-ink-soft">
                  <Loader2 className="h-4 w-4 animate-spin" /> {t('Loading Pros…')}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <select
                    value={preferredProId ?? ''}
                    onChange={(e) => savePreferredPro(e.target.value || null)}
                    disabled={savingPreferredPro}
                    className="w-full max-w-sm rounded-xl border border-[hsl(var(--hairline))] bg-white px-3 py-2.5 text-sm font-medium text-ink focus:border-ink focus:outline-none disabled:opacity-60"
                  >
                    <option value="">{t('No preference (fastest scheduling)')}</option>
                    {proOptions.map((p) => (
                      <option key={p.pro_id} value={p.pro_id}>
                        {p.first_name} {p.last_name}
                        {p.high_demand ? ` ${t('— high demand, limited times')}` : ''}
                      </option>
                    ))}
                  </select>

                  {preferredProId && (
                    <p className="rounded-xl bg-cream/50 p-3 text-xs text-ink-soft">
                      {t(
                        "We'll send {name} whenever we can. Requesting a specific Pro can mean fewer available times, and if they're booked or out we'll send another Tidy Pro rather than push your visit.",
                      ).replace(
                        '{name}',
                        proOptions.find((p) => p.pro_id === preferredProId)?.first_name ?? '',
                      )}
                    </p>
                  )}
                </div>
              )}
            </Card>

            {/* ---------------- Add a service ---------------- */}
            <Card id="add-service">
              <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                <Plus className="h-4 w-4 text-[hsl(var(--primary))]" />
                {t('Add a service')}
              </h2>

              {missingServices.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">
                  {t('You already have all three services. Nice.')}
                </p>
              ) : (
                <>
                  <p className="mt-2 text-sm text-ink-soft">
                    {t('Two services earn one free premium add-on a month. Three earn two.')}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {missingServices.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => resetNewService(s)}

                        className={`rounded-xl border-2 px-4 py-2 text-sm font-semibold transition ${
                          newService === s
                            ? 'border-ink bg-ink text-white'
                            : 'border-[hsl(var(--hairline))] bg-white text-ink hover:border-ink/40'
                        }`}
                      >
                        {SERVICE_NAMES[s]}
                      </button>
                    ))}
                  </div>

                  {newService && (
                    <div className="mt-5 space-y-5">
                      {newService === 'cleaning' && (
                        <div className="space-y-3">
                          <CleaningSizePicker value={newCleaningRange} onChange={value => { setNewCleaningRange(value); setNewHomeSqFt(String(value === 'quote' ? 7001 : CLEANING_BANDS.find(b => b.size === value)?.maxSqFt ?? '')); }} />
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="block text-xs font-medium text-ink-soft">
                              {t('Bathrooms')} *
                              <select
                                value={newBathrooms}
                                onChange={(e) => setNewBathrooms(e.target.value)}
                                className="mt-1 min-h-[44px] w-full rounded-xl border border-[hsl(var(--hairline))] bg-white px-3 text-sm text-ink"
                              >
                                <option value="">{t('Select')}</option>
                                {['1', '1.5', '2', '2.5', '3', '3.5', '4', '5', '5.5', '6', '6.5', '7'].map((v) => (
                                  <option key={v} value={v}>{v}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <p className="text-[11px] text-ink-faint">
                            {language === 'es' ? 'Verificamos el tamaño antes de cobrar. Cualquier aumento requiere tu aprobación.' : 'We verify the size before billing. Any increase needs your approval.'}
                          </p>
                        </div>
                      )}

                      {newService === 'lawn' && (
                        <div className="space-y-3">
                          <h3 className="text-sm font-semibold text-ink-soft">{t('Your yard')}</h3>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {(['small', 'standard', 'large'] as LawnChoice[]).map((choice) => (
                              <button
                                key={choice}
                                type="button"
                                aria-pressed={newLawnChoice === choice}
                                onClick={() => setNewLawnChoice(choice)}
                                className={`min-h-[44px] rounded-xl border-2 p-3 text-left text-sm font-semibold transition ${
                                  newLawnChoice === choice
                                    ? 'border-ink bg-ink text-white'
                                    : 'border-[hsl(var(--hairline))] bg-white text-ink hover:border-ink/40'
                                }`}
                              >
                                {t(lawnChoiceLabels[choice])}
                                <span className={`mt-0.5 block text-[11px] font-normal ${newLawnChoice === choice ? 'text-white/75' : 'text-ink-faint'}`}>
                                  {t(lawnChoiceHelpers[choice])}
                                </span>
                              </button>
                            ))}
                          </div>
                          <p className="text-[12px] leading-relaxed text-ink-soft">{t(LAWN_GRASS_ONLY_NOTE)}</p>
                          <a
                            href="/founding?service=lawn&size=custom"
                            className="block rounded-xl border border-dashed border-[hsl(var(--hairline))] px-3 py-3 text-sm font-semibold text-ink-soft hover:border-ink"
                          >
                            {t(LAWN_OVER_OPTION)} →
                          </a>
                        </div>
                      )}

                      {newService === 'detailing' && (
                        <label className="block text-xs font-medium text-ink-soft">
                          {t('What do you drive?')} *
                          <select
                            value={newVehicleClass ?? ''}
                            onChange={(e) => setNewVehicleClass((e.target.value || null) as VehicleClass | null)}
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[hsl(var(--hairline))] bg-white px-3 text-sm text-ink"
                          >
                            <option value="">{t('Select')}</option>
                            {(Object.keys(vehicleClassLabels) as VehicleClass[]).map((vc) => (
                              <option key={vc} value={vc}>{vehicleClassLabels[vc]}</option>
                            ))}
                          </select>
                        </label>
                      )}

                      {newSize && !newNeedsQuote && (
                        <div className="rounded-xl border border-[hsl(var(--hairline))] bg-cream p-3">
                          <div className="text-sm font-semibold text-ink">
                            {newService === 'cleaning' ? CLEANING_BANDS.find(b => b.size === newSize)?.name : SIZE_LABELS[newService][newSize as CanonSize]}
                          </div>
                          <div className="text-[11px] text-ink-faint">
                            {newService === 'cleaning' ? CLEANING_BANDS.find(b => b.size === newSize)?.range : SIZE_HELPERS[newService][newSize as CanonSize]}
                          </div>
                          <div className="mt-1 text-sm font-bold tabular-nums text-ink">
                            ${newService === 'cleaning' ? CLEANING_MONTHLY[newSize][newFrequency] : SIZE_PRICES[newService][newSize as CanonSize]}
                            <span className="text-[11px] font-medium">
                              {SERVICE_UNIT[newService] === 'per_month' ? t('/mo') : t('/visit')}
                            </span>
                          </div>
                        </div>
                      )}

                      {newNeedsQuote && (
                        <p className="rounded-xl border border-[hsl(var(--hairline))] bg-cream p-3 text-[11px] text-ink-soft">
                          {t('This one we quote by hand. Message us and we’ll price it for you.')}
                        </p>
                      )}


                      {SERVICE_UNIT[newService] === 'per_visit' && (
                        <div>
                          <h3 className="text-sm font-semibold text-ink-soft">{t('How often')}</h3>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {FREQUENCIES.map((f) => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => setNewFrequency(f)}
                                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                                  newFrequency === f
                                    ? 'bg-ink text-white'
                                    : 'bg-cream text-ink-soft hover:bg-cream-deep/40'
                                }`}
                              >
                                {t(FREQUENCY_LABEL[f])}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {addScopeGroups.map((g) => (
                        <div key={g} className="rounded-xl border border-hairline bg-white p-4">
                          <ScopeSummary compact group={g} monthlyLawn={g === 'lawn' && newFrequency === 'monthly'} weekly={g === 'cleaning' ? newFrequency === 'weekly' : undefined} />
                        </div>
                      ))}
                      {newService === 'detailing' && <SpigotQuestion value={addSpigot} onChange={setAddSpigot} />}
                      <ScopeAcceptChecks groups={addScopeGroups} checked={addScopeChecked} onChange={setAddScopeChecked} cleaningSize={newSize} />
                      {newSize && !newNeedsQuote && (() => {
                        // Owner brief (Jan 1 2027): show the new recurring charge, when it starts and the terms before confirming. Canon prices only.
                        const addMonthly = newService === 'cleaning' ? CLEANING_MONTHLY[newSize][newFrequency] : newService === 'lawn' ? BILLED_MONTHLY.lawn[newSize as CanonSize][newFrequency] : SHINE_MONTHLY[newSize as CanonSize];
                        const current = Math.round((sub?.monthly_total_cents ?? 0) / 100);
                        const next = sub?.next_billing_date ?? sub?.current_period_end ?? null;
                        const when = next ? formatLongDate(String(next).slice(0, 10)) : null;
                        const es = language === 'es';
                        return <div className="rounded-xl border border-[hsl(var(--hairline))] bg-white p-3 text-sm text-ink" data-testid="add-service-summary">
                          <div className="flex justify-between"><span>{es ? 'Este servicio' : 'This service'}</span><b className="tabular-nums">+${addMonthly}{es ? '/mes' : '/mo'}</b></div>
                          <div className="flex justify-between"><span>{es ? 'Tu plan hoy' : 'Your plan today'}</span><span className="tabular-nums">${current}{es ? '/mes' : '/mo'}</span></div>
                          <div className="mt-1 flex justify-between border-t border-[hsl(var(--hairline))] pt-1"><b>{es ? 'Nuevo total mensual' : 'New monthly total'}</b><b className="tabular-nums">${current + addMonthly}{es ? '/mes' : '/mo'}</b></div>
                          <p className="mt-2 text-[11px] text-ink-soft">{newService === 'lawn'
                            ? (es ? 'La grama se mide antes de facturar: nada se cobra ni se programa hasta que confirmemos el tamaño contigo.' : 'Lawn is measured first: nothing is billed or scheduled until we confirm the size with you.')
                            : (es ? `Se cobra desde tu próxima factura${when ? ` (${when})` : ''}, sin cargo parcial hoy. Mes a mes, cancela cuando quieras.` : `Billed from your next bill${when ? ` (${when})` : ''}, with no partial charge today. Month to month, cancel anytime.`)}</p>
                        </div>;
                      })()}
                      <button
                        type="button"
                        disabled={startingCheckout || !newReady || !addScopeOk}
                        onClick={addService}
                        className="checkout-primary inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
                      >
                        {startingCheckout ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ArrowRight className="h-4 w-4" />
                        )}
                        {t('Add to my subscription')}
                      </button>
                      <p className="text-[11px] text-ink-faint">
                        {t('Prices are the same as your first plan. It appears on your next combined monthly bill.')}
                      </p>
                    </div>
                  )}
                </>
              )}
            </Card>
          </div>
        )}
      </div>
    </McPaidWrap>
  );
}
