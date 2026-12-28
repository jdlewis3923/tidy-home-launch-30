import { arrivalWindowLabel } from '@/lib/arrival-windows';
/**
 * "Add to your next visit" panel — pinned at top of /dashboard when a visit
 * is within 14 days. Suppression rules per spec.
 *
 * Source of truth for add-ons: public.addon_catalog (DB-joined on services array
 * containing the customer's service tier).
 */
import { useEffect, useMemo, useState } from 'react';
import { Plus, Check, X, Loader2, Sparkles } from 'lucide-react';
import { addonIcon } from '@/lib/addonIcons';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/contexts/LanguageContext';
import { addonOverlapConflict, OVERLAP_MESSAGE, type OverlapConflict } from '@/lib/addon-overlap';
import type { AddonService } from '@/lib/addon-catalog';
import { SERVICE_LABELS } from '@/lib/addon-catalog';
import { formatLongDate } from '@/lib/dashboard-data';
import AddonCelebration from '@/components/dashboard/AddonCelebration';

type Visit = { id: string; visit_date: string; service: string; time_window: string | null; jobber_visit_id: string | null };
type AttachRow = { id: string; addon_key: string; status: string; attached_at: string };
type CatalogRow = {
  addon_key: string;
  display_name: string;
  price_cents: number;
  services: string[];
  lucide_icon: string | null;
  sort_order: number;
};

interface Props {
  userId: string;
  services: AddonService[];
  nextVisit: Visit | null;
  nextNextVisit: Visit | null;
}


// Customer-facing "detailing" tab maps to catalog "detail" service.
const SERVICE_DB_KEY: Record<AddonService, string> = {
  cleaning: 'cleaning',
  lawn: 'lawn',
  detailing: 'detail',
};

function IconFor({ name }: { name: string | null }) {
  const Cmp = addonIcon(name);
  return <Cmp className="h-4 w-4" />;
}

function daysUntil(iso: string): number {
  const target = new Date(iso + 'T00:00:00').getTime();
  return Math.floor((target - Date.now()) / (24 * 60 * 60 * 1000));
}

