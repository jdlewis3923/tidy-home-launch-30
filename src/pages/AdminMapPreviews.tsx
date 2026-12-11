import "@/styles/area-utilities.css";
/**
 * /admin/map-previews — every text a MAP caller can receive from the phone-lead flow, rendered by the
 * same server code that sends it, with sample data in English and Spanish. Read-only: nothing here sends or saves.
 */
import { Link, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";

type Preview = { key: string; title: string; when: string; en: string; es: string };
const segments = (text: string) => { const gsm = !/[^\u0000-\u007f¡¿ñÑéÉ]/.test(text); const per = gsm ? 153 : 67; return text.length <= (gsm ? 160 : 70) ? 1 : Math.ceil(text.length / per); };

function Bubble({ label, text }: { label: string; text: string }) {
  return <figure className="m-0 w-full max-w-[390px]" data-testid="map-preview-text">
    <figcaption className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label} · {text.length} characters · {segments(text)} text segment{segments(text) === 1 ? "" : "s"}</figcaption>
    <div className="rounded-2xl border border-border bg-white p-4"><p className="m-0 whitespace-pre-wrap break-words rounded-2xl bg-slate-100 px-4 py-3 text-[15px] leading-snug text-slate-900">{text}</p></div>
  </figure>;
}

export default function AdminMapPreviews() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const q = useQuery({
    queryKey: ["map-previews"], enabled: !!hasRole, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("map-admin", { body: { action: "previews" } });
      if (error || !data?.ok) throw new Error(error?.message ?? "preview failed");
      return data as { enabled: boolean; previews: Preview[] };
    },
  });
  if (isLoading) return null;
  if (!hasRole) return <Navigate to="/" replace />;
  return <main className="mx-auto max-w-[880px] px-4 py-8">
    <Link to="/admin/map-inbox" className="text-sm text-primary underline">MAP inbox</Link>
    <h1 className="mt-2 text-2xl font-bold text-foreground">MAP caller texts</h1>
    <p className="mt-1 text-sm text-muted-foreground">Sample caller (Maria, ZIP 33156). These are the exact texts the phone-lead flow sends from (786) 829-1141. Nothing on this page sends or saves anything.</p>
    {q.data && <p className="mt-3 inline-block rounded-full bg-muted px-3 py-1 text-xs font-semibold text-foreground" data-testid="map-preview-switch">Automatic replies to real callers · {q.data.enabled ? "ON" : "OFF"}</p>}
    {q.isLoading && <p className="mt-6 text-sm text-muted-foreground">Loading the texts…</p>}
    {q.isError && <p className="mt-6 text-sm text-destructive">The texts could not load.</p>}
    {q.data?.previews.map(p => <section key={p.key} className="mt-10" data-testid={`map-preview-${p.key}`}>
      <h2 className="text-lg font-bold text-foreground">{p.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{p.when}</p>
      <div className="mt-4 grid justify-items-center gap-6 md:grid-cols-2"><Bubble label="English" text={p.en} /><Bubble label="Español" text={p.es} /></div>
    </section>)}
  </main>;
}
