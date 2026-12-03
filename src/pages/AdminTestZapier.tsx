import "@/styles/area-utilities.css";
/**
 * /admin/test-zapier — Phase 6 verification helper.
 *
 * Lets the signed-in admin trigger each Zapier event with a stub payload
 * and inspect the response. Same admin gating as setup-stripe-catalog
 * (server-side verified inside the edge function).
 *
 * Remove once all 7 webhook URLs are confirmed wired in Zapier.
 */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type EventName =
  | "welcome_signup"
  | "subscription_confirmed"
  | "visit_scheduled"
  | "visit_on_the_way"
  | "visit_complete"
  | "payment_failed"
  | "password_reset";

interface EventDef {
  name: EventName;
  active: boolean;
  defaultPayload: Record<string, unknown>;
}

const EVENTS: EventDef[] = [
  {
    name: "welcome_signup",
    active: true,
    defaultPayload: { email: "test+welcome@jointidy.co", first_name: "Test" },
  },
  {
    name: "subscription_confirmed",
    active: true,
    defaultPayload: {
      services: ["cleaning"],
      frequency: "biweekly",
      monthly_total_cents: 15900,
      zip: "33156",
    },
  },
  {
    name: "payment_failed",
    active: true,
    defaultPayload: { amount_cents: 15900, attempt_count: 1 },
  },
  // Visit events have no Zap; they send a Brevo template directly, so the stub
  // must carry every merge field the template requires.
  {
    name: "visit_scheduled",
    active: true,
    defaultPayload: {
      email: "test+visit@jointidy.co",
      first_name: "Test",
      service_type: "Home Cleaning",
      service_date: "Sample date",
      time_window: "9:00–11:00 AM",
      service_address: "Test address, 33156",
    },
  },
  {
    name: "visit_on_the_way",
    active: true,
    defaultPayload: {
      email: "test+visit@jointidy.co",
      first_name: "Test",
      service_type: "Home Cleaning",
      service_date: "Sample date",
      time_window: "9:00–11:00 AM",
      service_address: "Test address, 33156",
    },
  },
  {
    name: "visit_complete",
    active: true,
    defaultPayload: {
      email: "test+visit@jointidy.co",
      first_name: "Test",
      service_type: "Home Cleaning",
      service_address: "Test address, 33156",
      completion_time: "10:45 AM",
      pro_name: "Test Pro",
    },
  },
  {
    name: "password_reset",
    active: false,
    defaultPayload: { email: "test+reset@jointidy.co" },
  },
];

/**
 * supabase-js turns any non-2xx into a generic "Edge Function returned a
 * non-2xx status code". The function's own JSON body says what actually broke
 * (unauthorized, vendor rejection, validation) — read it so the test shows it.
 */
async function invokeWithBody(fn: string, body: unknown): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (!error) return (data ?? {}) as Record<string, unknown>;
  const ctx = (error as { context?: unknown }).context;
  if (ctx instanceof Response) {
    const parsed = await ctx.clone().json().catch(() => null);
    return { ok: false, http_status: ctx.status, ...(parsed && typeof parsed === "object" ? parsed : { error: error.message }) };
  }
  return { ok: false, error: error.message };
}

interface Result {
  ok: boolean;
  skipped?: string;
  status?: number;
  dispatched?: boolean;
  error?: string;
  details?: unknown;
}

