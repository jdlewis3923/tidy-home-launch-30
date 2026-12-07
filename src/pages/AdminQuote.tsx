import "@/styles/area-utilities.css";
/**
 * Admin — Quote calculator (/admin/quote). Mobile-first. Prices, bands and wording come from the
 * same canon as /founding; this page only reads them. It can send a prefilled quote link and
 * start a phone sign-up that the customer confirms from their own phone.
 */
import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useHasRoleState } from "@/hooks/useHasRole";
import { useFoundingCounts } from "@/hooks/useFoundingCounts";
import { useCarBooking } from "@/hooks/useCarBooking";
import { fetchFoundingPrices } from "@/lib/foundingTracker";
import { FOUNDING_ZIPS, FOUNDING_CAP, FOUNDING_BENEFITS } from "@/lib/launch";
import { BILLED_MONTHLY, CLEANING_BANDS, CLEANING_MONTHLY, LAWN_BANDS, VISITS_PER_MONTH, cleaningBand, cleaningSizeFromRange, lookupKeyFor, type CanonCadence, type CanonSize, type CleaningSize } from "@/lib/pricing-canon";
import { CADENCE_WORDS, perVisitPrice, priceLine, totalLine, visitsLabel, visitsPerMonth } from "@/lib/priceDisplay";
import { buildFoundingLink } from "@/lib/foundingLink";
import { BATH_OPTIONS, toEstimate, withTurfCheck, TURF_CHECKS, type AddressEstimate } from "@/lib/addressEstimate";
import CallBackButton from "@/components/admin/CallBackButton";

type Svc = "cleaning" | "lawn" | "detailing";
const NAME: Record<Svc, string> = { cleaning: "House Cleaning", lawn: "Lawn Care", detailing: "Car Care" };
const CADENCES: CanonCadence[] = ["monthly", "biweekly", "weekly"];
const box = "rounded-xl border border-border bg-card p-4";
const input = "mt-1 w-full min-h-[44px] rounded-lg border border-border bg-background px-3 text-base";
const chip = (on: boolean) => `min-h-[44px] rounded-lg border-2 px-3 text-sm font-semibold ${on ? "border-primary bg-primary/10" : "border-border bg-background"}`;
const failure = async (error: unknown, data: { error?: unknown } | null) => {
  const raw = error instanceof FunctionsHttpError ? await error.context.text().catch(() => "") : "";
  try { const parsed = JSON.parse(raw); return typeof parsed.error === "string" ? parsed.error : JSON.stringify(parsed.error); } catch { return String(data?.error ?? (error as Error | null)?.message ?? "Something went wrong"); }
};

