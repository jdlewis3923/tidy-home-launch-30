import "@/styles/area-utilities.css";
/**
 * /admin/ad-previews — the 12 Meta images (6 English, 6 Spanish) at full size with their photo credits.
 * Display only: nothing on this page creates, uploads or schedules an ad.
 */
import { Link, Navigate } from "react-router-dom";
import { useHasRoleState } from "@/hooks/useHasRole";
import { META_CREATIVE, type Creative } from "@/lib/metaCreative";

const pointers = import.meta.glob<{ url: string }>("@/assets/meta-creative/*.asset.json", { eager: true, import: "default" });
const urlOf = (c: Creative, lang: "en" | "es") => Object.entries(pointers).find(([k]) => k.endsWith(`tidy-m${c.id}-${lang}${c.rev ? `-${c.rev}` : ""}.jpg.asset.json`))?.[1].url;

function Card({ c, lang }: { c: Creative; lang: "en" | "es" }) {
  const url = urlOf(c, lang);
  return <figure className="m-0 w-[1080px] max-w-full shrink-0" data-testid={`creative-${c.id}-${lang}`}>
    <p className="m-0 mb-2 text-sm font-semibold text-foreground">{c.id} · {lang === "en" ? c.en : c.es}</p>
    {url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={lang === "en" ? c.en : c.es} width={1080} height={1350} loading="lazy" data-brand-edit={c.composite ? "true" : undefined} className="block h-auto w-full rounded-lg border border-border" /></a>
      : <p className="text-sm text-destructive">Image missing.</p>}
    <figcaption className="mt-2 text-xs text-muted-foreground">
      {c.credits.map(k => <p key={k.subject} className="m-0">Photo: {k.subject}. {k.url ? <a className="text-primary underline" href={k.url} target="_blank" rel="noreferrer">{k.by} / Pexels</a> : k.by}</p>)}
      {c.composite && <p className="m-0 font-semibold text-amber-700">Added to the photo: {c.composite}</p>}
    </figcaption>
  </figure>;
}

export default function AdminCreativePreviews() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  if (isLoading) return null;
  if (!hasRole) return <Navigate to="/" replace />;
  return <main className="px-4 py-8">
    <Link to="/admin/social-previews" className="text-sm text-primary underline">Social post previews</Link>
    <h1 className="mt-2 text-2xl font-bold text-foreground">Meta image previews</h1>
    <p className="mt-1 max-w-[900px] text-sm text-muted-foreground">Twelve images at full size (1080 × 1350): six in English, six in Spanish. Each photo is a Pexels photograph or one supplied by the owner, credited under each image. This page only shows them; no ad has been created.</p>
    {(["en", "es"] as const).map(lang => <section key={lang} className="mt-10" data-testid={`creative-row-${lang}`}>
      <h2 className="text-lg font-bold text-foreground">{lang === "en" ? "English" : "Spanish"}</h2>
      <div className="mt-4 flex gap-8 overflow-x-auto pb-4">{META_CREATIVE.map(c => <Card key={c.id} c={c} lang={lang} />)}</div>
    </section>)}
  </main>;
}
