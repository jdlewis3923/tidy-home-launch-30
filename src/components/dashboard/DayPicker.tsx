/**
 * Customer day picker (Layer 3). Shows only weekdays with an ACTIVE Pro claim in
 * the member's ZIP; full days are greyed with a per-day waitlist. Windows,
 * first visit date and the Pro's name all come from the server.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { DAY_NAME, DAY_NAME_ES, SERVICE_NAME, SERVICE_NAME_ES, prettyDay, schedError, type SchedService } from "@/lib/scheduling";

type Win = { key: string; label: string; first_date: string };
type Opt = { weekday: number; day: string; pro_first_name: string; full: boolean; windows: Win[] };
type Options = {
  error?: string; zip: string; cadence: string; options: Opt[];
  booking: null | { weekday: number; window: string; first_visit_date: string; pro_first_name: string; losing_day: string | null };
  waitlist: { kind: string; weekday: number | null; status: string; offer_weekday: number | null; hold_until: string | null; founding_hold_until?: string | null }[];
  // Served weekdays with no Pro yet: request only, Customer Care confirms (never shown as bookable).
  request_weekdays?: number[];
  absence_preference?: "ask" | "alternate" | "reschedule" | null;
};
type Absence = "ask" | "alternate" | "reschedule";

const T = {
  en: {
    title: (s: string) => `Your ${s} day`, choose: "Choose your day", change: "Change day", lawnCard: (d: string) => `Done ${d} by 6 pm. You don't need to be home.`,
    full: (d: string) => `${d} — full. Join the list for ${d}.`, none: "No days are open in your area yet.", joinZip: "Join the waitlist for your ZIP",
    onList: "You're on the list. We'll offer the next opening and hold it 48 hours.", window: "Pick a window", entry: "How do we get in?",
    entries: { home: "I'll be home", lockbox: "Lockbox", code: "Door code", key: "Key left for us" }, gate: "Gate code", gateLoc: "Where is the gate?",
    vehicle: "Vehicle (color, make, model)", parking: "Where is it parked?", interior: "Interior access", confirm: "Confirm",
    summary: (s: string, d: string, w: string, c: string, f: string) => `${s} · every ${d} · ${w} · ${c} · first visit ${f}`, pro: (n: string) => `Your Pro is ${n}.`,
    booked: (d: string, w: string, f: string, n: string) => `${d}${w ? `, ${w}` : ""}. First visit ${f}. Your Pro is ${n}.`,
    losing: (d: string) => `Your day changes from ${d}. Tidy Customer Care will contact you with options, or you can choose another day below.`,
    requestDay: (d: string) => `${d} — request only. Customer Care confirms.`, requested: (d: string) => `${d} requested. Customer Care confirms before anything is scheduled.`,
    absenceTitle: "If your regular Pro is ever unavailable", absence: { ask: "Ask me first", alternate: "Send a qualified alternate", reschedule: "Move my visit to another day with my Pro" } as Record<Absence, string>, offer: (d: string) => `${d} opened for you — held 48 hours.`,
    notice: "Changing your day needs 48 hours' notice.", cancel: "Cancel",
    lawnAssigned: (d: string) => `Your lawn day is ${d} — done by 6 PM, no need to be home.`, requestOther: "Request a different day",
    assigning: "Finding your street's lawn day…", hold: (d: string) => `Your founding number and rate are held until ${d}.`,
  },
  es: {
    title: (s: string) => `Tu día de ${s}`, choose: "Elige tu día", change: "Cambiar día", lawnCard: (d: string) => `Listo el ${d} antes de las 6 pm. No necesitas estar en casa.`,
    full: (d: string) => `${d} — lleno. Únete a la lista del ${d}.`, none: "Aún no hay días disponibles en tu zona.", joinZip: "Únete a la lista de espera de tu código postal",
    onList: "Estás en la lista. Te ofreceremos el próximo espacio y lo reservaremos 48 horas.", window: "Elige un horario", entry: "¿Cómo entramos?",
    entries: { home: "Estaré en casa", lockbox: "Caja de llaves", code: "Código de puerta", key: "Nos dejas una llave" }, gate: "Código del portón", gateLoc: "¿Dónde está el portón?",
    vehicle: "Vehículo (color, marca, modelo)", parking: "¿Dónde está estacionado?", interior: "Acceso al interior", confirm: "Confirmar",
    summary: (s: string, d: string, w: string, c: string, f: string) => `${s} · cada ${d} · ${w} · ${c} · primera visita ${f}`, pro: (n: string) => `Tu Pro es ${n}.`,
    booked: (d: string, w: string, f: string, n: string) => `${d}${w ? `, ${w}` : ""}. Primera visita ${f}. Tu Pro es ${n}.`,
    losing: (d: string) => `Tu día cambia a partir del ${d}. Tidy Customer Care te contactará con opciones, o puedes elegir otro día abajo.`,
    requestDay: (d: string) => `${d} — solo por solicitud. Customer Care confirma.`, requested: (d: string) => `${d} solicitado. Customer Care confirma antes de programar.`,
    absenceTitle: "Si tu Pro habitual no está disponible", absence: { ask: "Pregúntame primero", alternate: "Envíen otro Pro calificado", reschedule: "Mover mi visita a otro día con mi Pro" } as Record<Absence, string>, offer: (d: string) => `Se abrió el ${d} para ti — reservado 48 horas.`,
    notice: "Cambiar tu día requiere 48 horas de aviso.", cancel: "Cancelar",
    lawnAssigned: (d: string) => `Tu día de grama es el ${d.toLowerCase()} — listo antes de las 6 PM, no necesitas estar en casa.`, requestOther: "Pedir otro día",
    assigning: "Buscando el día de grama de tu calle…", hold: (d: string) => `Tu número fundador y tu tarifa están reservados hasta el ${d}.`,
  },
};
const CADENCE_ES: Record<string, string> = { weekly: "semanal", biweekly: "cada dos semanas", monthly: "mensual" };

export default function DayPicker({ service }: { service: SchedService }) {
  const { language } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  const L = T[lang];
  const dayName = (n: number) => (lang === "es" ? DAY_NAME_ES : DAY_NAME)[n];
  const svc = (lang === "es" ? SERVICE_NAME_ES : SERVICE_NAME)[service];
  const [o, setO] = useState<Options | null>(null);
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState<Opt | null>(null);
  const [win, setWin] = useState<Win | null>(null);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("customer_day_options", { _service: service });
    if (error) { setErr(schedError(error)); return; }
    setO(data as unknown as Options);
  }, [service]);
  useEffect(() => { void load(); }, [load]);
  // Lawn: Tidy assigns the day by street (once). The member can request another day after.
  const [assigning, setAssigning] = useState(false);
  useEffect(() => {
    if (service !== "lawn" || !o || o.error || o.booking || assigning) return;
    if (o.waitlist.length || !o.options.some((x) => !x.full)) return;
    setAssigning(true);
    void supabase.rpc("customer_assign_lawn_day").then(({ error }) => { if (error) setErr(schedError(error)); void load(); });
  }, [service, o, assigning, load]);

  if (!o || o.error) return null;
  const pickDay = (opt: Opt) => { setDay(opt); setWin(service === "lawn" ? opt.windows[0] : null); setErr(null); };
  const join = async (weekday: number | null) => {
    const { error } = await supabase.rpc("customer_waitlist_join", { _service: service, _weekday: weekday ?? undefined, _window: win?.key && service !== "lawn" ? win.key : undefined });
    if (error) setErr(schedError(error)); else void load();
  };
  const setAbsence = async (pref: Absence) => {
    const { error } = await supabase.rpc("customer_set_absence_preference" as never, { _service: service, _pref: pref } as never);
    if (error) setErr(schedError(error)); else void load();
  };
  const book = async () => {
    if (!day || !win) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc("customer_book_day", { _service: service, _weekday: day.weekday, _window: win.key, _details: details });
    setBusy(false);
    if (error) { setErr(schedError(error)); return; }
    setEditing(false); setDay(null); setWin(null); void load();
  };
  const field = (k: string, label: string) => (
    <label className="block text-sm"><span className="font-semibold text-ink">{label}</span>
      <input className="mt-1 w-full rounded-xl border border-[hsl(var(--hairline))] bg-white px-3 py-2 text-base" value={details[k] ?? ""} maxLength={200}
        onChange={(e) => setDetails({ ...details, [k]: e.target.value })} />
    </label>
  );
  const offered = o.waitlist.find((w) => w.status === "offered");
  const showPicker = (service === "lawn" ? !!o.booking && editing : !o.booking || editing) || !!o.booking?.losing_day || (service === "lawn" && !o.booking && (o.waitlist.length > 0 || !o.options.some((x) => !x.full)));
  const holdUntil = o.waitlist.find((w) => w.status === "waiting" && w.founding_hold_until)?.founding_hold_until;
  const entryOk = service !== "cleaning" || !!details.entry_method;

  return (
    <div className="rounded-3xl border border-[hsl(var(--hairline))] bg-white p-6">
      <h2 className="text-lg font-bold text-ink">{L.title(svc.toLowerCase())}</h2>
      {!o.booking && service === "lawn" && !showPicker && <p className="mt-1 text-sm text-ink-soft">{L.assigning}</p>}
      {o.booking && service === "lawn" && <p className="mt-1 text-sm font-semibold text-ink">{L.lawnAssigned(dayName(o.booking.weekday))}</p>}
      {holdUntil && <p className="mt-2 rounded-xl bg-cream/60 p-3 text-sm text-ink">{L.hold(prettyDay(holdUntil.slice(0, 10), lang))}</p>}
      {o.booking && (
        <p className="mt-1 text-sm text-ink-soft">
          {L.booked(dayName(o.booking.weekday), o.booking.window === "day" ? "" : o.booking.window, prettyDay(o.booking.first_visit_date, lang), o.booking.pro_first_name)}
        </p>
      )}
      {o.booking?.losing_day && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">{L.losing(prettyDay(o.booking.losing_day, lang))}</p>}
      {offered?.offer_weekday && <p className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{L.offer(dayName(offered.offer_weekday))}</p>}
      {o.booking && !editing && !o.booking.losing_day && (
        <button type="button" className="mt-3 text-sm font-semibold text-[hsl(var(--primary))]" onClick={() => setEditing(true)}>{service === "lawn" ? L.requestOther : L.change}</button>
      )}

      {showPicker && (
        <div className="mt-4 space-y-4">
          {o.booking && <p className="text-xs text-ink-soft">{L.notice}</p>}
          {o.options.length === 0 ? (
            <div className="space-y-2">
              <p className="text-sm text-ink-soft">{L.none}</p>
              {o.waitlist.some((w) => w.kind === "zip") ? <p className="text-sm font-semibold text-ink">{L.onList}</p> :
                <button type="button" className="rounded-xl bg-[hsl(var(--primary))] px-4 py-2 text-sm font-bold text-primary-foreground" onClick={() => void join(null)}>{L.joinZip}</button>}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {o.options.map((opt) => {
                const listed = o.waitlist.some((w) => w.weekday === opt.weekday);
                if (opt.full) return (
                  <button key={opt.weekday} type="button" disabled={listed} onClick={() => void join(opt.weekday)}
                    className="rounded-2xl border border-[hsl(var(--hairline))] bg-cream/60 p-4 text-left text-sm text-ink-faint">
                    {listed ? `${dayName(opt.weekday)} — ${L.onList}` : L.full(dayName(opt.weekday))}
                  </button>
                );
                return (
                  <button key={opt.weekday} type="button" onClick={() => pickDay(opt)}
                    className={`rounded-xl border px-3 py-3 text-center transition-colors ${day?.weekday === opt.weekday ? "day-chip-on border-[hsl(var(--primary))]" : "border-[hsl(var(--hairline))] bg-white"}`}>
                    <p className="text-base font-semibold">{dayName(opt.weekday)}</p>
                    {service === "lawn" && <p className="mt-1 text-sm text-ink-soft">{L.lawnCard(dayName(opt.weekday))}</p>}
                  </button>
                );
              })}
            </div>
          )}

          {(o.request_weekdays ?? []).filter((w) => !o.options.some((x) => x.weekday === w)).length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="request-days">
              {(o.request_weekdays ?? []).filter((w) => !o.options.some((x) => x.weekday === w)).map((w) => {
                const listed = o.waitlist.some((x) => x.weekday === w);
                return (
                  <button key={`req-${w}`} type="button" disabled={listed} onClick={() => void join(w)}
                    className="rounded-2xl border border-dashed border-[hsl(var(--hairline))] bg-white p-3 text-left text-sm text-ink-soft">
                    {listed ? L.requested(dayName(w)) : L.requestDay(dayName(w))}
                  </button>
                );
              })}
            </div>
          )}

          {day && service !== "lawn" && (
            <div>
              <p className="text-sm font-semibold text-ink">{L.window}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {day.windows.map((w) => (
                  <button key={w.key} type="button" onClick={() => setWin(w)}
                    className={`rounded-xl border px-5 py-3 text-sm font-semibold ${win?.key === w.key ? "border-2 border-[hsl(var(--primary))] bg-white text-ink" : "border-[hsl(var(--hairline))] text-ink-soft"}`}>
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {day && win && (
            <div className="space-y-3">
              {service === "lawn" && <>{field("gate_code", L.gate)}{field("gate_location", L.gateLoc)}</>}
              {service === "cleaning" && (
                <div>
                  <p className="text-sm font-semibold text-ink">{L.entry}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(Object.keys(L.entries) as (keyof typeof L.entries)[]).map((k) => (
                      <button key={k} type="button" onClick={() => setDetails({ ...details, entry_method: k })}
                        className={`rounded-xl border px-3 py-2 text-sm ${details.entry_method === k ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary))] text-primary-foreground" : "border-[hsl(var(--hairline))] text-ink"}`}>
                        {L.entries[k]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {service === "detailing" && <>{field("vehicle", L.vehicle)}{field("parking_spot", L.parking)}{field("interior_access", L.interior)}</>}
              <div className="rounded-2xl bg-cream/60 p-4 text-sm text-ink">
                <p>{L.summary(svc, dayName(day.weekday), win.label, lang === "es" ? CADENCE_ES[o.cadence] ?? o.cadence : o.cadence, prettyDay(win.first_date, lang))}</p>
                <p className="mt-1 font-bold">{L.pro(day.pro_first_name)}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" disabled={busy || !entryOk} onClick={() => void book()}
                  className="plan-cta w-full rounded-full px-6 py-3.5 text-base font-bold disabled:opacity-50">{L.confirm}</button>
                {o.booking && <button type="button" className="text-sm text-ink-soft" onClick={() => { setEditing(false); setDay(null); }}>{L.cancel}</button>}
              </div>
            </div>
          )}
        </div>
      )}
      {o.booking && (
        <div className="mt-4" data-testid="absence-preference">
          <p className="text-sm font-semibold text-ink">{L.absenceTitle}</p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={L.absenceTitle}>
            {(["ask", "alternate", "reschedule"] as Absence[]).map((k) => {
              const on = (o.absence_preference ?? "ask") === k;
              return (
                <button key={k} type="button" role="radio" aria-checked={on} onClick={() => void setAbsence(k)}
                  className={`rounded-xl border px-3 py-2 text-sm ${on ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary))] text-primary-foreground" : "border-[hsl(var(--hairline))] text-ink"}`}>
                  {L.absence[k]}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
    </div>
  );
}