export default function AdminQuote() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const carEnabled = useCarBooking();
  const counts = useFoundingCounts();
  const [prices, setPrices] = useState<Record<string, number> | null>(null);
  useEffect(() => { void fetchFoundingPrices(() => supabase.functions.invoke("founding-prices")).then(setPrices); }, []);

  const [zip, setZip] = useState(params.get("zip") && (FOUNDING_ZIPS as readonly string[]).includes(params.get("zip")!) ? params.get("zip")! : "33186");
  const [street, setStreet] = useState(params.get("street") ?? "");
  const [services, setServices] = useState<Svc[]>(["cleaning", "lawn"]);
  const [range, setRange] = useState<CleaningSize>(1);
  const [baths, setBaths] = useState("2");
  const [lawn, setLawn] = useState<CanonSize>(1);
  const [car, setCar] = useState<CanonSize>(1);
  const [cadence, setCadence] = useState<Record<"cleaning" | "lawn", CanonCadence>>({ cleaning: "biweekly", lawn: "biweekly" });
  const [c, setC] = useState({ first: params.get("first") ?? "", last: params.get("last") ?? "", email: params.get("email") ?? "", phone: params.get("phone") ?? "", lang: (params.get("lang") === "es" ? "es" : "en") as "en" | "es", textOk: false });
  const [estimate, setEstimate] = useState<AddressEstimate | null>(null);
  const [lookup, setLookup] = useState<"idle" | "busy" | "missed">("idle");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");
  const es = c.lang === "es";

  const active = services.filter(s => s !== "detailing" || carEnabled);
  const cleanSize = cleaningSizeFromRange(range, Number(baths));
  const lines = useMemo(() => active.map(svc => {
    if (svc === "cleaning") {
      if (cleanSize === "quote") return { service: svc, size: "quote" as const, cadence: cadence.cleaning, monthly: 0, label: "Custom quote" };
      return { service: svc, size: cleanSize as CleaningSize, cadence: cadence.cleaning, monthly: CLEANING_MONTHLY[cleanSize as CleaningSize][cadence.cleaning], label: cleaningBand(cleanSize as CleaningSize)?.name ?? "" };
    }
    const size = svc === "lawn" ? lawn : car;
    const cad: CanonCadence = svc === "detailing" ? "monthly" : cadence.lawn;
    const cents = prices?.[lookupKeyFor(svc, size, cad)];
    return { service: svc, size, cadence: svc === "detailing" ? null : cad, monthly: cents ? cents / 100 : BILLED_MONTHLY[svc][size][cad], label: svc === "lawn" ? LAWN_BANDS[size - 1].name : ["Sedan", "SUV", "Truck · 3-row · Van"][size - 1] };
  }), [active.join(","), cleanSize, cadence, lawn, car, prices]); // eslint-disable-line react-hooks/exhaustive-deps
  const custom = lines.some(l => l.size === "quote");
  const total = lines.reduce((n, l) => n + l.monthly, 0);
  const gifts = active.length >= 3 ? 2 : active.length === 2 ? 1 : 0;
  const left = counts.data ? Math.max(0, FOUNDING_CAP - (counts.data.byZip[zip] ?? 0)) : null;
  const url = buildFoundingLink("https://jointidy.co", { zip, services: active, cadence, cleaningRange: range, baths, lawn, car, street: street.trim() || undefined }, "quote");
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email);
  const phoneOk = c.phone.replace(/\D/g, "").replace(/^1/, "").length === 10;

  const pending = useQuery({
    queryKey: ["assisted-reservations"], enabled: !!hasRole,
    queryFn: async () => (await supabase.from("assisted_reservations").select("id, created_at, status, first_name, last_name, phone, email, monthly_cents, token, lang, sent_at, reminded_at, expires_at, confirmed_at, is_test").order("created_at", { ascending: false }).limit(25)).data ?? [],
  });
  const quotes = useQuery({
    queryKey: ["quote-links"], enabled: !!hasRole,
    queryFn: async () => (await supabase.from("quote_links").select("id, created_at, first_name, phone, email, total_cents, sms_status, email_status, is_test").order("created_at", { ascending: false }).limit(10)).data ?? [],
  });

  const lookUp = async () => {
    if (street.trim().length < 5) return;
    setLookup("busy");
    const { data, error } = await supabase.functions.invoke("address-estimate", { body: { street: street.trim(), zip } });
    const found = error ? null : toEstimate(data, street.trim(), zip);
    setEstimate(found); setLookup(found ? "idle" : "missed");
    if (!found) return;
    if (found.cleaning_range && found.cleaning_range !== "quote") setRange(found.cleaning_range);
    if (found.cleaning_baths) setBaths(found.cleaning_baths);
    if (found.lawn_size && found.lawn_size !== "quote") setLawn(found.lawn_size as CanonSize);
  };

  const sendQuote = async () => {
    const channels = [phoneOk && c.textOk ? "sms" : null, emailOk ? "email" : null].filter(Boolean);
    if (!channels.length) { setNote({ ok: false, text: "Add an email, or a mobile number with the caller's OK to text." }); return; }
    if (!window.confirm(`Send this quote (${totalLine(total)}) to ${c.first || "the customer"} by ${channels.join(" and ")}?`)) return;
    setBusy("quote"); setNote(null);
    const { data, error } = await supabase.functions.invoke("admin-quote", { body: {
      first_name: c.first, phone: phoneOk ? c.phone : undefined, email: emailOk ? c.email : undefined, zip, lang: c.lang, url, channels, text_ok: c.textOk,
      lines: lines.filter(l => l.size !== "quote").map(l => ({ service: l.service, cadence: l.cadence, monthly: l.monthly, label: l.label })),
      partial_lead_id: params.get("lead") || undefined, map_message_id: params.get("map") || undefined, estimate: estimate ?? undefined,
    } });
    setBusy("");
    if (error || !data?.ok) { setNote({ ok: false, text: await failure(error, data) }); return; }
    setNote({ ok: true, text: `Quote link logged. Text: ${data.sms ?? "not sent"} · Email: ${data.email ?? "not sent"}` });
    void qc.invalidateQueries({ queryKey: ["quote-links"] });
  };

  const createPhone = async () => {
    if (!c.first.trim() || !emailOk || !phoneOk || street.trim().length < 5) { setNote({ ok: false, text: "A phone sign-up needs first name, email, mobile and street address." }); return; }
    if (custom) { setNote({ ok: false, text: "This home needs a custom quote and walkthrough. Send the quote link instead." }); return; }
    if (!window.confirm(`Create a phone sign-up for ${c.first} (${totalLine(total)}) and send the confirm link by email${c.textOk ? " and text" : ""}?`)) return;
    setBusy("phone"); setNote(null);
    const payload = {
      page: "founding", first_name: c.first.trim(), last_name: c.last.trim(), email: c.email.trim(), phone: c.phone.trim(), services: active,
      street: street.trim(), city: "Miami", zip, preferred_day: "No preference", preferred_time: "morning", lang: c.lang, gift_addons: [],
      lines: lines.map(l => ({ service: l.service, size: l.size, cadence: l.cadence, monthly: l.monthly, visits_per_month: l.service === "detailing" ? 3 : VISITS_PER_MONTH[l.cadence as CanonCadence] })),
      quote: { total, src: "phone", frequencies: cadence, cleaningRange: range, bathrooms: baths, homeSqFt: cleaningBand(range)?.maxSqFt ?? null, lawnChoice: ["small", "standard", "large"][lawn - 1], billing_period: "monthly" },
      ...(active.includes("cleaning") ? { cleaning_selected_size: String(range), cleaning_selected_range: cleaningBand(range)?.range, cleaning_bathrooms: Number(baths) } : {}),
      ...(estimate ? { size_estimate: estimate } : {}),
    };
    const { data, error } = await supabase.functions.invoke("assisted-reservation", { body: { action: "create", payload, text_ok: c.textOk } });
    setBusy("");
    if (error || !data?.ok) { setNote({ ok: false, text: await failure(error, data) }); return; }
    setNote({ ok: true, text: `Waiting for ${c.first} to confirm. Email: ${data.email} · Text: ${data.sms}. Link: ${data.url}` });
    void qc.invalidateQueries({ queryKey: ["assisted-reservations"] });
  };

  if (isLoading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  if (!hasRole) return <div className="min-h-screen flex items-center justify-center px-6 text-center"><div><h1 className="text-xl font-semibold mb-2">Admins only</h1><Link to="/login" className="text-primary underline">Go to login</Link></div></div>;

  return (
    <main className="min-h-screen bg-background px-4 py-6 text-foreground">
      <Helmet><title>Quote calculator | Tidy Admin</title></Helmet>
      <div className="mx-auto max-w-xl space-y-4">
        <div><h1 className="text-2xl font-black tracking-tight">Quote calculator</h1><p className="mt-1 text-sm text-muted-foreground">Same prices and sizes as the website. Use it on a call.</p></div>

        <section className={box} aria-label="Home">
          <fieldset><legend className="text-sm font-bold">ZIP</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">{FOUNDING_ZIPS.map(z => <button key={z} type="button" aria-pressed={zip === z} className={chip(zip === z)} onClick={() => setZip(z)}>{z}</button>)}</div>
          </fieldset>
          <label className="mt-3 block text-sm font-bold" htmlFor="q-street">Street address</label>
          <div className="flex gap-2"><input id="q-street" className={input} value={street} onChange={e => setStreet(e.target.value)} placeholder="12345 SW 120 St" autoComplete="off" />
            <Button type="button" variant="outline" className="mt-1 min-h-[44px] shrink-0" disabled={street.trim().length < 5 || lookup === "busy"} onClick={() => void lookUp()}>{lookup === "busy" ? "Looking…" : "Look up"}</Button></div>
          {estimate && <p className="mt-2 text-xs" data-testid="quote-estimate"><b>County records:</b> {estimate.living_sqft ? `${estimate.living_sqft.toLocaleString()} sq ft living` : "no living area"}{estimate.baths ? ` · ${estimate.baths} baths` : ""}{estimate.turf_sqft ? ` · about ${estimate.turf_sqft.toLocaleString()} sq ft grass only (${estimate.turf_method === "aerial" ? "aerial photo" : "county formula"}${estimate.turf_confidence ? `, ${Math.round(estimate.turf_confidence * 100)}% confidence` : ""}${estimate.turf_high_sqft && estimate.turf_high_sqft > estimate.turf_sqft ? `, up to ${estimate.turf_high_sqft.toLocaleString()} with shaded areas` : ""})` : ""}{estimate.lot_sqft ? ` (lot ${estimate.lot_sqft.toLocaleString()})` : ""}. Sizes pre-selected; we confirm before anything is charged.{estimate.parcel_url && <> <a className="text-primary underline" href={estimate.parcel_url} target="_blank" rel="noreferrer">Parcel</a></>}</p>}
          {estimate?.turf_ask && <fieldset className="mt-2" data-testid="quote-turf-check"><legend className="text-xs font-bold">Low confidence. Ask the caller: what is the yard like?</legend><div className="mt-1 flex flex-wrap gap-2">{TURF_CHECKS.map(o => <button key={o.key} type="button" aria-pressed={estimate.turf_check === o.key} className={chip(estimate.turf_check === o.key)} onClick={() => { const next = withTurfCheck(estimate, o.key); setEstimate(next); if (next.lawn_size && next.lawn_size !== "quote") setLawn(next.lawn_size as CanonSize); }}>{o.en}</button>)}</div></fieldset>}
          {lookup === "missed" && <p className="mt-2 text-xs text-muted-foreground">No county record found for that address. Pick sizes by hand.</p>}
        </section>

        <section className={box} aria-label="Services">
          <p className="text-sm font-bold">Services</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(["cleaning", "lawn", "detailing"] as Svc[]).map(svc => {
              const off = svc === "detailing" && !carEnabled;
              return <button key={svc} type="button" disabled={off} aria-pressed={active.includes(svc)} className={`${chip(active.includes(svc))} ${off ? "opacity-50" : ""}`} onClick={() => setServices(services.includes(svc) ? services.filter(x => x !== svc) : [...services, svc])}>{NAME[svc]}{off ? " (off)" : ""}</button>;
            })}
          </div>
          {active.includes("cleaning") && <div className="mt-4">
            <p className="text-sm font-bold">Home size</p>
            <div className="mt-2 grid grid-cols-2 gap-2">{CLEANING_BANDS.map(b => <button key={b.size} type="button" aria-pressed={range === b.size} className={chip(range === b.size)} onClick={() => setRange(b.size as CleaningSize)}>{b.name}<span className="block text-xs font-normal">{b.range}</span></button>)}</div>
            <label className="mt-3 block text-sm font-bold" htmlFor="q-baths">Bathrooms</label>
            <select id="q-baths" className={input} value={baths} onChange={e => setBaths(e.target.value)}>{BATH_OPTIONS.map(b => <option key={b} value={b}>{b === "7" ? "7+" : b}</option>)}</select>
            <Cadence label="Cleaning frequency" value={cadence.cleaning} onChange={v => setCadence({ ...cadence, cleaning: v })} />
          </div>}
          {active.includes("lawn") && <div className="mt-4">
            <p className="text-sm font-bold">Lawn size (grass only)</p>
            <div className="mt-2 grid grid-cols-3 gap-2">{LAWN_BANDS.map((b, i) => <button key={b.size} type="button" aria-pressed={lawn === b.size} className={chip(lawn === b.size)} onClick={() => setLawn(b.size as CanonSize)}>{b.name}<span className="block text-xs font-normal">{i === 0 ? "up to" : `${LAWN_BANDS[i - 1].maxSqFt.toLocaleString()}–`}{i === 0 ? ` ${b.maxSqFt.toLocaleString()}` : b.maxSqFt.toLocaleString()}</span></button>)}</div>
            <Cadence label="Lawn frequency" value={cadence.lawn} onChange={v => setCadence({ ...cadence, lawn: v })} />
          </div>}
          {active.includes("detailing") && <div className="mt-4"><p className="text-sm font-bold">Vehicle</p>
            <div className="mt-2 grid grid-cols-3 gap-2">{[1, 2, 3].map(n => <button key={n} type="button" aria-pressed={car === n} className={chip(car === n)} onClick={() => setCar(n as CanonSize)}>{["Sedan", "SUV", "Truck/Van"][n - 1]}</button>)}</div></div>}
        </section>

        <section className={`${box} border-primary`} aria-label="Quote" data-testid="quote-result">
          {lines.length === 0 ? <p className="text-sm text-muted-foreground">Pick a service.</p> : <>
            <ul className="divide-y divide-border">
              {lines.map(l => <li key={l.service} className="py-3" data-testid={`quote-line-${l.service}`}>
                <p className="font-bold">{NAME[l.service]} <span className="font-normal text-muted-foreground">· {l.label}</span></p>
                {l.size === "quote" ? <p className="text-sm">Custom quote: bathrooms push this home past Estate Plus. Needs a walkthrough.</p> : <>
                  <p className="text-sm font-semibold">{priceLine(l.monthly, l.cadence, false)}</p>
                  <dl className="mt-1 grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                    <div><dt>Monthly</dt><dd className="text-base font-bold text-foreground">${Math.round(l.monthly)}</dd></div>
                    <div><dt>Visits / month</dt><dd className="text-base font-bold text-foreground">{visitsLabel(Math.round(visitsPerMonth(l.cadence) * 10) / 10)}</dd></div>
                    <div><dt>Per visit</dt><dd className="text-base font-bold text-foreground">{l.cadence === "monthly" ? "" : "about "}${Math.round(perVisitPrice(l.monthly, l.cadence))}</dd></div>
                  </dl></>}
              </li>)}
            </ul>
            <p className="mt-3 flex items-baseline justify-between border-t border-border pt-3"><span className="font-bold">Total</span><span className="text-2xl font-black" data-testid="quote-total">{totalLine(total)}</span></p>
            <p className="mt-2 text-sm"><b>Bundle gifts:</b> {gifts === 0 ? "none (add a 2nd service for one free premium add-on every month)" : `${gifts} free premium add-on${gifts > 1 ? "s" : ""} every month`}</p>
            <p className="mt-1 text-sm"><b>Founding offer:</b> {left === null ? "…" : left > 0 ? `${left} of ${FOUNDING_CAP} founding homes left in ${zip}` : `Founding homes are full in ${zip} (standard terms)`}{left !== 0 && <> · {FOUNDING_BENEFITS.join(" · ")}</>}</p>
            <p className="mt-1 text-xs text-muted-foreground">No card to reserve. Nothing is charged until the first visit is confirmed. Do not quote a start date.</p>
          </>}
        </section>

        <section className={box} aria-label="Customer">
          <p className="text-sm font-bold">Customer</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold">First name<input className={input} value={c.first} onChange={e => setC({ ...c, first: e.target.value })} autoComplete="off" /></label>
            <label className="text-xs font-semibold">Last name<input className={input} value={c.last} onChange={e => setC({ ...c, last: e.target.value })} autoComplete="off" /></label>
          </div>
          <label className="mt-2 block text-xs font-semibold">Mobile<input className={input} type="tel" inputMode="tel" value={c.phone} onChange={e => setC({ ...c, phone: e.target.value })} autoComplete="off" /></label>
          <label className="mt-2 block text-xs font-semibold">Email<input className={input} type="email" value={c.email} onChange={e => setC({ ...c, email: e.target.value })} autoComplete="off" /></label>
          <div className="mt-3 grid grid-cols-2 gap-2">{(["en", "es"] as const).map(l => <button key={l} type="button" aria-pressed={c.lang === l} className={chip(c.lang === l)} onClick={() => setC({ ...c, lang: l })}>{l === "en" ? "English" : "Español"}</button>)}</div>
          <label className="mt-3 flex min-h-[44px] items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-[22px] w-[22px] shrink-0" checked={c.textOk} onChange={e => setC({ ...c, textOk: e.target.checked })} /><span>The caller said it's OK to text this number.</span></label>
          <p className="mt-2 break-all rounded-lg bg-muted p-2 text-xs" data-testid="quote-url">{url}</p>
          <div className="mt-3 grid gap-2">
            <Button type="button" className="min-h-[48px]" disabled={!lines.length || busy !== ""} onClick={() => void sendQuote()} data-testid="send-quote">{busy === "quote" ? "Sending…" : "Send quote link"}</Button>
            <Button type="button" variant="outline" className="min-h-[48px]" disabled={!lines.length || busy !== ""} onClick={() => void createPhone()} data-testid="create-phone">{busy === "phone" ? "Creating…" : "Phone sign-up: send confirm link"}</Button>
            <div className="flex flex-wrap items-center gap-2"><Button type="button" variant="ghost" className="min-h-[44px]" onClick={() => void navigator.clipboard?.writeText(url)}>Copy link</Button><CallBackButton phone={c.phone} name={c.first} kind="quote" /></div>
          </div>
          {note && <p role={note.ok ? "status" : "alert"} className={`mt-3 break-words text-sm ${note.ok ? "text-foreground" : "text-destructive"}`}>{note.text}</p>}
          <p className="mt-2 text-xs text-muted-foreground">Preview in {es ? "Spanish" : "English"}: {lines.filter(l => l.size !== "quote").map(l => priceLine(l.monthly, l.cadence, es)).join(" | ")}</p>
        </section>

        <section className={box} aria-label="Phone sign-ups">
          <p className="text-sm font-bold">Phone sign-ups</p>
          <p className="text-xs text-muted-foreground">Not counted and no founding number until the customer confirms. One reminder after 24 hours; expires after 7 days.</p>
          <ul className="mt-2 divide-y divide-border">
            {(pending.data ?? []).map(r => {
              const status = r.status === "pending_confirm" && new Date(r.expires_at) < new Date() ? "expired" : r.status;
              return <li key={r.id} className="py-3 text-sm" data-testid="assisted-row">
                <p className="font-semibold">{r.first_name} {r.last_name}{r.is_test && <span className="ml-1 text-xs text-destructive">TEST</span>} <span className="font-normal text-muted-foreground">· {totalLine(r.monthly_cents / 100)}</span></p>
                <p className="text-xs text-muted-foreground">{status === "pending_confirm" ? "Waiting for customer" : status}{r.reminded_at ? " · reminded" : ""} · sent {r.sent_at ? new Date(r.sent_at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—"}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <CallBackButton phone={r.phone} name={r.first_name} kind="assisted_reservation" id={r.id} />
                  {status === "pending_confirm" && <><Button type="button" size="sm" variant="ghost" className="min-h-[44px]" onClick={() => void navigator.clipboard?.writeText(`https://jointidy.co/reserve/confirm/phone/${r.token}${r.lang === "es" ? "?lang=es" : ""}`)}>Copy confirm link</Button>
                    <Button type="button" size="sm" variant="ghost" className="min-h-[44px] text-destructive" onClick={async () => { if (!window.confirm("Cancel this phone sign-up?")) return; await supabase.functions.invoke("assisted-reservation", { body: { action: "cancel", id: r.id } }); void pending.refetch(); }}>Cancel</Button></>}
                </div>
              </li>;
            })}
            {pending.data?.length === 0 && <li className="py-3 text-sm text-muted-foreground">None yet.</li>}
          </ul>
        </section>

        <section className={box} aria-label="Recent quote links">
          <p className="text-sm font-bold">Recent quote links</p>
          <ul className="mt-2 divide-y divide-border">
            {(quotes.data ?? []).map(q => <li key={q.id} className="py-2 text-sm"><b>{q.first_name || q.phone || q.email}</b>{q.is_test && <span className="ml-1 text-xs text-destructive">TEST</span>} · {totalLine((q.total_cents ?? 0) / 100)} · text {q.sms_status ?? "—"} · email {q.email_status ?? "—"}<span className="block text-xs text-muted-foreground">{new Date(q.created_at).toLocaleString("en-US", { timeZone: "America/New_York" })}</span></li>)}
            {quotes.data?.length === 0 && <li className="py-2 text-sm text-muted-foreground">None yet.</li>}
          </ul>
        </section>
      </div>
    </main>
  );
}

function Cadence({ label, value, onChange }: { label: string; value: CanonCadence; onChange: (value: CanonCadence) => void }) {
  return <fieldset className="mt-3"><legend className="text-sm font-bold">{label}</legend>
    <div className="mt-2 grid grid-cols-3 gap-2">{CADENCES.map(cad => <button key={cad} type="button" aria-pressed={value === cad} className={chip(value === cad)} onClick={() => onChange(cad)}>{CADENCE_WORDS[cad][0]}</button>)}</div>
  </fieldset>;
}
