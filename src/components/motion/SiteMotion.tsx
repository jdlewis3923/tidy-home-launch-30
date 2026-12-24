import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { MOTION, useReducedMotion } from '@/lib/motion';
import { attachCraft } from './craft';
import { attachSignature } from './signature';
import { motionV2 } from '@/lib/motion-gate';

/** Enhances existing route markup without remounting forms or changing application state. */
export default function SiteMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const reduced = useReducedMotion();
  const enabled = !pathname.startsWith('/admin');
  // Founding owns its after-paint hero breeze. The full-page decoration pass
  // waits for interaction so it does not compete with photo decode/first paint.
  const [interacted, setInteracted] = useState(false);
  useEffect(() => {
    if (pathname !== '/founding' || interacted) return;
    const start = () => setInteracted(true);
    // 'click', not 'pointerdown': the pass restyles form fields, and a layout change between press and release loses that first tap.
    const events = ['click', 'keydown', 'scroll'] as const;
    events.forEach(event => window.addEventListener(event, start, { once: true, passive: true }));
    return () => events.forEach(event => window.removeEventListener(event, start));
  }, [pathname, interacted]);
  useEffect(() => {
    const node = root.current;
    if (!node || !enabled || (pathname === '/founding' && !interacted)) return;
    const seen = new WeakSet<Element>();
    // v2 (motion brief): no generic section fade-ins, no parallax, no 3D tilt; signature interactions instead.
    const v2 = motionV2();
    // Phones skip scroll parallax: per-frame style writes cost more than they add.
    const parallax = !v2 && !reduced && !window.matchMedia('(pointer: coarse)').matches;
    const bar = node.querySelector<HTMLElement>(':scope > .tidy-scroll-progress');
    let scrolled = false; let long = false;
    const photos = new Map<HTMLElement, number>();
    const visiblePhotos = new Set<HTMLElement>();
    const photoObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      const photo = entry.target as HTMLElement;
      photos.set(photo, entry.boundingClientRect.top + scrollY);
      if (entry.isIntersecting) visiblePhotos.add(photo); else visiblePhotos.delete(photo);
    }), { rootMargin: '64px' });
    let maxScroll = 1;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('motion-visible');
        observer.unobserve(entry.target);
      }
    }), { threshold: 0.06 });
    // Classify sections asynchronously: IntersectionObserver reports geometry
    // after layout, so first paint never pays a forced synchronous layout.
    const classify = new IntersectionObserver(entries => entries.forEach(entry => {
      const section = entry.target as HTMLElement;
      classify.unobserve(section);
      if (!entry.isIntersecting && entry.boundingClientRect.top > window.innerHeight * 0.92) {
        section.classList.add('motion-reveal'); observer.observe(section);
      } else section.classList.add('motion-visible');
    }));
    const prepare = () => {
      // Mockup screens own their reveal/parallax motion. A second global pass
      // repeatedly measured the same dashboard during async account updates.
      if (node.querySelector('.mockup-page')) return;
      const sections = Array.from(node.querySelectorAll<HTMLElement>('section, [data-motion-reveal]')).filter(section => !seen.has(section));
      const newPhotos = parallax ? Array.from(node.querySelectorAll<HTMLElement>('.founding-hero-photo, section > picture > img, section > img.absolute')).filter(photo => !photos.has(photo)) : [];
      sections.forEach(section => {
        if (seen.has(section)) return; seen.add(section);
        // First paint is never hidden; avoid nested section/reveal double animation.
        if (!v2 && !section.closest('.motion-reveal') && !section.matches('.checkout-header-band, .founding-quote-card') && !section.matches('.tidy-reveal') && !section.querySelector('.tidy-reveal, .reveal-init, .reveal-in')) {
          classify.observe(section);
        }
        if (!v2) section.querySelectorAll<HTMLElement>(':scope > div > ul > li, :scope > div > ol > li').forEach((child, i) => {
          if (child.classList.contains('motion-stagger')) return;
          child.classList.add('motion-stagger'); child.style.setProperty('--motion-index', String(i % 6));
        });
      });
      node.querySelectorAll<HTMLElement>('button, a[role="button"]').forEach(control => {
        if (seen.has(control)) return; seen.add(control);
        if (!control.dataset.variant && /(?:bg-gold|bg-primary(?:\s|$)|bg-ink(?:\s|$)|booking-submit|checkout-primary|founding-continue|founding-sticky-quote|btn-primary)/.test(control.className)) control.classList.add('tidy-primary');
      });
      node.querySelectorAll<HTMLElement>('input[id]:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([aria-hidden="true"]), textarea[id]').forEach(input => {
        const parent = input.parentElement;
        if (!parent || parent.matches('.motion-field') || parent.querySelectorAll('input,textarea').length !== 1) return;
        const label = Array.from(parent.children).find(child => child.tagName === 'LABEL' && child.getAttribute('for') === input.id);
        if (!label || parent.closest('.booking-consent')) return;
        parent.classList.add('motion-field');
        input.classList.add('motion-field-input'); label.classList.add('motion-field-label');
        if (!input.hasAttribute('placeholder')) input.setAttribute('placeholder', ' ');
      });
      newPhotos.forEach(photo => {
        photo.classList.add('motion-parallax');
        photos.set(photo, 0);
        photoObserver.observe(photo);
      });
    };
    let frame = 0;
    const updateScroll = () => {
      frame = 0;
      // Only the progress bar reads the variable; setting it on the route root
      // restyled every descendant on every scroll frame.
      bar?.style.setProperty('--motion-progress', String(Math.min(1, scrollY / maxScroll)));
      if ((scrollY > 24) !== scrolled) { scrolled = !scrolled; node.classList.toggle('motion-scrolled', scrolled); }
      if ((maxScroll > innerHeight * 0.6) !== long) { long = !long; node.classList.toggle('motion-long', long); }
      if (parallax) visiblePhotos.forEach(photo => {
        if (!photo.isConnected) { photos.delete(photo); return; }
        const top = (photos.get(photo) ?? 0) - scrollY;
        const distance = Math.max(-32, Math.min(32, -top * MOTION.parallax));
        photo.style.setProperty('--motion-parallax', `${distance}px`);
      });
    };
    const scroll = () => { if (!frame) frame = requestAnimationFrame(updateScroll); };
    let prepareFrame = 0;
    // Runs from ResizeObserver (after layout), so these reads are not forced.
    const measure = () => {
      maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      if (parallax) photos.forEach((_, photo) => photos.set(photo, photo.getBoundingClientRect().top + scrollY));
      scroll();
    };
    const resizeObserver = new ResizeObserver(measure);
    const mutation = new MutationObserver(records => {
      // Animated numbers replace text nodes; never rescan the entire route per frame.
      if (!prepareFrame && records.some(record => Array.from(record.addedNodes).some(added => added.nodeType === Node.ELEMENT_NODE))) {
        prepareFrame = requestAnimationFrame(() => { prepareFrame = 0; prepare(); });
      }
    });
    prepare(); const craft = attachCraft(node, reduced, v2); let signature = () => {};
    // v2 engine attaches once the main thread is idle (it decorates interactions; nothing waits for it).
    const idleId = v2 ? ('requestIdleCallback' in window ? window.requestIdleCallback(() => { signature = attachSignature(node, reduced); }, { timeout: 1200 }) : globalThis.setTimeout(() => { signature = attachSignature(node, reduced); }, 200) as unknown as number) : 0;
    const cancelSignature = () => { if ('cancelIdleCallback' in window) window.cancelIdleCallback(idleId); else globalThis.clearTimeout(idleId); }; resizeObserver.observe(node); mutation.observe(node, { childList: true, subtree: true });
    window.addEventListener('scroll', scroll, { passive: true }); window.addEventListener('resize', measure, { passive: true });
    const invalid = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || reduced) return;
      target.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 300, easing: 'cubic-bezier(0.4,0,0.2,1)' });
    };
    node.addEventListener('invalid', invalid, true);
    // Opacity only; never key/remount the router (checkout state must survive).
    const animation = v2 ? undefined : node.animate?.([{ opacity: 0.65 }, { opacity: 1 }], { duration: MOTION.route });
    return () => {
      craft(); cancelSignature(); signature(); observer.disconnect(); classify.disconnect(); photoObserver.disconnect(); resizeObserver.disconnect(); mutation.disconnect(); animation?.cancel(); cancelAnimationFrame(frame); cancelAnimationFrame(prepareFrame);
      window.removeEventListener('scroll', scroll); window.removeEventListener('resize', measure); node.removeEventListener('invalid', invalid, true);
    };
  }, [pathname, reduced, enabled, interacted]);
  return <div ref={root} className={enabled ? 'tidy-motion' : undefined} data-reduced-motion={reduced || undefined}>
    {enabled && <div className="tidy-scroll-progress" aria-hidden="true" />}
    {children}
  </div>;
}