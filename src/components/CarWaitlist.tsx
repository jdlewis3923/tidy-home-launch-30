import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const CAR_SOON = { en: "Coming soon — join the priority list", es: "Próximamente — únete a la lista prioritaria" };

/** Car Care priority list form: name, phone, ZIP and vehicle. Nothing is booked or priced. */
export function CarWaitlistForm({ language, zip = "", src, page, onJoined }: { language: string; zip?: string; src?: string; page: string; onJoined?: () => void }) {
  const es = language === "es";
  const [f, setF] = useState({ first: "", phone: "", zip, vehicle: "" });
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const digits = f.phone.replace(/\D/g, "");
  const ok = f.first.trim() && (digits.length === 10 || (digits.length === 11 && digits.startsWith("1"))) && /^\d{5}$/.test(f.zip) && f.vehicle.trim();
  const input = "mt-1 w-full min-h-[44px] rounded-xl border-2 border-border bg-card px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold/60";
  const field = (id: keyof typeof f, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label htmlFor={`cw-${id}`} className="text-xs font-semibold">{label}</label><input id={`cw-${id}`} className={input} value={f[id]} onChange={e => setF({ ...f, [id]: id === "zip" ? e.target.value.replace(/\D/g, "").slice(0, 5) : e.target.value })} {...props} /></div>
  );
  return (
    <>
      {state === "done" ? <p role="status" className="rounded-lg bg-accent p-3 text-sm font-semibold">{es ? "Listo. Estás en la lista prioritaria." : "Done. You're on the priority list."}</p> : (
    <form noValidate className="space-y-3" onSubmit={async e => {
      e.preventDefault(); if (!ok || state === "busy") return; setState("busy");
      const { data, error } = await supabase.rpc("join_car_waitlist", { _first: f.first, _phone: digits, _zip: f.zip, _vehicle: f.vehicle, _lang: es ? "es" : "en", _src: src ?? "", _page: page });
      if (error || !data) { setState("error"); return; }
      setState("done"); onJoined?.();
    }}>
      {field("first", es ? "Nombre" : "First name", { autoComplete: "given-name" })}
      {field("phone", es ? "Celular" : "Mobile", { type: "tel", inputMode: "tel", autoComplete: "tel-national" })}
      {field("zip", es ? "Código postal" : "ZIP code", { inputMode: "numeric", autoComplete: "postal-code" })}
      {field("vehicle", es ? "Vehículo (año, marca, modelo)" : "Vehicle (year, make, model)")}
      {state === "error" && <p role="alert" className="text-xs text-destructive">{es ? "No se pudo guardar. Inténtalo de nuevo." : "Couldn't save that. Try again."}</p>}
      <Button type="submit" className="w-full min-h-[48px] bg-gold font-extrabold text-navy hover:bg-gold/90" disabled={!ok || state === "busy"}>{es ? "Unirme a la lista" : "Join the list"}</Button>
      <p className="text-[11px] text-ink-faint">{es ? "Te contactamos solo sobre Car Care." : "We contact you only about Car Care."}</p>
    </form>
  )}
    </>
  );
}

/** The same form in a dialog, opened by every Car Care button while booking is off. */
export default function CarWaitlist({ open, onOpenChange, language, zip = "", src, page, onJoined }: { open: boolean; onOpenChange: (open: boolean) => void; language: string; zip?: string; src?: string; page: string; onJoined?: () => void }) {
  const es = language === "es";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="founding-landing max-w-md" data-testid="car-waitlist">
        <DialogHeader>
          <DialogTitle>{es ? "Lista prioritaria de Car Care" : "Car Care priority list"}</DialogTitle>
          <DialogDescription>{es ? "Car Care: próximamente. Deja tus datos y te avisamos primero." : "Car Care is coming soon. Leave your details and you hear first."}</DialogDescription>
        </DialogHeader>
        <CarWaitlistForm language={language} zip={zip} src={src} page={page} onJoined={onJoined} />
      </DialogContent>
    </Dialog>
  );
}
