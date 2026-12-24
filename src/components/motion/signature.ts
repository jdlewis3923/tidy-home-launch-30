/**
 * Motion v2 signature engine — attached once per route by SiteMotion when <html data-motion="v2">.
 * It only reads state the app already renders (aria-pressed, aria-selected, classes, text) and adds
 * short-lived decoration around it. It never changes values, copy, layout flow, focus or handlers,
 * and it adds nothing under prefers-reduced-motion except the static end states.
 *
 *   Tidy Check   selection → border trace once + check draws
 *   Tidy Unlock  [data-tm-unlock] mounts/turns "on" → one yellow sparkle (callers render it only when eligible)
 *   Tidy Merge   [data-tm-merge] scrolled into view → service chips converge into the membership
 *   Prices       registered price nodes swap in place when their real text changes
 *   Tabs / nav   one indicator slides to the active item; tab panels crossfade
 *   Editorial    [data-tm-line] [data-tm-photo] [data-tm-icon] [data-tm-rows] [data-tm-fill]: below-the-fold
 *                elements reveal once. Anything on screen at load is left exactly as painted.
 */
import { TM } from '@/lib/motion-gate';

const SELECTABLE = [
  '.hv-svc', '.fv-svc', '.fs-card', '.founding-service-card', '.founding-addon-choice', '.founding-zip-choice', '.sp', '.vc-option', '.la-option', '.la-quote',
  '.hs-stop', '.checkout-option', '.mockup-calendar-day', '.sv-opt', '[data-tm-select]',
].join(',');
const PRICES = [
  '.hv-ref-num b', '.tm-total', '.tm-bar-total', '.founding-plan-bar-total > strong', '.founding-price-total', '.founding-reserve-total strong', '.founding-price-line strong',
  '.checkout-total strong', '.sh-price', '[data-tm-price]', '[data-tm-swap]',
].join(',');
const CHECK_ICONS = 'svg.lucide-check, svg.lucide-circle-check, svg.lucide-check-circle, svg.lucide-circle-check-big, svg.lucide-badge-check, svg[data-tm-check]';
const SVG_NS = 'http://www.w3.org/2000/svg';
const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 0c.7 6.3 2.4 9 12 12-9.6 3-11.3 5.7-12 12-.7-6.3-2.4-9-12-12 9.6-3 11.3-5.7 12-12z"/></svg>';

const isSelected = (el: Element) =>
  el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true' || el.getAttribute('data-state') === 'checked' ||
  el.classList.contains('on') || el.classList.contains('is-on') || el.classList.contains('is-selected') || el.classList.contains('selected');

function restart(el: Element, cls: string, ms: number) {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth; // replay the keyframes
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), ms);
}

/** Draw every check icon inside `scope` once (stroke dash, pathLength 1). */
function drawChecks(scope: Element) {
  scope.querySelectorAll<SVGElement>(CHECK_ICONS).forEach(svg => {
    svg.querySelectorAll('path, polyline').forEach(p => p.setAttribute('pathLength', '1'));
    restart(svg, 'tm-draw', TM.state + 200);
  });
}