export default function AddToNextVisitPanel({ userId, services, nextVisit, nextNextVisit }: Props) {
  const { toast } = useToast();
  const { t, language } = useLanguage();
  const es = language === 'es';
  const [attaches, setAttaches] = useState<AttachRow[]>([]);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingAddon, setPendingAddon] = useState<CatalogRow | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [activeService, setActiveService] = useState<AddonService | null>(services[0] ?? null);
  const [celebration, setCelebration] = useState<{ show: boolean; label: string }>({ show: false, label: '' });

  useEffect(() => {
    const load = async () => {
      const since60 = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
      const dbServiceKeys = services.map(s => SERVICE_DB_KEY[s]);
      const [attachRes, catalogRes] = await Promise.all([
        supabase
          .from('addon_attaches')
          .select('id, addon_key, status, attached_at')
          .eq('user_id', userId)
          .gte('attached_at', since60),
        supabase
          .from('addon_catalog' as any)
          .select('addon_key, display_name, price_cents, services, lucide_icon, sort_order')
          .eq('is_active', true)
          .overlaps('services', dbServiceKeys)
          .order('sort_order', { ascending: true }),
      ]);
      setAttaches((attachRes.data as AttachRow[]) ?? []);
      setCatalog(((catalogRes.data as unknown) as CatalogRow[]) ?? []);
      setLoading(false);
    };
    load();
  }, [userId, services]);

  // Decide which visit to target: if next visit is < 24h out, point at the one after.
  const targetVisit: Visit | null = useMemo(() => {
    if (!nextVisit) return null;
    return daysUntil(nextVisit.visit_date) < 1 ? nextNextVisit : nextVisit;
  }, [nextVisit, nextNextVisit]);

  if (!targetVisit) return null;
  if (daysUntil(targetVisit.visit_date) > 14) return null;

  const visitService = (targetVisit.service as AddonService);
  const effectiveActive = services.length === 1
    ? services[0]
    : (activeService ?? (services.includes(visitService) ? visitService : services[0]));

  const activeDbKey = SERVICE_DB_KEY[effectiveActive];
  const visibleAddons = catalog
    .filter(a => a.services.includes(activeDbKey))
    .slice(0, 6);

  const pendingForVisit = attaches.filter(a => a.status === 'pending_visit');
  const pendingCount = pendingForVisit.length;
  const isAlreadyAdded = (key: string) => pendingForVisit.some(a => a.addon_key === key);
  // One task, one charge: an add-on the visit's Full Deep Clean already covers can't be bought again.
  const pendingKeys = pendingForVisit.map(a => a.addon_key);
  const overlapFor = (key: string) => { const c = addonOverlapConflict(key, pendingKeys); return c === 'addon_duplicate' ? null : c; };
  const overlapText = (c: Exclude<OverlapConflict, null>) => OVERLAP_MESSAGE[c][es ? 1 : 0];

  const confirm = async () => {
    if (!pendingAddon) return;
    setWorking(pendingAddon.addon_key);
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) { setWorking(null); setPendingAddon(null); return; }

    const { data, error } = await supabase.functions.invoke('attach-addon-to-visit', {
      body: {
        addon_key: pendingAddon.addon_key,
        visit_id: targetVisit.id,
        jobber_visit_id: targetVisit.jobber_visit_id ?? undefined,
        visit_date: targetVisit.visit_date,
      },
    });

    setWorking(null);
    setPendingAddon(null);

    if (error || !data?.ok) {
      let code: string | undefined = data?.error;
      if (!code && error) { try { code = (await (error as { context?: Response }).context?.json())?.error; } catch { /* keep generic */ } }
      const known = code && code in OVERLAP_MESSAGE ? OVERLAP_MESSAGE[code as Exclude<OverlapConflict, null>][es ? 1 : 0] : null;
      toast({
        title: 'Could not add',
        description: known ?? data?.stripe_error ?? code ?? error?.message ?? 'Try again in a moment.',
        variant: 'destructive',
      });
      return;
    }
    toast({ title: 'Added ✓', description: `${t(pendingAddon.display_name)} on your next invoice.` });
    setAttaches(prev => [...prev, { id: data.attach_id, addon_key: pendingAddon.addon_key, status: 'pending_visit', attached_at: new Date().toISOString() }]);
    setCelebration({ show: true, label: t(pendingAddon.display_name) });
  };

  const remove = async (addon: CatalogRow) => {
    const row = pendingForVisit.find(a => a.addon_key === addon.addon_key);
    if (!row) return;
    setWorking(addon.addon_key);
    const { error } = await supabase.functions.invoke('detach-addon-from-visit', { body: { attach_id: row.id } });
    setWorking(null);
    if (error) {
      toast({ title: 'Could not remove', description: error.message, variant: 'destructive' });
      return;
    }
    setAttaches(prev => prev.filter(a => a.id !== row.id));
    toast({ title: 'Removed' });
  };

  return (
    <section id="add-to-next-visit" className="relative mx-auto mt-6 max-w-[1280px] px-6">
      <div className="rounded-3xl border border-[hsl(var(--hairline))] bg-white p-6 shadow-[0_4px_20px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
            <Sparkles className="h-4 w-4 text-[hsl(var(--primary))]" />
            Add to your next visit
          </h2>
          <p className="text-sm text-ink-soft">
            {SERVICE_LABELS[visitService] ?? 'Visit'} · {formatLongDate(targetVisit.visit_date)} · {arrivalWindowLabel(targetVisit.time_window)}
          </p>
        </div>

        {pendingCount >= 3 ? (
          <div className="mt-4 rounded-xl bg-cream/40 p-4 text-sm text-ink-soft">
            You're set for {formatLongDate(targetVisit.visit_date)}. {pendingCount} add-ons attached.
          </div>
        ) : (
          <>
            {services.length > 1 && (
              <div className="mt-4 flex gap-2">
                {services.map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setActiveService(s)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      effectiveActive === s
                        ? 'bg-ink text-white'
                        : 'bg-cream text-ink-soft hover:bg-cream-deep/40'
                    }`}
                  >
                    {SERVICE_LABELS[s]}
                  </button>
                ))}
              </div>
            )}

            {loading ? (
              <div className="mt-6 flex items-center gap-2 text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {visibleAddons.map(addon => {
                  const added = isAlreadyAdded(addon.addon_key);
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
                          <div className="mt-1 text-sm text-ink-soft">${(addon.price_cents / 100).toFixed(0)}</div>
                        </div>
                        {added ? (
                          <button
                            type="button"
                            disabled={working === addon.addon_key}
                            onClick={() => remove(addon)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[hsl(var(--hairline))] px-2 py-1 text-xs font-semibold text-ink-soft hover:text-ink"
                          >
                            {working === addon.addon_key ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
                            Remove
                          </button>
                        ) : overlapFor(addon.addon_key) ? (
                          <span className="max-w-[9rem] text-right text-[11px] font-semibold leading-tight text-ink-soft">{overlapText(overlapFor(addon.addon_key)!)}</span>
                        ) : (
                          <button
                            type="button"
                            disabled={working === addon.addon_key}
                            onClick={() => setPendingAddon(addon)}
                            className="inline-flex items-center gap-1 rounded-lg bg-ink px-2.5 py-1 text-xs font-semibold text-white hover:bg-ink-soft disabled:opacity-60"
                          >
                            <Plus className="h-3 w-3" /> Add
                          </button>
                        )}
                      </div>
                      {added && (
                        <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-[hsl(var(--primary))]/10 px-2 py-0.5 text-[10px] font-semibold text-[hsl(var(--primary))]">
                          <Check className="h-3 w-3" /> Added
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <p className="mt-4 text-[11px] text-ink-faint">
              Charged on your next invoice · cancel anytime before visit
            </p>
          </>
        )}
      </div>

      {/* Confirm modal */}
      {pendingAddon && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4">
          <div className="max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-ink">
              Add {t(pendingAddon.display_name)} to your {formatLongDate(targetVisit.visit_date)} visit?
            </h3>
            <p className="mt-2 text-sm text-ink-soft">
              ${(pendingAddon.price_cents / 100).toFixed(0)} will be added to your next invoice. You can remove it any time before the visit.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingAddon(null)}
                disabled={!!working}
                className="rounded-lg border border-[hsl(var(--hairline))] px-4 py-2 text-sm font-medium text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={!!working}
                className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink-soft disabled:opacity-60"
              >
                {working ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AddonCelebration
        show={celebration.show}
        label={celebration.label}
        onDone={() => setCelebration({ show: false, label: '' })}
      />
    </section>
  );
}
