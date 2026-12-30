import { useState, useRef, useEffect, useCallback } from "react";
import { chatContextLine, type ChatContext } from "@/lib/chatLauncher";
import { MessageCircle, X, Send, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import ChatNextStep from "./ChatNextStep";
import type { NextStep } from "@/lib/chatNextStep";
import { isInternalDevice } from "@/lib/internalDevice";

type Msg = { role: "user" | "assistant"; content: string; next?: NextStep | null };

const TIDY_PHONE = "(786) 829-1141";
const TIDY_PHONE_TEL = "+17868291141";
const VISITOR_KEY = "tidy_chat_visitor_id";
const NAME_KEY = "tidy_chat_name";
const EMAIL_KEY = "tidy_chat_email";

const GREETING_EN =
  "Hi! I'm Tidy's concierge assistant 👋 Ask me anything about cleaning, lawn care, detailing, pricing, or our service area.";

function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "ssr";
  let v = localStorage.getItem(VISITOR_KEY);
  if (!v) {
    v = "v_" + crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, v);
  }
  return v;
}

function TypingDots() {
  return (
    <span
      className="inline-flex items-center gap-1 py-1"
      role="status"
          aria-label="Assistant is typing"
    >
      <span className="h-1.5 w-1.5 animate-billing-bounce rounded-full bg-foreground/60" />
      <span
        className="h-1.5 w-1.5 animate-billing-bounce rounded-full bg-foreground/60"
        style={{ animationDelay: "0.15s" }}
      />
      <span
        className="h-1.5 w-1.5 animate-billing-bounce rounded-full bg-foreground/60"
        style={{ animationDelay: "0.3s" }}
      />
    </span>
  );
}

