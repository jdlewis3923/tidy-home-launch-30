import { LazyMotion } from 'framer-motion';
import type { ComponentType } from 'react';

// Motion features load per screen that animates, so public pages without
// animation never ship framer-motion in the startup script.
const loadMotionFeatures = () => import('./features').then(module => module.default);

export default function withMotion<P extends object>(Component: ComponentType<P>) {
  const Wrapped = (props: P) => (
    <LazyMotion features={loadMotionFeatures}>
      <Component {...props} />
    </LazyMotion>
  );
  Wrapped.displayName = `withMotion(${Component.displayName || Component.name || 'Component'})`;
  return Wrapped;
}
