import "@/styles/area-utilities.css";
/** Admin — Bookings (/admin/reservations). Bookings in the order they came in. "Confirm first visit" stores the date and sends nothing; the card link goes 48 hours before that visit. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { bookingStatusLabel, firstChargeHeld, firstChargeLine, type FirstCharge } from "@/lib/bookingStatus";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ReservationsForecast, { useReservations, type ReservationRow } from "@/components/admin/ReservationsForecast";
import { RESERVATION_SERVICE_LABEL, type ReservableService } from "@/lib/launch";
import CleaningWalkthroughCalendar from '@/components/admin/CleaningWalkthroughCalendar';
import CleaningVerification from '@/components/admin/CleaningVerification';
import CleaningTeamStaffing from '@/components/admin/CleaningTeamStaffing';
import CallBackButton from '@/components/admin/CallBackButton';

const SIZE_WORD: Record<string, string> = { "1": "S1", "2": "S2", "3": "S3", "4": "Estate", "5": "Estate Plus", quote: "walkthrough" };
const HEARD: Record<string, string> = { door_hanger: "Door hanger", nextdoor: "Nextdoor", google: "Google", facebook_instagram: "Facebook-Instagram", referral: "Friend or neighbor", partner_location: "Partner location", other: "Other" };

export default function AdminReservations() {
  const { rows, reload } = useReservations();
  const [open, setOpen] = useState<ReservationRow | null>(null);
  const qc = useQueryClient();
  // Where each confirmed card's first charge stands (charged only after the first completed visit).
  const charges = useQuery({
    queryKey: ["admin-first-charges"],
    queryFn: async () => {
      const { data, error } = await supabase.from("subscriptions").select("id, first_charge_deferred, card_confirmed_at, first_charge_at, first_charge_hold").eq("first_charge_deferred", true);
      if (error) throw error;
      return new Map((data ?? []).map((c) => [c.id as string, c as FirstCharge]));
    },
  });
  const release = async (subscriptionId: string, name: string) => {
    if (!confirm(`Release the first charge for ${name}? The card is charged on the next hourly check.`)) return;
    const { data, error } = await supabase.rpc("admin_release_first_charge", { _subscription: subscriptionId });
    const out = data as { ok?: boolean; error?: string } | null;
    if (error || !out?.ok) alert(`Could not release: ${out?.error ?? error?.message}`);
    void qc.invalidateQueries({ queryKey: ["admin-first-charges"] });
  };
  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:px-8">
      <Helmet><title>Bookings | Tidy Admin</title></Helmet>
      <div className="mx-auto max-w-6xl space-y-6">
        <div><h1 className="text-2xl font-black tracking-tight text-foreground">Bookings</h1>
          <p className="mt-1 text-sm text-muted-foreground">Bookings in the order they came in. Confirm a first visit and the card link sends itself 48 hours before it; the first charge comes only after that visit is completed.</p></div>
        <ReservationsForecast />
        <CleaningWalkthroughCalendar />
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm" data-testid="reservations-table">
            <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>
              {["#", "Member", "Services · size · cadence", "ZIP", "Preferred", "Est. $/mo", "Heard", "Status", ""].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {(rows ?? []).map((r, i) => (
                <tr key={r.id} className="border-t border-border align-top" data-testid="reservation-row">
                  <td className="px-3 py-2 tabular-nums text-muted-foreground">{i + 1}</td>
                  <td className="px-3 py-2"><div className="font-semibold">{r.first_name} {r.last_name}{r.is_test_row && <span className="ml-1 text-xs text-destructive">TEST</span>}</div><div className="text-xs text-muted-foreground">{r.email} · {r.phone}</div><div className="text-xs text-muted-foreground">{r.street}</div><div className="mt-1"><CallBackButton phone={r.phone} name={r.first_name} kind="reservation" id={r.id} /></div></td>
                  <td className="px-3 py-2 text-xs">{r.services.map((s) => {
                    const l = r.lines.find((x) => x.service === s);
                    return <div key={s}>{RESERVATION_SERVICE_LABEL[s as ReservableService] ?? s} · {l?.size != null ? SIZE_WORD[String(l.size)] ?? l.size : "—"} · {l?.cadence ?? "—"}{s === 'cleaning' && r.cleaning_selected_range && <div className="text-muted-foreground">{r.cleaning_selected_range} · {r.cleaning_bathrooms} baths · {r.cleaning_verified_at ? 'Size verified' : 'Verify size'}{l?.size === 5 && !r.cleaning_team_ready ? ' · Needs team' : ''}</div>}{r.waitlist_services.includes(s) && <span className="ml-1 font-semibold text-destructive">waitlist</span>}</div>;
                  })}</td>
                  <td className="px-3 py-2 tabular-nums">{r.zip}</td>
                  <td className="px-3 py-2 text-xs">{r.preferred_day} · {r.preferred_time}</td>
                  <td className="px-3 py-2 tabular-nums">${(r.monthly_cents / 100).toFixed(2)}</td>
                  <td className="px-3 py-2 text-xs">{HEARD[r.heard_from] ?? r.heard_from}{r.heard_other ? ` · ${r.heard_other}` : ""}</td>
                  <td className="px-3 py-2 text-xs" data-testid="booking-status"><span className="font-semibold">{bookingStatusLabel(r.status)}</span>{r.invited_at && <div className="text-muted-foreground">link sent {new Date(r.invited_at).toLocaleDateString()}</div>}{r.first_visit_on && <div className="text-muted-foreground">First visit {new Date(`${r.first_visit_on}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</div>}{r.assigned_day && <div className="text-muted-foreground">{r.assigned_day}, {r.assigned_window} · {r.assigned_pro_first_name}</div>}{(() => { const c = r.subscription_id ? charges.data?.get(r.subscription_id) : null; const line = firstChargeLine(c); return line ? <div className="mt-1 text-foreground">{line}{firstChargeHeld(c) && <Button size="sm" variant="outline" className="ml-2 h-6 px-2 text-xs" onClick={() => release(r.subscription_id!, r.first_name)}>Release</Button>}</div> : null; })()}</td>
                  <td className="px-3 py-2">{r.status !== "converted" && r.status !== "canceled" && <Button size="sm" onClick={() => setOpen(r)}>{r.first_visit_on ? "Change first visit" : "Confirm first visit"}</Button>}</td>
                </tr>
              ))}
              {rows && rows.length === 0 && <tr><td colSpan={9} className="px-3 py-6 text-center text-muted-foreground">No bookings yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {open && <ConvertDialog r={open} onClose={() => { setOpen(null); reload(); }} />}
    </main>
  );
}

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const CONFIRM_ERROR: Record<string, string> = {
  date_must_be_future: "Pick a date after today.",
  before_earliest_visit_day: "That is before the earliest visit day set in Launch dates.",
  no_start_date_set: "Set the first-visit date for this service in Launch dates first.",
  no_visit_day: "That date is a no-visit day.",
  day_not_covered: "No Tidy Pro covers that weekday for every service on this booking. Pick another day.",
};

function ConvertDialog({ r, onClose }: { r: ReservationRow; onClose: () => void }) {
  const [date, setDate] = useState(r.first_visit_on ?? "");
  const [win, setWin] = useState(r.assigned_window ?? (r.preferred_time === "morning" ? "9–11 AM" : "1–3 PM"));
  const [pro, setPro] = useState(r.assigned_pro_first_name ?? "");
  const [preview, setPreview] = useState<{ subject: string; html: string; sms: string; to: string } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const call = async (action: "preview" | "confirm_first_visit") => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("reservation-admin", { body: { action, id: r.id, date, window: win, pro_first_name: pro } });
    setBusy(false);
    // A refused request still carries the reason in its body.
    const detail = data ?? (await (error as { context?: Response } | null)?.context?.json?.().catch(() => null));
    if (error || !data?.ok) { setResult(`Not saved: ${CONFIRM_ERROR[detail?.error] ?? detail?.error ?? error?.message}`); return; }
    if (action === "preview") setPreview(data);
    else setResult(`Saved. Nothing was sent. The card link goes ${new Date(data.link_sends_at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", timeZone: "America/New_York" })} ET or the next hourly check after it, inside texting hours.`);
  };
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(date) && win.length >= 3 && pro.length >= 1;
  const input = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Confirm {r.first_name}'s first visit</DialogTitle></DialogHeader>
        {r.services.includes('cleaning') && <CleaningVerification reservationId={r.id} onSaved={()=>{ setPreview(null); setResult('Measurement saved. Reopen this booking to refresh its verification status.'); }} />}
        {(r.cleaning_verified_size==='5'||r.cleaning_selected_size==='5')&&<CleaningTeamStaffing reservationId={r.id}/>}
        <p className="text-xs text-muted-foreground">Asked for: {r.preferred_day} · {r.preferred_time}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs">First visit date<input type="date" min={tomorrow()} className={input} value={date} onChange={(e) => { setDate(e.target.value); setPreview(null); }} data-testid="first-visit-date" /></label>
          <label className="text-xs">Arrival window<input className={input} value={win} onChange={(e) => setWin(e.target.value)} /></label>
          <label className="text-xs">Pro first name<input className={input} value={pro} onChange={(e) => setPro(e.target.value)} /></label>
        </div>
        <p className="text-xs text-muted-foreground">Saving sends nothing. 48 hours before the visit, one email{r.sms_consent ? " and one text" : " (no text, they didn't opt in)"} goes out with a personal link to confirm and add a card. Still no card 24 hours before: one reminder, then you get an alert. Nothing is charged until after the first visit is completed.</p>
        <div className="flex gap-2">
          <Button variant="outline" disabled={!ok || busy} onClick={() => call("preview")}>Preview the card link</Button>
          <Button disabled={!ok || busy} onClick={() => call("confirm_first_visit")} data-testid="confirm-first-visit">Confirm first visit</Button>
        </div>
        {result && <p className={`text-sm font-semibold ${result.startsWith("Saved") ? "text-primary" : "text-destructive"}`} data-testid="convert-result">{result}</p>}
        {preview && (<div className="space-y-2">
          <p className="text-xs"><b>To:</b> {preview.to} · <b>Subject:</b> {preview.subject}</p>
          <p className="rounded border border-border bg-muted/40 p-2 text-xs"><b>Text:</b> {preview.sms}</p>
          <iframe title="Email preview" srcDoc={preview.html} className="h-[520px] w-full rounded border border-border bg-background" />
        </div>)}
      </DialogContent>
    </Dialog>
  );
}
