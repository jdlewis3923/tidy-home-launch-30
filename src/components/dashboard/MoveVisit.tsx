/** Move one visit: any date within 7 days either side, 48+ hours' notice, only where the same Pro works. Server decides. */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { addDays, schedError } from "@/lib/scheduling";
import { Button } from '@/components/ui/button';

export default function MoveVisit({ visitId, visitDate }: { visitId: string; visitDate: string }) {
  const { language } = useLanguage();
  const es = language === "es";
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.functions.invoke('customer-move-visit', { body: { visit_id: visitId, date } });
    setBusy(false);
    if (error || data?.error) { setMsg(schedError(error ?? data.error)); return; }
    setMsg(data?.result?.used ? (es ? 'Esta visita cuenta como usada.' : 'This visit counts as used.') : (es ? 'Visita movida.' : 'Visit moved.')); setTimeout(() => window.location.reload(), 800);
  };
  if (!open) return <Button variant="link" size="sm" onClick={() => setOpen(true)}>{es ? "Mover esta visita" : "Move this visit"}</Button>;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <input type="date" min={addDays(visitDate, -7)} max={addDays(visitDate, 7)} value={date} onChange={(e) => setDate(e.target.value)}
        className="rounded-lg border border-[hsl(var(--hairline))] px-2 py-1 text-sm" />
      <Button size="sm" disabled={!date || busy} onClick={() => void submit()}>
        {es ? "Mover" : "Move"}
      </Button>
      {msg && <p className="w-full text-[11px] text-ink-soft">{msg}</p>}
    </div>
  );
}
