import { type ComponentType, useEffect, useState } from 'react';
import { useToast } from '@/hooks/use-toast';

const loadSonner = () => import('@/components/ui/sonner').then(m => m.Toaster);
const loadToaster = () => import('@/components/ui/toaster').then(m => m.Toaster);

/** Optional notices must never reject into the page's React tree. */
export function useDeferredNotice(load: () => Promise<ComponentType>, active: boolean) {
  const [Renderer, setRenderer] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!active || Renderer) return;
    let disposed = false;
    let loading = false;
    let attempts = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const attempt = async () => {
      if (disposed || loading) return;
      loading = true;
      attempts += 1;
      try {
        const component = await load();
        if (!disposed) setRenderer(() => component);
      } catch {
        // Bounded automatic retries; another interaction/connection can retry later.
        if (!disposed && attempts < 3) retryTimer = setTimeout(attempt, attempts * 1500);
      } finally {
        loading = false;
      }
    };
    const retry = () => {
      clearTimeout(retryTimer);
      attempts = 0;
      void attempt();
    };
    void attempt();
    window.addEventListener('online', retry);
    window.addEventListener('pointerdown', retry, { passive: true });
    window.addEventListener('keydown', retry);
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      window.removeEventListener('online', retry);
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
    };
  }, [active, load, Renderer]);
  return Renderer;
}

/** Keep both existing toast systems intact without downloading their renderers for first paint. */
export default function DeferredNotices() {
  const [ready, setReady] = useState(false);
  const { toasts } = useToast();
  const active = ready || toasts.length > 0;
  const Toaster = useDeferredNotice(loadToaster, active);
  const Sonner = useDeferredNotice(loadSonner, active);
  useEffect(() => {
    const activate = () => setReady(true);
    const timer = window.setTimeout(activate, 8000);
    window.addEventListener('pointerdown', activate, { once: true, passive: true });
    window.addEventListener('keydown', activate, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', activate);
      window.removeEventListener('keydown', activate);
    };
  }, []);
  return <>{Toaster && <Toaster />}{Sonner && <Sonner />}</>;
}