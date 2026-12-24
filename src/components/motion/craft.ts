/**
 * Craft micro-interactions layered onto existing markup by SiteMotion.
 * Interaction only: no copy, layout or colour changes. Everything returns a cleanup
 * and does nothing under reduced motion (the CSS side has static fallbacks too).
 *
 * - 3D tilt + glare on cards (fine pointers only)
 * - Text state swap on primary buttons when their label changes ("Reserve" → "Saving…")
 * - Clear (×) button on floating-label text fields; the text dissolves before clearing
 */
const TILT_CARDS = '.tidy-card, .motion-card, .founding-plan-card, .tidy-tilt';
const SWAP_BUTTONS = '.tidy-primary, .booking-submit, .checkout-primary, .founding-continue, button[type="submit"], .tidy-lang-toggle';
const CLEARABLE = '.motion-field > input.motion-field-input:is([type="text"],[type="email"],[type="tel"],[type="search"],:not([type]))';
const MAX_TILT = 6; // degrees

function tilt(node: HTMLElement) {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return () => {};
  let active: HTMLElement | null = null;
  let frame = 0;
  let last: PointerEvent | null = null;
  const reset = (card: HTMLElement) => {
    card.classList.remove('is-tilting');
    card.style.removeProperty('--tilt-rx'); card.style.removeProperty('--tilt-ry');
  };
  const paint = () => {
    frame = 0;
    if (!active || !last) return;
    const r = active.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (last.clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (last.clientY - r.top) / r.height));
    active.style.setProperty('--tilt-ry', `${((px - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`);
    active.style.setProperty('--tilt-rx', `${((0.5 - py) * 2 * MAX_TILT).toFixed(2)}deg`);
    active.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
    active.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
  };
  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const card = (event.target as Element | null)?.closest?.<HTMLElement>(TILT_CARDS) ?? null;
    if (card !== active) { if (active) reset(active); active = card; card?.classList.add('is-tilting'); }
    last = event;
    if (active && !frame) frame = requestAnimationFrame(paint);
  };
  const leave = () => { if (active) reset(active); active = null; };
  node.addEventListener('pointermove', move, { passive: true });
  node.addEventListener('pointerleave', leave, { passive: true });
  return () => { node.removeEventListener('pointermove', move); node.removeEventListener('pointerleave', leave); cancelAnimationFrame(frame); if (active) reset(active); };
}

function textSwap(node: HTMLElement) {
  const labels = new WeakMap<Element, string>();
  const replay = (button: HTMLElement) => {
    const text = (button.textContent ?? '').trim();
    const before = labels.get(button);
    labels.set(button, text);
    if (before === undefined || before === text) return;
    // Animated prices tick digit by digit; only a real label change replays.
    const words = (v: string) => v.replace(/[\d$.,%\s]/g, '');
    if (words(before) === words(text)) return;
    button.classList.remove('tidy-text-swap');
    void button.offsetWidth; // restart the animation
    button.classList.add('tidy-text-swap');
  };
  node.querySelectorAll<HTMLElement>(SWAP_BUTTONS).forEach(b => labels.set(b, (b.textContent ?? '').trim()));
  const observer = new MutationObserver(records => {
    const touched = new Set<HTMLElement>();
    records.forEach(record => {
      const target = record.target.nodeType === Node.TEXT_NODE ? record.target.parentElement : record.target as Element;
      const button = target?.closest?.<HTMLElement>(SWAP_BUTTONS);
      if (button && node.contains(button)) touched.add(button);
    });
    touched.forEach(replay);
  });
  observer.observe(node, { subtree: true, characterData: true, childList: true });
  const end = (event: AnimationEvent) => { if (event.animationName === 'tidy-text-swap') (event.target as HTMLElement).classList.remove('tidy-text-swap'); };
  node.addEventListener('animationend', end);
  return () => { observer.disconnect(); node.removeEventListener('animationend', end); };
}

/** Set a React-controlled input's value so its onChange runs. */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function clearButtons(node: HTMLElement) {
  const added = new Set<HTMLButtonElement>();
  const es = () => (document.documentElement.lang || '').toLowerCase().startsWith('es');
  const attach = () => {
    node.querySelectorAll<HTMLInputElement>(CLEARABLE).forEach(input => {
      const field = input.parentElement as HTMLElement;
      if (!field || field.querySelector(':scope > .tidy-clear') || input.readOnly || input.disabled) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tidy-clear';
      button.tabIndex = -1; // keyboard users clear with the keys they already have; keeps tab order unchanged
      button.setAttribute('aria-label', es() ? 'Borrar' : 'Clear');
      button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
      button.addEventListener('pointerdown', e => e.preventDefault()); // keep focus in the field
      button.addEventListener('click', () => {
        if (!input.value) return;
        field.classList.add('is-dissolving');
        window.setTimeout(() => {
          setNativeValue(input, '');
          field.classList.remove('is-dissolving');
          input.focus();
        }, 220);
      });
      field.classList.add('has-clear');
      field.appendChild(button);
      added.add(button);
    });
  };
  attach();
  let frame = 0;
  const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; attach(); }); };
  const observer = new MutationObserver(records => {
    if (records.some(r => r.type === 'attributes' ? (r.target as Element).classList?.contains('motion-field') : Array.from(r.addedNodes).some(n => n.nodeType === Node.ELEMENT_NODE && !(n as Element).classList?.contains('tidy-clear')))) schedule();
  });
  // SiteMotion turns fields into .motion-field after mount; watch for that class too.
  observer.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  return () => { observer.disconnect(); cancelAnimationFrame(frame); added.forEach(b => { b.parentElement?.classList.remove('has-clear'); b.remove(); }); };
}

export function attachCraft(node: HTMLElement, reduced: boolean, v2 = false) {
  if (reduced) return () => {};
  // v2 retires the 3D tilt + glare (motion brief: no unnecessary 3D effects).
  const cleanups = [v2 ? () => {} : tilt(node), textSwap(node), clearButtons(node)];
  return () => cleanups.forEach(fn => fn());
}