export default function AdminTestZapier() {
  const [running, setRunning] = useState<EventName | null>(null);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [lang, setLang] = useState<"en" | "es">("en");

  const fire = async (def: EventDef) => {
    setRunning(def.name);
    setResults((r) => ({ ...r, [def.name]: { ok: false } }));

    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) {
      setResults((r) => ({
        ...r,
        [def.name]: { ok: false, error: "Sign in as admin first." },
      }));
      setRunning(null);
      return;
    }

    const data = await invokeWithBody("send-zapier-event", {
      event_name: def.name,
      lang,
      user_id: sess.session.user.id,
      payload: def.defaultPayload,
    });
    setResults((r) => ({ ...r, [def.name]: data as unknown as Result }));
    setRunning(null);
  };

  const [configState, setConfigState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [configMsg, setConfigMsg] = useState<string>("");

  const configureTrigger = async () => {
    setConfigState("running");
    setConfigMsg("");
    const { data, error } = await supabase.functions.invoke("setup-welcome-trigger", { body: {} });
    if (error || !data?.ok) {
      setConfigState("error");
      setConfigMsg(error?.message ?? data?.error ?? "Unknown error");
      return;
    }
    setConfigState("done");
    setConfigMsg("Trigger key stored in vault. welcome_signup trigger will now fire on new signups.");
  };

  return (
    <div className="min-h-screen bg-slate-50 px-6 py-16">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-black text-slate-900">Zapier event tester</h1>
        <p className="mt-3 text-sm text-slate-600">
          Fires <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">send-zapier-event</code> with a stub
          payload. Events without a configured <code>ZAP_*_URL</code> secret return{" "}
          <code>skipped: "no_url_configured"</code> — that's expected for events not yet wired.
        </p>

        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-semibold text-slate-900">One-time: configure welcome_signup DB trigger</p>
          <p className="mt-1 text-xs text-slate-600">
            Stores the service role key in pg vault so the auth.users insert trigger can authenticate
            its call to send-zapier-event. Idempotent.
          </p>
          <button
            type="button"
            onClick={configureTrigger}
            disabled={configState === "running"}
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {configState === "running" ? "Configuring…" : "Configure trigger key"}
          </button>
          {configState !== "idle" && (
            <p
              className={`mt-2 text-xs ${
                configState === "done" ? "text-emerald-700" : configState === "error" ? "text-rose-700" : "text-slate-600"
              }`}
            >
              {configMsg}
            </p>
          )}
        </div>

        <TwilioSelfTest />

        <div className="mt-6 flex items-center gap-3 text-sm">
          <span className="font-semibold text-slate-700">Lang:</span>
          <button
            type="button"

            onClick={() => setLang("en")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              lang === "en" ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"
            }`}
          >
            en
          </button>
          <button
            type="button"
            onClick={() => setLang("es")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              lang === "es" ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"
            }`}
          >
            es
          </button>
        </div>

        <div className="mt-8 space-y-4">
          {EVENTS.map((def) => {
            const res = results[def.name];
            return (
              <div
                key={def.name}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <code className="text-sm font-bold text-slate-900">{def.name}</code>
                      {!def.active && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                          deferred
                        </span>
                      )}
                    </div>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                      {JSON.stringify(def.defaultPayload, null, 2)}
                    </pre>
                  </div>
                  <button
                    type="button"
                    onClick={() => fire(def)}
                    disabled={running === def.name}
                    className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {running === def.name ? "Firing…" : "Fire"}
                  </button>
                </div>

                {res && (
                  <div
                    className={`mt-3 rounded-lg border p-3 text-xs ${
                      res.ok
                        ? res.skipped
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    <pre className="overflow-x-auto whitespace-pre-wrap break-all">
                      {JSON.stringify(res, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Twilio direct-send self-test (Phase 6 pivot)
// -----------------------------------------------------------------------------
function TwilioSelfTest() {
  // Must NOT default to the Tidy sending number — Twilio rejects a send where
  // To and From are the same number.
  const [to, setTo] = useState("");
  const [body, setBody] = useState(
    "Tidy backend test — Phase 6 SMS now self-served via direct Twilio.",
  );
  const [key, setKey] = useState("phase6_self_test_001");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const fire = async () => {
    setRunning(true);
    setResult(null);
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) {
      setResult({ ok: false, error: "Sign in as admin first." });
      setRunning(false);
      return;
    }
    setResult(await invokeWithBody("send-twilio-sms", { to_phone_e164: to, body, idempotency_key: key }));
    setRunning(false);
  };

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-sm font-semibold text-slate-900">Twilio direct SMS self-test</p>
      <p className="mt-1 text-xs text-slate-600">
        Calls <code>send-twilio-sms</code> directly. Quiet hours (9pm–9am ET) will return{" "}
        <code>sent: false, reason: "quiet_hours"</code>. Same idempotency key within 24h dedupes.
      </p>
      <div className="mt-3 grid gap-2">
        <input
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="Your own mobile, e.g. +13055551234 (not the Tidy number)"
          className="rounded-md border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="idempotency_key"
          className="rounded-md border border-slate-300 px-3 py-2 text-xs"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={2}
          className="rounded-md border border-slate-300 px-3 py-2 text-xs"
        />
        <button
          type="button"
          onClick={fire}
          disabled={running}
          className="self-start rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
        >
          {running ? "Sending…" : "Send test SMS"}
        </button>
      </div>
      {result && (
        <pre
          className={`mt-3 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border p-3 text-xs ${
            result.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}

