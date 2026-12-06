import "@/styles/area-utilities.css";
import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Loader2, Plus, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { scopeCoverageGaps, type ProChecklistItem } from "../../supabase/functions/_shared/pro-visit-notes";

type ScopeRow = { id: string; service: string; section: string; text_en: string; active: boolean };
const SERVICE_ORDER = ["arrive", "cleaning", "cleaning_deep", "lawn", "car_wash", "car_detail", "finish"];
const serviceLabel = (service: string) => service.startsWith("addon:") ? `Add-on · ${service.slice(6).replace(/_/g, " ")}` : service.replace(/_/g, " ");

export default function AdminProChecklists() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const qc = useQueryClient();
  const [items, setItems] = useState<ProChecklistItem[]>([]);
  const [filter, setFilter] = useState("all");
  const [saving, setSaving] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["admin-pro-checklists"],
    enabled: !!hasRole,
    queryFn: async () => {
      const [{ data: checklist, error: checklistError }, { data: scope, error: scopeError }] = await Promise.all([
        supabase.from("pro_checklist_items").select("*").order("service").order("section").order("sort_order"),
        supabase.from("service_scope").select("id,service,section,text_en,active").eq("active", true).eq("section", "included"),
      ]);
      if (checklistError) throw checklistError;
      if (scopeError) throw scopeError;
      return { checklist: (checklist ?? []) as ProChecklistItem[], scope: (scope ?? []) as ScopeRow[] };
    },
  });
  useEffect(() => { if (query.data) setItems(query.data.checklist); }, [query.data]);
  const services = useMemo(() => [...new Set(items.map((item) => item.service))].sort((a, b) => {
    const ai = SERVICE_ORDER.indexOf(a); const bi = SERVICE_ORDER.indexOf(b);
    if (ai >= 0 || bi >= 0) return (ai < 0 ? 100 : ai) - (bi < 0 ? 100 : bi);
    return a.localeCompare(b);
  }), [items]);
  const visible = filter === "all" ? items : items.filter((item) => item.service === filter);
  const gaps = useMemo(() => query.data ? scopeCoverageGaps(query.data.scope, items) : [], [query.data, items]);

  if (isLoading) return <main className="p-8 text-sm text-muted-foreground">Loading…</main>;
  if (!hasRole) return <Navigate to="/login" replace />;

  const update = (id: string | undefined, key: keyof ProChecklistItem, value: string | number | boolean) => {
    if (!id) return;
    setItems((current) => current.map((item) => item.id === id ? { ...item, [key]: value } : item));
  };
  const save = async (item: ProChecklistItem) => {
    if (!item.id) return;
    setSaving(item.id);
    const payload = { ...item, updated_at: new Date().toISOString() } as never;
    const { error } = await supabase.from("pro_checklist_items").upsert(payload);
    setSaving(null);
    if (error) { toast({ title: "Not saved", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Checklist item saved", description: "Future shift notes will refresh automatically." });
    await qc.invalidateQueries({ queryKey: ["admin-pro-checklists"] });
  };
  const add = () => {
    const service = filter === "all" ? "cleaning" : filter;
    const item: ProChecklistItem = {
      id: crypto.randomUUID(), service, section: service === "arrive" ? "Arrive" : service === "finish" ? "Finish" : "Add-on",
      sort_order: Math.max(-1, ...items.filter((row) => row.service === service).map((row) => row.sort_order)) + 1,
      title_en: "", howto_en: "", title_es: "", howto_es: "", photo_required: false, active: true,
    };
    setItems((current) => [item, ...current]);
  };

  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:px-8">
      <Helmet><title>Pro Checklists | Tidy Admin</title></Helmet>
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <Link to="/admin" className="text-sm text-muted-foreground hover:underline">← Admin</Link>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-foreground">Pro visit checklists</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">English and Spanish instructions rendered inside each Connecteam shift. Customer-facing scope remains the inclusion source of truth.</p>
        </header>

        {query.isLoading ? <div className="flex items-center gap-2 py-12 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading checklists…</div> : <>
          <section className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-muted-foreground"><strong className="text-foreground">{items.length}</strong> items · {items.filter((item) => item.photo_required).length} photo requirements</div>
              <Button type="button" onClick={add}><Plus className="h-4 w-4" /> Add item</Button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {["all", ...services].map((service) => <button key={service} type="button" onClick={() => setFilter(service)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${filter === service ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground"}`}>{service === "all" ? "All" : serviceLabel(service)}</button>)}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 text-lg font-bold text-foreground"><AlertTriangle className="h-5 w-5" /> Scope coverage</h2>
            {gaps.length === 0 ? <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><Check className="h-4 w-4" /> Every active customer-facing included line has operational checklist coverage.</p> : <ul className="mt-3 space-y-2">{gaps.map((gap) => <li key={gap.id} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground"><strong>{gap.service}</strong> · {gap.text_en}<span className="ml-2 text-xs text-muted-foreground">{Math.round(gap.coverage * 100)}% token coverage</span></li>)}</ul>}
          </section>

          <section className="space-y-4">
            {visible.map((item) => <article key={item.id} className="rounded-xl border border-border bg-card p-4">
              <div className="grid gap-3 md:grid-cols-[1.2fr_1fr_90px_auto_auto]">
                <label className="text-xs font-semibold text-muted-foreground">Service<select value={item.service} onChange={(event) => update(item.id, "service", event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">{(services.includes(item.service) ? services : [item.service, ...services]).map((service) => <option key={service} value={service}>{serviceLabel(service)}</option>)}</select></label>
                <label className="text-xs font-semibold text-muted-foreground">Section<input value={item.section} onChange={(event) => update(item.id, "section", event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground" /></label>
                <label className="text-xs font-semibold text-muted-foreground">Order<input type="number" value={item.sort_order} onChange={(event) => update(item.id, "sort_order", Number(event.target.value))} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground" /></label>
                <label className="flex items-end gap-2 pb-2 text-sm text-foreground"><input type="checkbox" checked={item.photo_required} onChange={(event) => update(item.id, "photo_required", event.target.checked)} /> Photo</label>
                <label className="flex items-end gap-2 pb-2 text-sm text-foreground"><input type="checkbox" checked={item.active} onChange={(event) => update(item.id, "active", event.target.checked)} /> Active</label>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="space-y-2"><h3 className="text-sm font-bold text-foreground">English</h3><input aria-label="English title" placeholder="Title" value={item.title_en} onChange={(event) => update(item.id, "title_en", event.target.value)} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground" /><textarea aria-label="English instructions" placeholder="One-line how-to" rows={3} value={item.howto_en} onChange={(event) => update(item.id, "howto_en", event.target.value)} className="w-full rounded-md border border-input bg-background p-3 text-sm text-foreground" /></div>
                <div className="space-y-2"><h3 className="text-sm font-bold text-foreground">Español</h3><input aria-label="Spanish title" placeholder="Título" value={item.title_es} onChange={(event) => update(item.id, "title_es", event.target.value)} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground" /><textarea aria-label="Spanish instructions" placeholder="Instrucciones en una línea" rows={3} value={item.howto_es} onChange={(event) => update(item.id, "howto_es", event.target.value)} className="w-full rounded-md border border-input bg-background p-3 text-sm text-foreground" /></div>
              </div>
              <div className="mt-3 flex justify-end"><Button type="button" variant="outline" disabled={saving === item.id || !item.title_en.trim() || !item.title_es.trim()} onClick={() => void save(item)}>{saving === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save item</Button></div>
            </article>)}
          </section>
        </>}
      </div>
    </main>
  );
}
