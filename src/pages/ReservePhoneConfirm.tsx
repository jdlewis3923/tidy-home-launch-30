import "@/styles/route-surfaces.css";
/**
 * /reserve/confirm/phone/:token — a caller confirms the plan Tidy set up with them by phone.
 * One tap, no card. Confirming hands the plan to the normal reservation flow.
 */
import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import TidyLogo from "@/components/TidyLogo";
import LanguageToggle from "@/components/LanguageToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { ScopeAcceptChecks, allScopeChecked, checkboxText } from "@/components/scope/ServiceScope";
import { ConsentCheckbox, ConsentContinue } from "@/components/scope/ConsentCheckbox";
import { validateBookingConsents } from "@/lib/booking-consent";
import { groupsFor, recordScopeAcceptance, type ScopeGroup } from "@/lib/serviceScope";
import { priceLine, totalLine } from "@/lib/priceDisplay";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";

type Line = { service: "cleaning" | "lawn" | "detailing"; size: number | string; cadence: "monthly" | "biweekly" | "weekly" | null; monthly: number };
type View = { ok: boolean; status: string; first_name: string; email: string; lang: string; zip: string; street: string; services: Line["service"][]; lines: Line[]; monthly_cents: number; needs_email?: boolean };
const NAME: Record<Line["service"], [string, string]> = { cleaning: ["House Cleaning", "Limpieza del hogar"], lawn: ["Lawn Care", "Cuidado de la grama"], detailing: ["Car Care", "Cuidado del carro"] };

