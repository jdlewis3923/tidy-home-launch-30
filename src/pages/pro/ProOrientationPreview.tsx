import "@/styles/area-utilities.css";
import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, ExternalLink, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrientationAccess } from "@/hooks/useOrientationAccess";
import { OrientationSlide, orientationSlides } from "@/components/pro/orientation/OrientationSlide";
import { orientationPdf } from "@/lib/orientation-pdf";
import { useServiceScope } from '@/lib/serviceScope';
import { orientationCopyWithScope } from '@/lib/orientation-scope';
import { orientationCopyForService, orientationService, type OrientationService } from '@/lib/orientation';
import { useAddonCatalog } from '@/hooks/useAddonCatalog';
import "@/styles/orientation.css";

export default function ProOrientationPreview() {
  const admin = useLocation().pathname.startsWith("/admin");
  const access = useOrientationAccess(admin);
  const [params, setParams] = useSearchParams();
  const scope = useServiceScope();
  const catalog = useAddonCatalog();
  // Pro pay and added time are not in the public catalog; the admin deck reads them through the admin-only lookup.
  const [proPay, setProPay] = useState<Record<string, { pro_pay_pct: number; added_minutes: Record<string, number> | null }> | null>(null);
  useEffect(() => {
    if (!admin || !access.isAdmin) return;
    let cancelled = false;
    import("@/integrations/supabase/client").then(({ supabase }) => supabase.rpc("admin_addon_pro_pay" as never))
      .then(({ data }) => { if (!cancelled) setProPay(Object.fromEntries(((data ?? []) as unknown as { addon_key: string; pro_pay_pct: number; added_minutes: unknown }[]).map(r => [r.addon_key, { pro_pay_pct: Number(r.pro_pay_pct) || 0, added_minutes: r.added_minutes as Record<string, number> | null }]))); }, () => { if (!cancelled) setProPay({}); });
    return () => { cancelled = true; };
  }, [admin, access.isAdmin]);
  const catalogWithPay = (catalog.data ?? []).map(a => proPay?.[a.addon_key] ? { ...a, ...proPay[a.addon_key] } : a);
  // Admin deck: ?pro=<applicant id> reads that Pro's service from the Pro record; ?service= picks one by hand. No service shows every slide.
  const proId = admin ? params.get("pro") : null;
  const [proService, setProService] = useState<{ id: string; service: string | null } | null>(null);
  useEffect(() => {
    if (!proId || !access.isAdmin) return;
    let cancelled = false;
    import("@/integrations/supabase/client").then(({ supabase }) => supabase.from("contractor_pipeline").select("service").eq("applicant_id", proId).maybeSingle())
      .then(({ data }) => { if (!cancelled) setProService({ id: proId, service: data?.service ?? null }); }, () => { if (!cancelled) setProService({ id: proId, service: null }); });
    return () => { cancelled = true; };
  }, [proId, access.isAdmin]);
  const proPending = Boolean(proId) && proService?.id !== proId;
  const service: OrientationService | null = !admin ? null : params.has("service") ? orientationService(params.get("service")) : proId ? orientationService(proService?.service) : null;
  const slides = orientationSlides(access.sections, orientationCopyForService(orientationCopyWithScope(scope.data ?? [], catalogWithPay), service));
  const current = Math.max(0, Math.min(slides.length - 1, Number(params.get("slide") || 1) - 1 || 0));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [showPdf, setShowPdf] = useState(false);
  const [touch, setTouch] = useState<number | null>(null);
  const [replay, setReplay] = useState(0);
  const move = (next: number) => setParams(p => { const n = new URLSearchParams(p); n.set("slide", String(Math.max(0, Math.min(slides.length - 1, next)) + 1)); return n; }, { replace: true });
  const pickService = (value: string) => setParams(p => { const n = new URLSearchParams(p); n.set("service", value); n.set("slide", "1"); return n; }, { replace: true });
  useEffect(() => { setPdfUrl(null); setShowPdf(false); }, [service]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.target instanceof HTMLSelectElement) return; if (e.key === "ArrowRight") move(current + 1); if (e.key === "ArrowLeft") move(current - 1); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [current, slides.length]);
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);
  const makePdf = async (download: boolean) => {
    if (!access.state || !slides.length) return;
    setBusy(true); setMessage("");
    try {
      const { data } = await (await import("@/integrations/supabase/client")).supabase.auth.getUser();
      if (!data.user) throw new Error("Please sign in again. / Vuelve a iniciar sesión.");
      const url = pdfUrl ?? URL.createObjectURL(await orientationPdf(slides));
      setPdfUrl(url);
      if (download) { const a = document.createElement("a"); a.href = url; a.download = `TIDY-Pro-Orientation${service ? "-" + service : ""}.pdf`; a.click(); }
      else setShowPdf(true);
    } catch { setMessage("PDF could not be prepared. Please try again. / No se pudo preparar el PDF. Intenta otra vez."); }
    finally { setBusy(false); }
  };
  if (access.loading || scope.isLoading || catalog.isLoading || proPending || (admin && access.isAdmin && !proPay)) return <main className="orientation-app p-8">Loading… / Cargando…</main>;
  if (scope.isError) return <main className="orientation-app p-8" role="alert">Service scope unavailable. Please retry. / No se pudo cargar el alcance. Intenta de nuevo.</main>;
  if (!access.userId) return <Navigate to="/pro/login" replace />;
  if (admin && !access.isAdmin) return <Navigate to="/pro/orientation" replace />;
  return <main className="orientation-app orientation-preview">
    <Helmet><title>{`${current + 1}/${slides.length} — ${slides[current]?.block.title ?? "Pro orientation"} | TIDY`}</title><meta name="robots" content="noindex,nofollow" /></Helmet>
    <header className="orientation-preview-toolbar">
      <Button variant="ghost" asChild><Link to={admin ? "/admin/orientations" : "/pro/orientation"}><ArrowLeft /> Orientation / Orientación</Link></Button>
      <div className="flex flex-wrap items-center gap-2">{admin && <select aria-label="Service / Servicio" data-testid="orientation-service" className="orientation-slide-select orientation-service-select" value={service ?? "all"} onChange={e => pickService(e.target.value)}><option value="all">All services / Todos</option><option value="cleaning">Cleaning Pro / Limpieza</option><option value="lawn">Lawn Pro / Grama</option></select>}<Button className="orientation-gold-button" disabled={busy || !slides.length} onClick={() => makePdf(false)}>{busy ? <Loader2 className="animate-spin" /> : <ExternalLink />} Open PDF / Abrir PDF</Button><Button variant="outline" disabled={busy || !slides.length} onClick={() => makePdf(true)}><Download /> PDF</Button></div>
    </header>
    <h1 className="orientation-preview-title">TIDY Pro orientation <span lang="es">Orientación para Pros</span></h1>
    {access.error ? <p role="alert">Orientation unavailable. Try again. / Orientación no disponible. Intenta otra vez.</p> : !slides.length ? <p>Available after your agreement is signed. / Disponible después de firmar tu acuerdo.</p> : <>
      <div className="orientation-preview-stage" onTouchStart={e => setTouch(e.touches[0].clientX)} onTouchEnd={e => { if (touch !== null && Math.abs(e.changedTouches[0].clientX - touch) > 50) move(current + (e.changedTouches[0].clientX < touch ? 1 : -1)); setTouch(null); }}><div key={`${slides[current].section.id}-${slides[current].index}-${replay}`} className="orientation-slide-reveal"><OrientationSlide slide={slides[current]} page={current + 1} total={slides.length} /></div></div>
      <nav className="orientation-deck-nav" aria-label="Deck navigation"><Button variant="outline" size="icon" title="Previous / Anterior" aria-label="Previous slide" disabled={current === 0} onClick={() => move(current - 1)}><ChevronLeft /></Button><select aria-label="Choose slide" className="orientation-slide-select" value={current} onChange={e => move(Number(e.target.value))}>{slides.map((s, i) => <option key={`${s.section.id}-${s.index}`} value={i}>{i + 1}. {s.block.title} / {s.block.esTitle}</option>)}</select><Button variant="outline" size="icon" title="Next / Siguiente" aria-label="Next slide" disabled={current === slides.length - 1} onClick={() => move(current + 1)}><ChevronRight /></Button><Button variant="outline" size="icon" title="Replay / Repetir" aria-label="Replay animations" onClick={() => setReplay(n => n + 1)}><RotateCcw /></Button></nav>
      {!admin && <p className="text-center text-sm text-muted-foreground">{access.sections.length} of 4 sections available / {access.sections.length} de 4 secciones disponibles</p>}
    </>}
    {message && <p role="alert">{message}</p>}
    {showPdf && pdfUrl && <section className="orientation-pdf-panel"><div className="flex flex-wrap justify-between gap-2"><h2>PDF</h2><Button variant="outline" onClick={() => setShowPdf(false)}>Close / Cerrar</Button><Button asChild variant="outline"><a href={pdfUrl} target="_blank" rel="noreferrer">Open in new tab / Abrir en otra pestaña <ExternalLink /></a></Button></div><iframe title="TIDY Pro orientation PDF" src={pdfUrl} /></section>}
  </main>;
}