export default function ChatbotWidget({ openRequest }: { openRequest?: { context: ChatContext | null; at: number } | null }) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  // A one-time "Ask Tidy" label so visitors notice the assistant; hidden once used or dismissed this session.
  const [teaser, setTeaser] = useState(false);
  useEffect(() => {
    let seen = false; try { seen = !!sessionStorage.getItem("tidy:chat-teaser"); } catch { /* ok */ }
    if (seen) return;
    // Appears once the visitor scrolls past the first screen, so it never covers the ZIP, price or booking buttons up top.
    let hide = 0;
    const onScroll = () => { if (window.scrollY > window.innerHeight * 0.9) { window.removeEventListener("scroll", onScroll); setTeaser(true); hide = window.setTimeout(() => setTeaser(false), 12000); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.clearTimeout(hide); };
  }, []);
  const [nearTop, setNearTop] = useState(true);
  useEffect(() => { const f = () => setNearTop(window.scrollY < window.innerHeight * 0.6); f(); window.addEventListener("scroll", f, { passive: true }); return () => window.removeEventListener("scroll", f); }, []);
  const dismissTeaser = () => { setTeaser(false); try { sessionStorage.setItem("tidy:chat-teaser", "1"); } catch { /* ok */ } };
  useEffect(() => { if (open) dismissTeaser(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sit above any bottom bar the page shows (plan bar, call dock) so it never covers a button.
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const check = () => {
      const bars = Array.from(document.querySelectorAll<HTMLElement>(".founding-plan-bar, .founding-sticky-call, .home2-dock.is-on, [data-bottom-bar]"));
      const h = bars.reduce((m, el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom >= window.innerHeight - 4 && getComputedStyle(el).visibility !== "hidden" ? Math.max(m, window.innerHeight - r.top) : m; }, 0);
      setLift(h);
    };
    check(); const id = window.setInterval(check, 800);
    return () => window.clearInterval(id);
  }, []);
  const [chatContext, setChatContext] = useState<ChatContext | null>(null);
  useEffect(() => {
    if (!openRequest) return;
    setOpen(true);
    if (openRequest.context) setChatContext(openRequest.context);
  }, [openRequest]);
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: t(GREETING_EN) },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [escalated, setEscalated] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const visitorIdRef = useRef<string>(getOrCreateVisitorId());

  // Subscribe to admin replies for THIS conversation via Realtime.
  useEffect(() => {
    if (!conversationId) return;
    const channel = supabase
      .channel(`support_msg_${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "support_messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as {
            sender_type: string;
            body: string;
            direction: string;
          };
          // Only render admin replies (AI replies already returned inline).
          if (row.sender_type === "admin") {
            setMessages((prev) => [...prev, { role: "assistant", content: row.body }]);
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId]);

  // Keep the untouched opening message in the visitor's language.
  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].role === "assistant"
        ? [{ role: "assistant", content: t(GREETING_EN) }]
        : prev,
    );
  }, [t]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  // Only the latest quote keeps its choices, so there is never more than one next step on screen.
  const lastNext = messages.reduce((last, m, i) => (m.next ? i : last), -1);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput("");
    const userMsg: Msg = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "" }]);
    setSending(true);

    try {
      const storedName = typeof window !== "undefined" ? localStorage.getItem(NAME_KEY) : null;
      const storedEmail = typeof window !== "undefined" ? localStorage.getItem(EMAIL_KEY) : null;
      const { data: sess } = await supabase.auth.getUser();
      const authedEmail = sess?.user?.email ?? null;

      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-message`;
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          visitor_id: visitorIdRef.current,
          message: text,
          email: authedEmail || storedEmail,
          name: storedName,
          lang: language,
          context: chatContextLine(chatContext) || undefined,
          src: new URLSearchParams(window.location.search).get("src") || undefined,
          internal: isInternalDevice() || undefined,
          choices: true,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(
          data?.error || t("Couldn't reach Tidy. Try again or call ") + TIDY_PHONE,
        );
      }

      if (data.conversation_id) setConversationId(data.conversation_id);
      if (data.escalated) setEscalated(true);

      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = { role: "assistant", content: data.reply || "", next: data.next_step ?? null };
        return copy;
      });
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : t("Something went wrong");
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = { role: "assistant", content: errMsg };
        return copy;
      });
    } finally {
      setSending(false);
    }
  }, [input, sending, language, t, chatContext]);

  return (
    <>
      {teaser && !open && !nearTop && <div className="tidy-chat-teaser fixed right-5 z-50" style={{ bottom: 92 + lift }} role="status">
        <button type="button" className="tidy-chat-teaser-main" onClick={() => setOpen(true)}>
          <b>{language === "es" ? "¿Preguntas? Pregúntale a Tidy" : "Questions? Ask Tidy"}</b>
          <span>{language === "es" ? "Respuestas al instante sobre precios y servicios" : "Instant answers on prices and services"}</span>
        </button>
        <button type="button" className="tidy-chat-teaser-x" aria-label={language === "es" ? "Cerrar" : "Dismiss"} onClick={dismissTeaser}><X className="h-3.5 w-3.5" /></button>
      </div>}
      <Button
        type="button"
        style={{ bottom: 20 + lift }}
        aria-label={open ? t("Close chat") : t("Open chat with Tidy assistant")}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "tidy-chat-bubble fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-2xl",
          "ring-4 ring-primary/20",
        )}
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </Button>

      {open && (
        <div
          style={{ bottom: 96 + lift }}
          className={cn(
            "fixed right-5 z-50 flex w-[calc(100vw-2.5rem)] max-w-[380px] flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl",
            "tidy-chat-panel h-[min(560px,calc(100vh-8rem))]",
          )}
        >
          <div className="flex items-center justify-between gap-2 bg-primary px-4 py-3 text-primary-foreground">
            <div>
              <div className="text-sm font-semibold">{t("Tidy Concierge")}</div>
              <div className="text-xs opacity-80">
                {t("Mon–Sat 8am–6pm ET")}
              </div>
            </div>

          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((m, i) => (
              <div key={i}>
              <div
                className={cn(
                  "flex",
                  m.role === "user" ? "justify-end" : "justify-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm",
                    m.role === "user"
                      ? "rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-bl-sm bg-muted text-foreground",
                  )}
                >
                  {m.content ||
                    (m.role === "assistant" && sending && i === messages.length - 1 ? (
                      <TypingDots />
                    ) : (
                      <Loader2 className="h-4 w-4 animate-spin opacity-60" />
                    ))}
                </div>
              </div>
              {m.next && i === lastNext && <ChatNextStep step={m.next} visitorId={visitorIdRef.current} />}
              </div>
            ))}

            {escalated && (
              <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground/80">
                {t("A human will be with you soon. You can also call us at")} {TIDY_PHONE}.
              </div>
            )}

          </div>

          {chatContext?.kind === "payment_error" && (
            <div className="border-t bg-muted/30 px-3 py-2 text-xs text-foreground/80">
              {language === "es" ? "Vemos que tu pago no se completó. Cuéntanos qué pasó y te ayudamos." : "We can see your payment didn't go through. Tell us what happened and we'll help."}
            </div>
          )}

          <form
            className="flex items-center gap-2 border-t bg-background p-3"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={t("Ask about pricing, areas, services...")}
              rows={1}
              className="min-h-[40px] resize-none text-sm"
              disabled={sending}
            />
            <Button
              type="submit"
              size="icon"
              disabled={!input.trim() || sending}
              aria-label={t("Send")}
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
          <p className="bg-background px-3 pb-2 text-center text-[11px] text-muted-foreground">
            {language === "es" ? "¿Prefieres llamar?" : "Prefer to call?"} <a href={`tel:${TIDY_PHONE_TEL}`} className="underline">{TIDY_PHONE}</a>
          </p>
        </div>
      )}
    </>
  );
}