function trace(card: HTMLElement) {
  const cs = getComputedStyle(card);
  if (card.offsetWidth < 24) return;
  // An outer ring 4px off the card, in the card's own selected border colour, traces once and fades.
  const w = card.offsetWidth + 10, h = card.offsetHeight + 10;
  const r = Math.min((parseFloat(cs.borderTopLeftRadius) || 0) + 4, h / 2);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'tm-trace'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('preserveAspectRatio', 'none');
  const rect = document.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', '1.25'); rect.setAttribute('y', '1.25'); rect.setAttribute('width', String(w - 2.5)); rect.setAttribute('height', String(h - 2.5));
  rect.setAttribute('rx', String(r)); rect.setAttribute('pathLength', '1');
  svg.appendChild(rect);
  // Trace in the card's own selected border colour, so no new accent colour appears.
  const border = cs.borderTopColor;
  if (border && !/rgba?\(0, 0, 0, 0\)|transparent/.test(border) && parseFloat(cs.borderTopWidth) > 0) svg.style.setProperty('--tm-trace', border);
  // Cards often clip their own overflow, so the ring is placed in the card's parent, over the card.
  const parent = card.parentElement;
  let restore = () => {};
  if (parent && cs.overflow !== 'visible') {
    const ps = getComputedStyle(parent);
    const cr = card.getBoundingClientRect();
    // Making a parent positioned could move its absolutely placed children; then the ring floats over the page instead.
    if (ps.position === 'static' && Array.from(parent.children).some(c => getComputedStyle(c).position === 'absolute')) {
      Object.assign(svg.style, { position: 'fixed', left: `${cr.left - 5}px`, top: `${cr.top - 5}px`, width: `${w}px`, height: `${h}px` });
      document.body.appendChild(svg);
      window.setTimeout(() => svg.remove(), TM.component + TM.micro + 200);
      return;
    }
    if (ps.position === 'static') { const prev = parent.style.position; parent.style.position = 'relative'; restore = () => { parent.style.position = prev; }; }
    const pr = parent.getBoundingClientRect();
    svg.style.left = `${cr.left - pr.left - parent.clientLeft - 5 + parent.scrollLeft}px`; svg.style.top = `${cr.top - pr.top - parent.clientTop - 5 + parent.scrollTop}px`;
    svg.style.width = `${w}px`; svg.style.height = `${h}px`;
    parent.appendChild(svg);
  } else card.appendChild(svg);
  window.setTimeout(() => { svg.remove(); restore(); }, TM.component + TM.micro + 200);
}

function spark(host: HTMLElement) {
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const s = document.createElement('span');
  s.className = 'tm-spark'; s.setAttribute('aria-hidden', 'true'); s.innerHTML = SPARK;
  s.style.right = '-8px'; s.style.top = '-10px';
  host.appendChild(s);
  restart(host, 'tm-unlocked', TM.component + 40);
  window.setTimeout(() => s.remove(), TM.editorial + 80);
}

// Work that can wait runs when the main thread is idle, so the engine never competes with first paint or input.
const idle = (fn: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout: 600 }) : globalThis.setTimeout(fn, 120)) as number;
const cancelIdle = (id: number) => ('cancelIdleCallback' in window ? window.cancelIdleCallback(id) : globalThis.clearTimeout(id));

