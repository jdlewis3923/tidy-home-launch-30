import { useState } from "react";
import { PhoneCall } from "lucide-react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

type Kind = "lead" | "partial_lead" | "map_message" | "reservation" | "assisted_reservation" | "quote" | "other";

/** One-tap call back: rings the owner's phone, then connects the customer showing the Tidy number. Logged. */
export default function CallBackButton({ phone, name, kind, id, size = "sm" }: { phone?: string | null; name?: string | null; kind: Kind; id?: string; size?: "sm" | "default" }) {
  const [state, setState] = useState<"idle" | "busy" | "ringing" | "error">("idle");
  const [note, setNote] = useState("");
  if (!phone || phone.replace(/\D/g, "").length < 10) return null;
  const call = async () => {
    if (state === "busy") return;
    setState("busy"); setNote("");
    const { data, error } = await supabase.functions.invoke("call-back", { body: { phone, name: name || undefined, target_kind: kind, target_id: id } });
    if (error || !data?.ok) {
      const details = error instanceof FunctionsHttpError ? await error.context.text().catch(() => "") : (error as Error | null)?.message ?? "";
      let message = "The call could not be started.";
      try { message = JSON.parse(details).error ?? message; } catch { /* keep default */ }
      setNote(String(message)); setState("error"); return;
    }
    setState("ringing");
    window.setTimeout(() => setState("idle"), 20000);
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button type="button" size={size} variant="outline" className="min-h-[44px] gap-1.5" data-testid="call-back" disabled={state === "busy" || state === "ringing"} onClick={() => void call()} aria-label={`Call back ${name ?? phone}`}>
        <PhoneCall className="h-4 w-4" aria-hidden="true" />{state === "busy" ? "Starting…" : state === "ringing" ? "Ringing your phone…" : "Call back"}
      </Button>
      {state === "error" && <span role="alert" className="text-xs text-destructive">{note}</span>}
    </span>
  );
}
