/** Motion v2 (Dec 2026 brief), published Dec 23 2026: index.html sets <html data-motion="v2"> unless a tab opted out with ?motion=off. */
export function motionV2(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.motion === 'v2';
}

/** Brief tokens (ms). Mirrors --tm-* in styles/tidy-motion-v2.css. */
export const TM = {
  press: 100, micro: 180, state: 260, component: 360, editorial: 550, cinematic: 850,
  out: 'cubic-bezier(.22,1,.36,1)', stateEase: 'cubic-bezier(.2,.8,.2,1)',
  stagger: 55, staggerMax: 200,
} as const;
