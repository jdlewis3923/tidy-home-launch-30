import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/tidy-official-logo.webp";

/** Neighborhood Partner Program sign-up (QR on the partner one-pager). Every submission lands in
 *  public.partner_signups and raises an urgent owner alert (DB trigger partner_signup_alert). */
export default function PartnerJoin() {
  const src = new URLSearchParams(window.location.search).get("src")?.slice(0, 80) || null;
  const [f, setF] = useState({ business_name: "", owner_name: "", address: "", mobile: "", email: "", dropoff_day: "", signature: "" });
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "done" | "error">("idle");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const ok = f.business_name.trim().length > 1 && f.owner_name.trim() && (f.mobile.trim() || f.email.trim()) && f.signature.trim() && agreed;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ok) return;
    setState("saving");
    const row = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]));
    const { error } = await supabase.from("partner_signups" as never).insert({ ...row, agreed, src } as never);
    setState(error ? "error" : "done");
  }

  const input = "w-full rounded-lg border border-[#C9D1DC] bg-white px-4 py-3 text-[16px] text-[#0B1F3A] outline-none focus:border-[#1E6FE8]";
  const label = "mb-1 block text-[13px] font-semibold text-[#0B1F3A]";

  return (
    <main className="min-h-screen bg-[#EAF1F8]" style={{ fontFamily: "Montserrat, sans-serif" }}>
      <header className="bg-[#0B1F3A] px-5 py-5" style={{ borderBottom: "5px solid #FFC72C" }}>
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <img src={logo} alt="Tidy" className="h-12 w-12 rounded-full" />
          <div className="text-white">
            <div className="text-[11px] font-semibold tracking-[0.42em]">HOME CONCIERGE</div>
            <div className="text-[20px] font-black leading-tight">Neighborhood Partner Program</div>
          </div>
        </div>
      </header>
      <section className="mx-auto max-w-xl px-5 py-8">
        {state === "done" ? (
          <div className="rounded-2xl bg-white p-7 text-center shadow-sm">
            <div className="text-[28px] font-black text-[#0B1F3A]">Welcome to the program.</div>
            <p className="mt-3 text-[16px] text-[#334155]">Thank you, {f.owner_name.split(" ")[0] || "partner"}. Tidy will confirm your sign drop-off and send your personal QR code.</p>
            <p className="mt-4 text-[14px] text-[#475569]">Questions: (786) 829-1141 · hello@jointidy.co</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
            <div>
              <h1 className="text-[26px] font-black leading-tight text-[#0B1F3A]">Partner sign-up</h1>
              <p className="mt-1 text-[14px] text-[#475569]">$50 to you · $50 to your customers · $0 cost. No contract; remove anytime.</p>
            </div>
            <div><label className={label} htmlFor="pj-b">Business name *</label><input id="pj-b" className={input} value={f.business_name} onChange={set("business_name")} autoComplete="organization" /></div>
            <div><label className={label} htmlFor="pj-o">Owner / manager *</label><input id="pj-o" className={input} value={f.owner_name} onChange={set("owner_name")} autoComplete="name" /></div>
            <div><label className={label} htmlFor="pj-a">Business address</label><input id="pj-a" className={input} value={f.address} onChange={set("address")} autoComplete="street-address" /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className={label} htmlFor="pj-m">Mobile *</label><input id="pj-m" className={input} type="tel" value={f.mobile} onChange={set("mobile")} autoComplete="tel" /></div>
              <div><label className={label} htmlFor="pj-e">Email</label><input id="pj-e" className={input} type="email" value={f.email} onChange={set("email")} autoComplete="email" /></div>
            </div>
            <div><label className={label} htmlFor="pj-d">Preferred day for sign drop-off</label><input id="pj-d" className={input} value={f.dropoff_day} onChange={set("dropoff_day")} /></div>
            <div><label className={label} htmlFor="pj-s">Signature (type your full name) *</label><input id="pj-s" className={input} value={f.signature} onChange={set("signature")} /></div>
            <label className="flex items-start gap-3 text-[14px] text-[#334155]">
              <input type="checkbox" className="mt-1 h-5 w-5" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>I agree to display the Tidy partner sign. My business earns $50 for every customer who becomes a paying member through our code.</span>
            </label>
            <button type="submit" disabled={!ok || state === "saving"} className="w-full rounded-full bg-[#FFC72C] px-6 py-4 text-[17px] font-black text-[#0B1F3A] disabled:opacity-50">
              {state === "saving" ? "Saving…" : "Join the program →"}
            </button>
            {state === "error" && <p className="text-[14px] font-semibold text-[#B45309]">Something didn't save. Please call (786) 829-1141 and we'll sign you up.</p>}
          </form>
        )}
      </section>
    </main>
  );
}
