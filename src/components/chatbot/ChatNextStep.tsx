import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHAT_SMS_CONSENT, emailOk, joinInterestList, pathOf, phoneOk, sendNextStep, type NextStep } from "@/lib/chatNextStep";

const COPY = {
  en: {
    book: "Book my plan", often: "How often?", help: "Have Customer Care help me enroll", text: "Text me this quote", name: "Full name", phone: "Mobile number", callPhone: "Phone number",
    helpSend: "Ask Customer Care to help", textSend: "Text me my quote", helped: "Thank you. Tidy Customer Care has your plan and will contact you at this number. Nothing is charged today.",
    texted: "Your quote is on its way by text. It can take a few minutes.", held: "Your quote is saved. Tidy texts Monday to Saturday, from 9 AM to 6 PM, so it will arrive when texting hours open.",
    email: "Email", join: "Add me to the interest list", joined: (z: string) => `You're on our interest list for ${z}. We'll let you know when Tidy is available there.`,
    badName: "Enter your name.", badPhone: "Enter a 10-digit phone number.", badEmail: "Enter a valid email.", badConsent: "Check the box so we can text you.",
    opted_out: "This number opted out of Tidy texts. To get texts again, send START to (786) 829-1141.", too_many: "We already texted this number today. Check your messages.", failed: "That didn't go through. Try again, or call (786) 829-1141.",
  },
  es: {
    book: "Contratar mi plan", often: "¿Con qué frecuencia?", help: "Que Customer Care me ayude a empezar", text: "Envíame esta cotización por texto", name: "Nombre completo", phone: "Número de celular", callPhone: "Número de teléfono",
    helpSend: "Pedir ayuda a Customer Care", textSend: "Envíame mi cotización", helped: "Gracias. Tidy Customer Care tiene tu plan y te contactará a este número. Hoy no se cobra nada.",
    texted: "Tu cotización va en camino por texto. Puede tardar unos minutos.", held: "Tu cotización está guardada. Tidy envía textos de lunes a sábado, de 9 AM a 6 PM, así que te llegará cuando abra ese horario.",
    email: "Correo", join: "Agrégame a la lista de interés", joined: (z: string) => `Estás en nuestra lista de interés para el ${z}. Te avisamos cuando Tidy esté disponible allí.`,
    badName: "Escribe tu nombre.", badPhone: "Escribe un número de 10 dígitos.", badEmail: "Escribe un correo válido.", badConsent: "Marca la casilla para poder escribirte.",
    opted_out: "Este número canceló los textos de Tidy. Para recibirlos otra vez, envía START al (786) 829-1141.", too_many: "Ya enviamos textos a este número hoy. Revisa tus mensajes.", failed: "No se pudo enviar. Intenta otra vez o llama al (786) 829-1141.",
  },
} as const;

const field = "mt-1 block min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-base text-foreground";
const choice = "h-auto min-h-[44px] w-full justify-start whitespace-normal py-2 text-left";

export default function ChatNextStep({ step, visitorId }: { step: NextStep; visitorId: string }) {
  const c = COPY[step.lang], id = useId();
  const [open, setOpen] = useState<"book" | "help" | "text" | null>(null);
  const [f, setF] = useState({ name: "", phone: "", email: "", consent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const show = (k: "book" | "help" | "text") => { setOpen(open === k ? null : k); setError(""); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const bad = step.kind === "interest_list" ? (emailOk(f.email) ? "" : c.badEmail)
      : open === "help" && f.name.trim().length < 2 ? c.badName : !phoneOk(f.phone) ? c.badPhone : open === "text" && !f.consent ? c.badConsent : "";
    setError(bad);
    if (bad) return;
    setBusy(true);
    const r = step.kind === "interest_list" ? await joinInterestList(f.email, step.zip)
      : await sendNextStep({ visitor_id: visitorId, lang: step.lang, facts: step.facts, phone: f.phone, ...(open === "help" ? { action: "enroll", name: f.name.trim() } : { action: "text_quote", consent: f.consent, consent_text: CHAT_SMS_CONSENT[step.lang] }) });
    setBusy(false);
    if (!r.ok) { setError(r.error === "opted_out" ? c.opted_out : r.error === "too_many" ? c.too_many : c.failed); return; }
    setDone(step.kind === "interest_list" ? c.joined(step.zip) : open === "help" ? c.helped : r.held ? c.held : c.texted);
    setOpen(null);
  };

  const input = (key: "name" | "phone" | "email", label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="block text-xs font-medium text-foreground">{label}
      <input {...props} className={field} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} aria-describedby={error ? `${id}-err` : undefined} />
    </label>
  );
  const alert = error && <p id={`${id}-err`} role="alert" className="text-xs font-medium text-destructive">{error}</p>;
  const button = (label: string) => <Button type="submit" className="min-h-[44px] w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{label}</Button>;

  if (step.kind === "interest_list") {
    return done ? <p role="status" className="mt-2 rounded-xl border bg-card p-3 text-sm">{done}</p> : (
      <form onSubmit={submit} noValidate className="mt-2 space-y-2 rounded-xl border bg-card p-3">
        {input("email", c.email, { type: "email", autoComplete: "email", inputMode: "email" })}
        {alert}{button(c.join)}
      </form>
    );
  }
  const one = step.options.length === 1 ? step.options[0] : null;
  return (
    <div className="mt-2 space-y-2" data-testid="chat-next-step">
      {done && <p role="status" className="rounded-xl border bg-card p-3 text-sm">{done}</p>}
      {one ? <Button asChild className={choice}><a href={pathOf(one.url)}>{one.monthly === null ? one.label : `${c.book} · ${one.label}`}</a></Button> : (
        <>
          <Button type="button" className={choice} aria-expanded={open === "book"} onClick={() => show("book")}>{c.book}</Button>
          {open === "book" && (
            <div className="space-y-2 rounded-xl border bg-card p-3">
              <p className="text-xs font-medium text-foreground">{c.often}</p>
              {step.options.map((o) => <Button key={o.url} asChild variant="outline" className={choice}><a href={pathOf(o.url)}>{o.label}</a></Button>)}
            </div>
          )}
        </>
      )}
      <Button type="button" variant="outline" className={choice} aria-expanded={open === "help"} onClick={() => show("help")}>{c.help}</Button>
      {open === "help" && (
        <form onSubmit={submit} noValidate className="space-y-2 rounded-xl border bg-card p-3">
          {input("name", c.name, { type: "text", autoComplete: "name" })}
          {input("phone", c.callPhone, { type: "tel", autoComplete: "tel", inputMode: "tel" })}
          {alert}{button(c.helpSend)}
        </form>
      )}
      <Button type="button" variant="outline" className={choice} aria-expanded={open === "text"} onClick={() => show("text")}>{c.text}</Button>
      {open === "text" && (
        <form onSubmit={submit} noValidate className="space-y-2 rounded-xl border bg-card p-3">
          {input("phone", c.phone, { type: "tel", autoComplete: "tel", inputMode: "tel" })}
          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-xs leading-snug text-foreground">
            <input type="checkbox" className="mt-0.5 h-[22px] w-[22px] shrink-0 accent-primary" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
            <span>{CHAT_SMS_CONSENT[step.lang]}</span>
          </label>
          {alert}{button(c.textSend)}
        </form>
      )}
    </div>
  );
}
