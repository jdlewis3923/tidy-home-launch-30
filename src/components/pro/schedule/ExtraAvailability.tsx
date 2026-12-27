/**
 * Stage 2 (Dec 26 2026): optional availability beyond the Pro's weekly route.
 * Recurring = preferred windows, flexible = open to extra visits, reserve = overflow / urgent cover.
 * Potential supply only: Customer Care confirms each window, and no window guarantees paid work.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ProButton } from "@/components/pro/portal/kit";
import { DAY_NAME, HOUR_OPTIONS, SERVICE_NAME, WEEKDAYS, hhmm, hourLabel } from "@/lib/scheduling";

type Kind = "recurring" | "flexible" | "reserve";
type Row = { id: string; service: string; kind: Kind; weekday: number; start_time: string; end_time: string; zips: string[]; active: boolean; confirmed_at: string | null };

const DAY_ES: Record<number, string> = { 1: "Lunes", 2: "Martes", 3: "Miércoles", 4: "Jueves", 5: "Viernes", 6: "Sábado" };
const T = {
  en: {
    lead: "Optional. Tell Tidy when else you can take visits, so you keep your own business and get offered extra Tidy work that fits.",
    kinds: { recurring: "Preferred weekly window", flexible: "Open to extra visits", reserve: "Backup / urgent cover" } as Record<Kind, string>,
    add: "Add window", save: "Save window", remove: "Remove", none: "No extra windows yet.", day: "Day", from: "From", to: "To", areas: "Areas", service: "Service",
    pending: "Customer Care will confirm", confirmed: "Confirmed", fine: "A window is not a guaranteed paid day, and you are never asked to keep a day empty.",
    err: "Couldn't save. Check the times and try again.",
  },
  es: {
    lead: "Opcional. Dile a Tidy cuándo más puedes tomar visitas, para que mantengas tu propio negocio y recibas trabajo extra de Tidy que te convenga.",
    kinds: { recurring: "Horario semanal preferido", flexible: "Abierto a visitas extra", reserve: "Respaldo / urgencias" } as Record<Kind, string>,
    add: "Agregar horario", save: "Guardar horario", remove: "Quitar", none: "Aún no tienes horarios extra.", day: "Día", from: "Desde", to: "Hasta", areas: "Zonas", service: "Servicio",
    pending: "Customer Care lo confirmará", confirmed: "Confirmado", fine: "Un horario no es un día pagado garantizado y nunca te pedimos dejar un día vacío.",
    err: "No se pudo guardar. Revisa las horas e intenta de nuevo.",
  },
};

export default function ExtraAvailability({ es = false }: { es?: boolean }) {
  const L = T[es ? "es" : "en"];
  const [uid, setUid] = useState<string | null>(null);
  const [services, setServices] = useState<string[]>([]);
  const [zips, setZips] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState<{ service: string; kind: Kind; weekday: number; start: number; end: number; zips: string[] }>({ service: "", kind: "flexible", weekday: 1, start: 8, end: 12, zips: [] });

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const id = u.user?.id ?? null;
    setUid(id);
    const { data: st } = await supabase.rpc("pro_schedule_state");
    const s = (st ?? {}) as { services?: string[]; zips?: string[] };
    setServices(s.services ?? []); setZips(s.zips ?? []);
    setF((x) => ({ ...x, service: x.service || (s.services ?? [])[0] || "", zips: x.zips.length ? x.zips : (s.zips ?? []) }));
    if (!id) return;
    const { data } = await supabase.from("pro_availability" as never).select("id,service,kind,weekday,start_time,end_time,zips,active,confirmed_at").eq("pro_user_id", id).eq("active", true).order("weekday");
    setRows((data ?? []) as unknown as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!uid || !f.service || f.end <= f.start) { setErr(L.err); return; }
    setErr(null);
    const { error } = await supabase.from("pro_availability" as never).insert({ pro_user_id: uid, service: f.service, kind: f.kind, weekday: f.weekday, start_time: hhmm(f.start), end_time: hhmm(f.end), zips: f.zips } as never);
    if (error) { setErr(L.err); return; }
    setOpen(false); void load();
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("pro_availability" as never).update({ active: false } as never).eq("id", id);
    if (error) setErr(L.err); else void load();
  };
  const dayName = (n: number) => (es ? DAY_ES : DAY_NAME)[n];
  const sel = "mt-1 w-full rounded-xl border border-[hsl(var(--pro-ink-soft)/0.25)] bg-white px-3 py-2 text-[15px]";

  return (
    <div className="px-3.5 pb-4 pt-2" data-testid="pro-extra-availability">
      <p className="text-[13px] text-[hsl(var(--pro-ink-soft))]">{L.lead}</p>
      <ul className="mt-3 space-y-2">
        {rows.length === 0 && <li className="text-[13px] text-[hsl(var(--pro-ink-soft))]">{L.none}</li>}
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-[hsl(var(--pro-ink-soft)/0.18)] px-3 py-2 text-[14px]">
            <span>
              <b>{dayName(r.weekday)}</b> · {hourLabel(Number(r.start_time.slice(0, 2)))}–{hourLabel(Number(r.end_time.slice(0, 2)))} · {L.kinds[r.kind]}
              <span className="block text-[12px] text-[hsl(var(--pro-ink-soft))]">{SERVICE_NAME[r.service as keyof typeof SERVICE_NAME] ?? r.service} · {r.zips.join(", ") || "—"} · {r.confirmed_at ? L.confirmed : L.pending}</span>
            </span>
            <button type="button" className="text-[13px] font-semibold text-[hsl(var(--pro-blue))]" onClick={() => void remove(r.id)}>{L.remove}</button>
          </li>
        ))}
      </ul>
      {!open ? (
        <ProButton variant="outlined" full className="mt-3" onClick={() => setOpen(true)}>{L.add}</ProButton>
      ) : (
        <div className="mt-3 space-y-3 rounded-xl bg-[hsl(var(--pro-tint))] p-3">
          <div className="grid grid-cols-1 gap-2">
            {(["flexible", "reserve", "recurring"] as Kind[]).map((k) => (
              <label key={k} className="flex items-center gap-2 text-[14px]"><input type="radio" name="avail-kind" checked={f.kind === k} onChange={() => setF({ ...f, kind: k })} />{L.kinds[k]}</label>
            ))}
          </div>
          {services.length > 1 && (
            <label className="block text-[13px] font-semibold">{L.service}
              <select className={sel} value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}>{services.map((s) => <option key={s} value={s}>{SERVICE_NAME[s as keyof typeof SERVICE_NAME] ?? s}</option>)}</select>
            </label>
          )}
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-[13px] font-semibold">{L.day}<select className={sel} value={f.weekday} onChange={(e) => setF({ ...f, weekday: Number(e.target.value) })}>{WEEKDAYS.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}</select></label>
            <label className="block text-[13px] font-semibold">{L.from}<select className={sel} value={f.start} onChange={(e) => setF({ ...f, start: Number(e.target.value) })}>{HOUR_OPTIONS.slice(0, -1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
            <label className="block text-[13px] font-semibold">{L.to}<select className={sel} value={f.end} onChange={(e) => setF({ ...f, end: Number(e.target.value) })}>{HOUR_OPTIONS.slice(1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
          </div>
          {zips.length > 0 && (
            <fieldset className="text-[13px]"><legend className="font-semibold">{L.areas}</legend>
              <div className="mt-1 flex flex-wrap gap-3">{zips.map((z) => (
                <label key={z} className="flex items-center gap-1"><input type="checkbox" checked={f.zips.includes(z)} onChange={() => setF({ ...f, zips: f.zips.includes(z) ? f.zips.filter((x) => x !== z) : [...f.zips, z] })} />{z}</label>
              ))}</div>
            </fieldset>
          )}
          <p className="text-[12px] text-[hsl(var(--pro-ink-soft))]">{L.fine}</p>
          <ProButton full onClick={() => void save()}>{L.save}</ProButton>
        </div>
      )}
      {err && <p className="mt-2 text-[13px] font-semibold text-[hsl(var(--pro-red))]">{err}</p>}
    </div>
  );
}