export default function ReservePhoneConfirm() {
  const { token = "" } = useParams();
  const [params] = useSearchParams();
  const { language, setLanguage } = useLanguage();
  const es = language === "es";
  const valid = /^[a-f0-9]{48}$/.test(token);
  const plan = useQuery({
    queryKey: ["assisted-reservation", token], enabled: valid, retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("assisted-reservation", { body: { action: "get", token } });
      if (error || !data?.ok) throw new Error("not_found");
      return data as View;
    },
  });
  useEffect(() => { if (!params.get("lang") && plan.data?.lang === "es") setLanguage("es"); }, [plan.data?.lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => groupsFor(plan.data?.services ?? []), [plan.data?.services]);
  const [checked, setChecked] = useState<Partial<Record<ScopeGroup, boolean>>>({});
  const [sms, setSms] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ number: number | null; founding: boolean } | null>(null);
  const scopeOk = allScopeChecked(groups, checked);
  const cleaning = plan.data?.lines.find(l => l.service === "cleaning");

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (!scopeOk) { validateBookingConsents(); return; }
    if (busy || !plan.data) return;
    const mail = (plan.data.email || email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) { setErr(es ? "Escribe tu correo electrónico para enviarte la confirmación." : "Enter your email so we can send your confirmation."); return; }
    setBusy(true); setErr("");
    const fail = () => { setBusy(false); setErr(es ? "No pudimos confirmar. Inténtalo de nuevo o llámanos." : "We couldn't confirm that. Try again or call us."); };
    const acc = await recordScopeAcceptance({ groups, email: mail, language: es ? "es" : "en", surface: "founding", checkboxText: Object.fromEntries(groups.map(g => [g, checkboxText(g, language)])) });
    if (!acc.ok) return fail();
    const { data, error } = await supabase.functions.invoke("assisted-reservation", { body: { action: "confirm", token, terms: true, sms_consent: sms, scope_acceptance_ref: acc.ref, ...(plan.data.needs_email ? { email: mail } : {}) } });
    if (error || !data?.ok) return fail();
    setBusy(false);
    setDone({ number: typeof data.founding_number === "number" ? data.founding_number : null, founding: data.founding !== false });
  }

  const status = done ? "confirmed" : plan.data?.status;
  return (
    <div className="founding-landing min-h-screen bg-background text-ink">
      <Helmet><html lang={language} /><title>{es ? "Confirma tu reserva | Tidy" : "Confirm your booking | Tidy"}</title><meta name="robots" content="noindex" /></Helmet>
      <header className="flex items-center justify-between bg-navy px-4 py-3 text-primary-foreground"><TidyLogo size="sm" priority /><div className="founding-language"><LanguageToggle /></div></header>
      <main className="mx-auto max-w-lg px-4 py-6">
        {!valid || plan.isError ? <Notice title={es ? "Este enlace no es válido" : "This link isn't valid"} body={es ? "Llámanos y te enviamos uno nuevo." : "Call us and we'll send a new one."} es={es} />
          : plan.isLoading ? <p className="py-12 text-center text-ink-faint">{es ? "Cargando…" : "Loading…"}</p>
          : status === "confirmed" ? <div role="status" data-testid="phone-confirmed" className="rounded-2xl border border-border bg-card p-6 text-center">
              <h1 className="text-2xl font-extrabold">{es ? "Ya estás reservado. Sin cobro hoy." : "You're booked. No charge today."}</h1>
              {done?.founding && done.number ? <p className="mt-2 font-semibold">{es ? `Eres el Hogar Fundador #${done.number} en ${plan.data!.zip}. Tu tarifa fundadora está asegurada.` : `You're Founding Home #${done.number} in ${plan.data!.zip}. Your founding rate is locked.`}</p> : null}
              <p className="mt-2 text-sm">{es ? "Tidy Customer Care confirma el día de tu primera visita. No se cobra nada hasta después de tu primera visita." : "Tidy Customer Care confirms your first visit day. Nothing is charged until after your first visit."}</p>
            </div>
          : status !== "pending_confirm" ? <Notice title={status === "expired" ? (es ? "Este enlace venció" : "This link has expired") : (es ? "Esta reserva ya no está activa" : "This booking is no longer active")} body={es ? "Llámanos y la preparamos de nuevo." : "Call us and we'll set it up again."} es={es} />
          : <form onSubmit={confirm} noValidate className="space-y-4" data-testid="phone-confirm-form">
              <div><h1 className="text-2xl font-extrabold">{es ? `${plan.data!.first_name}, confirma tu reserva de Tidy` : `${plan.data!.first_name}, confirm your Tidy booking`}</h1>
                <p className="mt-1 text-sm text-ink-faint">{es ? "Este es el plan que preparamos contigo por teléfono. Sin tarjeta." : "This is the plan we set up with you by phone. No card."}</p></div>
              <section className="rounded-2xl border border-border bg-card p-4" aria-label={es ? "Tu plan" : "Your plan"}>
                <ul className="divide-y divide-border">
                  {plan.data!.lines.map(l => <li key={l.service} className="py-3"><p className="font-bold">{NAME[l.service][es ? 1 : 0]}</p><p className="text-sm" data-testid={`phone-line-${l.service}`}>{l.size === "quote" ? (es ? "Cotización personalizada" : "Custom quote") : priceLine(l.monthly, l.service === "detailing" ? null : l.cadence, es)}</p></li>)}
                </ul>
                <p className="flex items-baseline justify-between border-t border-border pt-3"><span className="font-bold">Total</span><span className="text-2xl font-extrabold" data-testid="phone-total">{totalLine(plan.data!.monthly_cents / 100, es)}</span></p>
                <p className="mt-2 text-xs text-ink-faint">{plan.data!.street} · {plan.data!.zip}</p>
              </section>
              {plan.data!.needs_email && <label className="block text-sm font-bold" data-testid="phone-confirm-email">{es ? "Tu correo electrónico" : "Your email"}
                <input type="email" inputMode="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-1 block min-h-[48px] w-full rounded-xl border border-border bg-card px-3 text-base font-normal" />
                <span className="mt-1 block text-xs font-normal text-ink-faint">{es ? "Aquí enviamos tu confirmación." : "Your confirmation goes here."}</span></label>}
              <ScopeAcceptChecks groups={groups} checked={checked} onChange={setChecked} cleaningSize={cleaning && typeof cleaning.size === "number" ? cleaning.size as 1 | 2 | 3 | 4 | 5 : null} />
              <ConsentCheckbox required={false} checked={sms} onCheckedChange={setSms}>
                {es ? "Envíame por texto mi confirmación y actualizaciones. Pueden aplicar tarifas de mensajes y datos. Responde STOP para cancelar." : "Text me my confirmation and updates. Msg & data rates may apply. Reply STOP to opt out."}
              </ConsentCheckbox>
              {err && <p role="alert" className="text-sm font-semibold text-destructive">{err}</p>}
              <p className="text-sm">{es ? "Tidy Customer Care confirma el día de tu primera visita. No se cobra nada hasta después de tu primera visita." : "Tidy Customer Care confirms your first visit day. Nothing is charged until after your first visit."}</p>
              <ConsentContinue disabled={!scopeOk}><Button type="submit" className="booking-submit" loading={busy} disabled={!scopeOk || busy}>{busy ? (es ? "Guardando…" : "Saving…") : (es ? "Confirmar mi reserva — sin cobro" : "Confirm my booking — no charge")}</Button></ConsentContinue>
              <p className="text-center text-xs text-ink-faint">{es ? "¿Algo no coincide?" : "Something doesn't match?"} <a className="underline" href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a> · <Link className="underline" to="/terms">{es ? "Términos" : "Terms"}</Link></p>
            </form>}
      </main>
    </div>
  );
}

function Notice({ title, body, es }: { title: string; body: string; es: boolean }) {
  return <div className="rounded-2xl border border-border bg-card p-6 text-center"><h1 className="text-xl font-extrabold">{title}</h1><p className="mt-2 text-sm">{body}</p><a className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-gold px-6 font-extrabold text-navy" href={`tel:${PHONE_TEL}`}>{es ? "Llamar" : "Call"} {PHONE_DISPLAY}</a></div>;
}