export function attachSignature(root: HTMLElement, reduced: boolean): () => void {
  const cleanups: Array<() => void> = [];
  const was = new WeakMap<Element, boolean>();
  const unlocked = new WeakMap<Element, string>();
  /** A sparkle plays when a benefit becomes eligible or steps up (2 → 3 services); never on removal. */
  const unlock = (el: Element) => {
    const v = el.getAttribute('data-tm-unlock') || '';
    const prev = unlocked.get(el) ?? '';
    unlocked.set(el, v);
    if (!v.startsWith('on') || v <= prev && prev.startsWith('on')) return;
    if (!reduced) spark(el as HTMLElement);
  };
  let prices = new Set<Element>();
  const remember = () => {
    root.querySelectorAll(SELECTABLE).forEach(el => { if (!was.has(el)) was.set(el, isSelected(el)); });
    prices = new Set(root.querySelectorAll(PRICES));
  };
  /** Cheap ancestor walk (prices sit at most a few levels above the changed text node). */
  const priceOf = (el: Element | null) => { for (let i = 0; el && i < 4; i++, el = el.parentElement) if (prices.has(el)) return el; return null; };
  remember();
  root.querySelectorAll('[data-tm-unlock]').forEach(el => unlocked.set(el, el.getAttribute('data-tm-unlock') || ''));

  // ── Tabs and nav indicators ──
  const tabsDone = new WeakSet<Element>();
  const placeTabs = (list: HTMLElement) => {
    const tabs = Array.from(list.querySelectorAll<HTMLElement>(':scope > [role="tab"]'));
    const active = tabs.find(t => t.getAttribute('aria-selected') === 'true' || t.getAttribute('data-state') === 'active');
    let ind = list.querySelector<HTMLElement>(':scope > .tm-tab-ind');
    if (!active || tabs.length < 2 || tabs.some(t => t.offsetTop !== tabs[0].offsetTop)) { ind?.remove(); list.classList.remove('tm-tabs', 'tm-tabs-pill'); return; }
    if (!ind) {
      // Pill tabs keep their own look: the indicator takes the active tab's background and radius.
      const cs = getComputedStyle(active);
      const pill = !/rgba?\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
      ind = document.createElement('span'); ind.className = 'tm-tab-ind'; ind.setAttribute('aria-hidden', 'true');
      if (pill) { ind.style.background = cs.backgroundColor; ind.style.borderRadius = cs.borderTopLeftRadius; ind.style.zIndex = '0'; list.classList.add('tm-tabs-pill'); }
      list.appendChild(ind); list.classList.add('tm-tabs');
      ind.style.transition = 'none';
      requestAnimationFrame(() => { if (ind) ind.style.transition = ''; });
    }
    const pill = list.classList.contains('tm-tabs-pill');
    ind.style.width = `${active.offsetWidth}px`;
    if (pill) { ind.style.height = `${active.offsetHeight}px`; ind.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`; ind.style.bottom = 'auto'; ind.style.top = '0'; }
    else ind.style.transform = `translateX(${active.offsetLeft}px)`;
    const prev = list.dataset.tmActive; const now = String(tabs.indexOf(active));
    if (prev !== undefined && prev !== now && !reduced) {
      const id = active.getAttribute('aria-controls');
      const panel = (id && document.getElementById(id)) || (list.nextElementSibling?.getAttribute('role') === 'tabpanel' ? list.nextElementSibling : null);
      if (panel) restart(panel, 'tm-panel-in', TM.state + 40);
    }
    list.dataset.tmActive = now;
  };
  const scanTabs = () => root.querySelectorAll<HTMLElement>('[role="tablist"]').forEach(list => {
    if (list.closest('.admin-root, [data-admin]')) return;
    tabsDone.add(list); placeTabs(list);
  });

  const nav = root.querySelector<HTMLElement>('.site-nav-links');
  let navInd: HTMLElement | null = null;
  const placeNav = (target?: HTMLElement | null) => {
    if (!nav || !navInd) return;
    const link = target ?? nav.querySelector<HTMLElement>('.site-nav-link.is-active');
    if (!link) { navInd.classList.remove('is-on'); return; }
    navInd.style.transform = `translateX(${link.offsetLeft}px) scaleX(${link.offsetWidth})`;
    navInd.classList.add('is-on');
  };
  if (nav && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    navInd = document.createElement('span'); navInd.className = 'tm-nav-ind'; navInd.setAttribute('aria-hidden', 'true');
    nav.appendChild(navInd); nav.classList.add('tm-has-ind');
    const over = (e: Event) => { const l = (e.target as Element).closest<HTMLElement>('.site-nav-link'); if (l) placeNav(l); };
    const out = () => placeNav();
    nav.addEventListener('pointerover', over); nav.addEventListener('focusin', over);
    nav.addEventListener('pointerleave', out); nav.addEventListener('focusout', out);
    requestAnimationFrame(() => placeNav());
    cleanups.push(() => { nav.removeEventListener('pointerover', over); nav.removeEventListener('focusin', over); nav.removeEventListener('pointerleave', out); nav.removeEventListener('focusout', out); navInd?.remove(); nav.classList.remove('tm-has-ind'); });
  }

  // ── Below-the-fold editorial reveals (once) ──
  const revealSel = '[data-tm-line], [data-tm-lines], [data-tm-photo], [data-tm-icon], [data-tm-rows], [data-tm-fill], [data-tm-merge], [data-tm-star]';
  const armed = new WeakSet<Element>();
  const show = (el: Element) => {
    el.classList.add('tm-shown');
    if (el.hasAttribute('data-tm-merge')) merge(el as HTMLElement);
    window.setTimeout(() => el.classList.remove('tm-armed'), TM.cinematic + 1400);
  };
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    requestAnimationFrame(() => show(e.target));
  }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  // Geometry arrives asynchronously, so arming never forces layout and never hides painted content.
  const classify = new IntersectionObserver(entries => entries.forEach(e => {
    classify.unobserve(e.target);
    const below = !e.isIntersecting && e.boundingClientRect.top > window.innerHeight;
    if (!below || reduced) return;
    const el = e.target as HTMLElement;
    if (el.hasAttribute('data-tm-rows')) Array.from(el.children).forEach((c, i) => { c.setAttribute('data-tm-row', ''); (c as HTMLElement).style.setProperty('--tm-i', String(i)); });
    if (el.hasAttribute('data-tm-icon')) el.querySelectorAll('svg path, svg polyline, svg circle, svg rect').forEach(p => p.setAttribute('pathLength', '1'));
    el.querySelectorAll<HTMLElement>('[data-tm-line]').forEach((l, i) => l.style.setProperty('--tm-i', String(i)));
    el.classList.add('tm-armed'); io.observe(el);
  }));
  // Owner, Dec 23 2026: make motion visible — cards and sections rise into place once as they scroll in.
  const RISE = '.sv-main > section:not(.sv-hero), .sv-pair > *, .sv-stack > *, .sv-main > footer, .hv .hv-pick > *, .hv .hv-bundle, .hv .hv-steps > li, .hv .hv-photo, .hv .hv-std, .hv .hv-48, .hv .hv-card, .hv .hv-finder, .hv .hv-deep, .hv .hv-founding, .hv .hv-final, .hv-footer, .bn > section, .fb > section, .fb > figure, .mc .card';
  const arm = () => {
    root.querySelectorAll(RISE).forEach(el => { if (!el.hasAttribute('data-tm-rise') && !el.closest('[data-tm-rise]:not(:scope)')) { el.setAttribute('data-tm-rise', ''); const i = el.parentElement ? Array.from(el.parentElement.children).indexOf(el) : 0; (el as HTMLElement).style.setProperty('--tm-ri', String(Math.min(i, 3))); } });
    root.querySelectorAll(revealSel + ', [data-tm-rise]').forEach(el => { if (armed.has(el)) return; armed.add(el); classify.observe(el); });
  };

  // ── Tidy Merge ──
  function merge(host: HTMLElement) {
    if (reduced) return;
    const target = host.querySelector<HTMLElement>('[data-tm-merge-target]') ?? host;
    const layer = document.createElement('span'); layer.className = 'tm-merge'; layer.setAttribute('aria-hidden', 'true');
    const icons = (host.dataset.tmMerge || '').split(',').filter(Boolean);
    const hb = host.getBoundingClientRect(); const tb = target.getBoundingClientRect();
    const cx = tb.left - hb.left + tb.width / 2, cy = tb.top - hb.top + tb.height / 2;
    layer.style.left = `${cx - hb.width / 2}px`; layer.style.top = `${cy - hb.height / 2}px`;
    icons.forEach((svg, i) => {
      const chip = document.createElement('i');
      const angle = Math.PI * (0.95 + i * (0.55 / Math.max(1, icons.length - 1)));
      chip.style.setProperty('--tm-x', `${Math.cos(angle) * 120}px`); chip.style.setProperty('--tm-y', `${Math.sin(angle) * 60}px`);
      chip.style.setProperty('--tm-d', `${i * 55}ms`);
      chip.innerHTML = MERGE_ICONS[svg] ?? '';
      layer.appendChild(chip);
    });
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.appendChild(layer);
    restart(target, 'tm-merged', TM.cinematic + 400);
    window.setTimeout(() => layer.remove(), TM.cinematic + 300);
  }

  // ── Ambient loops pause off screen ──
  const ambient = new IntersectionObserver(entries => entries.forEach(e => e.target.classList.toggle('tm-off', !e.isIntersecting)));
  const watchAmbient = () => root.querySelectorAll('.ft-marquee-track, .animate-ticker, .ff-end-clouds, .sky-bird, [data-tm-ambient]').forEach(el => ambient.observe(el));

  // ── Mutations: selection, prices, unlocks, new content ──
  let rescan = 0;
  const mo = new MutationObserver(records => {
    const traced = new Set<Element>(); const priced = new Set<Element>();
    for (const r of records) {
      const t = r.target.nodeType === Node.TEXT_NODE ? r.target.parentElement : (r.target as Element);
      if (!t) continue;
      if (r.type === 'attributes') {
        if (r.attributeName !== 'aria-selected' && r.attributeName !== 'data-tm-unlock' && t.matches?.(SELECTABLE)) {
          const now = isSelected(t); const before = was.get(t) ?? false; was.set(t, now);
          if (now && !before) traced.add(t);
        }
        if (r.attributeName === 'data-tm-unlock') unlock(t);
        if (r.attributeName === 'aria-selected' || r.attributeName === 'data-state') { const list = t.closest<HTMLElement>('[role="tablist"]'); if (list) placeTabs(list); }
        if (r.attributeName === 'class' && nav && t.classList?.contains('site-nav-link')) placeNav();
        continue;
      }
      const price = priceOf(t);
      if (price) priced.add(price);
      r.addedNodes.forEach(n => {
        if (!(n instanceof Element)) return;
        const u = n.matches('[data-tm-unlock^="on"]') ? [n] : Array.from(n.querySelectorAll('[data-tm-unlock^="on"]'));
        u.forEach(unlock);
      });
      if (r.addedNodes.length && !rescan) rescan = idle(() => { rescan = 0; remember(); scanTabs(); arm(); watchAmbient(); watchSteps(); });
    }
    if (reduced) return;
    traced.forEach(card => { trace(card as HTMLElement); requestAnimationFrame(() => drawChecks(card)); });
    priced.forEach(p => restart(p, 'tm-swap', TM.state + 40));
  });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-checked', 'aria-selected', 'data-state', 'data-tm-unlock'] });

  // Step completion (Tidy Flow): the newly completed step's check draws.
  const steps = new MutationObserver(records => {
    if (reduced) return;
    records.forEach(r => { const li = r.target as Element; if (r.attributeName === 'class' && li.classList?.contains('is-complete') && !(r.oldValue || '').includes('is-complete')) requestAnimationFrame(() => drawChecks(li)); });
  });
  const watchSteps = () => root.querySelectorAll('.checkout-steps li').forEach(li => steps.observe(li, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }));

  const ro = new ResizeObserver(() => { root.querySelectorAll<HTMLElement>('[role="tablist"].tm-tabs').forEach(placeTabs); placeNav(); });
  ro.observe(root);

  scanTabs(); arm(); watchAmbient(); watchSteps();
  cleanups.push(() => { mo.disconnect(); steps.disconnect(); io.disconnect(); classify.disconnect(); ambient.disconnect(); ro.disconnect(); cancelIdle(rescan); });
  return () => cleanups.forEach(c => c());
}

const icon = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const MERGE_ICONS: Record<string, string> = {
  home: icon('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>'),
  lawn: icon('<path d="M12 21V9"/><path d="M12 13c-4 0-6-3-6-7 4 0 6 3 6 7Z"/><path d="M12 11c0-4 2-7 6-7 0 4-2 7-6 7Z"/>'),
  car: icon('<path d="M5 17h14v-5l-2-5H7l-2 5v5Z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/>'),
};
