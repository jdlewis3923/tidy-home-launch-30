import { lazy, Suspense, useEffect, useState } from 'react';
import { useToast } from '@/hooks/use-toast';

const Sonner = lazy(() => import('@/components/ui/sonner').then(m => ({ default: m.Toaster })));
const Toaster = lazy(() => import('@/components/ui/toaster').then(m => ({ default: m.Toaster })));

/** Keep both existing toast systems intact without downloading their renderers for first paint. */
export default function DeferredNotices() {
  const [ready, setReady] = useState(false);
  const { toasts } = useToast();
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
  if (!ready && toasts.length === 0) return null;
  return <Suspense fallback={null}><Toaster /><Sonner /></Suspense>;
}