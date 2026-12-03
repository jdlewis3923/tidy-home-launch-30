// Mounts the chatbot on whitelisted routes, and anywhere a "Chat with us" button opens it.
import { useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect, useState } from "react";
import { OPEN_CHAT_EVENT, type ChatContext } from "@/lib/chatLauncher";

const ChatbotWidget = lazy(() => import("./ChatbotWidget"));

const ALLOWED_PATHS = new Set<string>(["/", "/dashboard"]);

export default function ChatbotMount() {
  const { pathname } = useLocation();
  const [request, setRequest] = useState<{ context: ChatContext | null; at: number } | null>(null);
  const [idleReady, setIdleReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(() => setIdleReady(true));
      else setIdleReady(true);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const onOpen = (e: Event) => setRequest({ context: (e as CustomEvent<ChatContext | null>).detail ?? null, at: Date.now() });
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
  }, []);
  if (!(idleReady && ALLOWED_PATHS.has(pathname)) && !request) return null;
  return (
    <Suspense fallback={null}>
      <ChatbotWidget openRequest={request} />
    </Suspense>
  );
}
