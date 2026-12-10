/** Admin editor for the thin trust strip on /founding. Verifiable facts only: `trustItemIssue` refuses the rest. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { trustItemIssue, type TrustItem } from "@/lib/trustMarquee";

const field = "min-h-[40px] w-full rounded-md border border-border bg-background px-3 text-sm";

export default function TrustMarqueeEditor() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Record<string, Partial<TrustItem>>>({});
  const [fresh, setFresh] = useState({ label_en: "", label_es: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const rows = useQuery({
    queryKey: ["admin-trust-marquee"],
    queryFn: async () => {
      const { data, error } = await supabase.from("trust_marquee").select("id, label_en, label_es, sort_order, is_active").order("sort_order");
      if (error) throw error;
      return data as TrustItem[];
    },
  });
  const done = () => { qc.invalidateQueries({ queryKey: ["admin-trust-marquee"] }); qc.invalidateQueries({ queryKey: ["trust-marquee"] }); };
  const fail = (message: string) => toast({ title: "Could not save", description: message, variant: "destructive" });
  const save = async (row: TrustItem, patch: Partial<TrustItem>) => {
    const next = { ...row, ...patch };
    const issue = trustItemIssue(next.label_en) || trustItemIssue(next.label_es);
    if (issue) return fail(issue);
    setBusy(row.id);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from("trust_marquee").update({ label_en: next.label_en.trim(), label_es: next.label_es.trim(), sort_order: next.sort_order, is_active: next.is_active, updated_at: new Date().toISOString(), updated_by: auth.user?.id ?? null }).eq("id", row.id);
    setBusy(null);
    if (error) return fail(error.message);
    setDraft(d => { const n = { ...d }; delete n[row.id]; return n; });
    done();
  };
  const add = async () => {
    const issue = trustItemIssue(fresh.label_en) || trustItemIssue(fresh.label_es);
    if (issue) return fail(issue);
    setBusy("new");
    const last = Math.max(0, ...(rows.data ?? []).map(r => r.sort_order));
    const { error } = await supabase.from("trust_marquee").insert({ label_en: fresh.label_en.trim(), label_es: fresh.label_es.trim(), sort_order: last + 10 });
    setBusy(null);
    if (error) return fail(error.message);
    setFresh({ label_en: "", label_es: "" }); done();
  };
  const remove = async (row: TrustItem) => {
    setBusy(row.id);
    const { error } = await supabase.from("trust_marquee").delete().eq("id", row.id);
    setBusy(null);
    if (error) return fail(error.message);
    done();
  };
  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-6 shadow-sm" data-testid="trust-marquee-editor">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">Founding page</div>
      <h2 className="mt-1 text-xl font-semibold">Trust strip</h2>
      <p className="mt-1 text-sm text-muted-foreground">The thin moving line at the top of /founding. Only facts a visitor can check: no prices, no other company names, no words like new, easy, best, #1 or cheaper.</p>
      {rows.isError && <p role="alert" className="mt-3 text-sm text-destructive">Couldn't load the list: {(rows.error as Error).message}</p>}
      <ul className="mt-4 divide-y divide-border">
        {(rows.data ?? []).map(row => {
          const d = { ...row, ...draft[row.id] };
          const dirty = !!draft[row.id];
          const edit = (patch: Partial<TrustItem>) => setDraft(o => ({ ...o, [row.id]: { ...o[row.id], ...patch } }));
          return (
            <li key={row.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_1fr_72px_auto] sm:items-center">
              <input aria-label="English" className={field} maxLength={40} value={d.label_en} onChange={e => edit({ label_en: e.target.value })} />
              <input aria-label="Spanish" className={field} maxLength={48} value={d.label_es} onChange={e => edit({ label_es: e.target.value })} />
              <input aria-label="Order" type="number" className={field} value={d.sort_order} onChange={e => edit({ sort_order: Number(e.target.value) || 0 })} />
              <div className="flex items-center gap-3">
                <Switch aria-label={`Show ${row.label_en}`} checked={row.is_active} disabled={busy === row.id} onCheckedChange={v => save(row, { ...draft[row.id], is_active: !!v })} />
                {dirty && <button type="button" className="min-h-[40px] rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground" disabled={busy === row.id} onClick={() => save(row, draft[row.id])}>Save</button>}
                <button type="button" aria-label={`Delete ${row.label_en}`} className="grid h-10 w-10 place-items-center rounded-md text-muted-foreground hover:text-foreground" disabled={busy === row.id} onClick={() => remove(row)}><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input aria-label="New item, English" placeholder="English" className={field} maxLength={40} value={fresh.label_en} onChange={e => setFresh(f => ({ ...f, label_en: e.target.value }))} />
        <input aria-label="New item, Spanish" placeholder="Spanish" className={field} maxLength={48} value={fresh.label_es} onChange={e => setFresh(f => ({ ...f, label_es: e.target.value }))} />
        <button type="button" className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-md border border-border px-3 text-sm font-semibold" disabled={busy === "new"} onClick={add}><Plus className="h-4 w-4" />Add</button>
      </div>
    </section>
  );
}
