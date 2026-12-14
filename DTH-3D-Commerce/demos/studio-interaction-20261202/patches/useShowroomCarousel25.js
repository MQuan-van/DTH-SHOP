import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { galleryKey24 } from '../galleryDemo24/gallery-demo.logic.mjs';
import { SHOWROOM_CAROUSEL25 as config, carouselCanPlay25, carouselDragPixels25, carouselDragTarget25, carouselEase25, carouselReleaseCurve25, carouselPalette25, carouselStep25, wrapCarouselIndex25 } from './showroom-carousel25.logic.mjs';
const interactive = 'button,a,input,select,textarea,[role="button"],[contenteditable="true"]';
const initialIndex25 = (products, requestedId) => {
  const index = products.findIndex(product => product.id === requestedId);
  return index >= 0 ? index : products.length ? 0 : -1;
};
const initiallyStopped25 = options => options.reduced || options.saveData || options.initialAutoplay === false;

/** One scalar drives every model pose and palette; only settled IDs reach actions. */
export default function useShowroomCarousel25(products, root, options) {
  const signal = useMemo(() => {
    const listeners = new Set();
    return { current: 0, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      seek(value) { this.current = value; for (const fn of listeners) fn(); } };
  }, []);
  const latest = useRef(null), engine = useRef(null), gesture = useRef(null);
  latest.current = { products, ...options };
  const identity = products.map(galleryKey24).join('|');
  const firstIndex = initialIndex25(products, options.initialProductId);
  const [state, setState] = useState({ index: firstIndex, moving: false, autoplay: !initiallyStopped25(options), announcement: '', target: Math.max(0, firstIndex), queued: 0 });
  useLayoutEffect(() => {
    let index = initialIndex25(latest.current.products, latest.current.initialProductId);
    let live = true, tween = null, timer = null, target = Math.max(0, index), queued = 0, moving = false, dragging = false, token = 0;
    let stopped = initiallyStopped25(latest.current), hidden = document.hidden, announceNext = false, announcement = '';
    const proxy = { p: target }, count = () => latest.current.products.length;
    const eligible = () => latest.current.enabled && latest.current.active && !latest.current.blocked && !hidden;
    const clear = () => { clearTimeout(timer); timer = null; };
    const snapshot = () => {
      if (!live) return;
      setState(previous => ({ ...previous, index, moving: moving || dragging, autoplay: !stopped && count() > 1 && !latest.current.reduced && !latest.current.saveData,
        target, queued, announcement, pauseReason: latest.current.reduced ? 'Reduced motion' : latest.current.saveData ? 'Data saving' : !latest.current.enabled ? 'Intro' : hidden || !latest.current.active ? 'Offscreen' : latest.current.blocked ? 'Interaction paused' : stopped ? 'Paused' : !latest.current.ready ? 'Preparing model' : 'Playing' }));
    };
    const publish = () => {
      if (!live) return;
      const node = root.current, palette = carouselPalette25(proxy.p, count());
      if (node) {
        for (const [key, value] of Object.entries(palette)) node.style.setProperty(`--showroom-${key}`, value);
        node.dataset.carouselProgress = String(proxy.p); node.dataset.carouselTarget = String(target);
        node.dataset.carouselIndex = String(index); node.dataset.carouselMoving = String(moving || dragging);
        node.dataset.carouselQueued = String(queued); node.dataset.carouselAutoplay = String(!stopped && count() > 1 && !latest.current.reduced && !latest.current.saveData);
      }
      signal.seek(proxy.p);
    };
    const rest = () => {
      clear();
      if (!carouselCanPlay25({ count: count(), ...latest.current, hidden, moving, dragging, stopped })) return;
      timer = setTimeout(() => { timer = null; step(1, 'auto'); }, config.restMs);
    };
    const settle = () => {
      moving = false; tween = null; proxy.p = target;
      const next = queued; queued = 0;
      index = wrapCarouselIndex25(target, count());
      if (announceNext) { const product = latest.current.products[index]; announcement = product ? `${product.name}. ${index + 1} of ${count()}.` : ''; announceNext = false; }
      publish(); snapshot();
      if (next && eligible()) { animate(target + next, true); return; }
      snapshot(); publish(); rest();
    };
    const animate = (to, user = false, release = false) => {
      clear(); tween?.kill(); const currentToken = ++token;
      target = to; announceNext ||= user; moving = Math.abs(proxy.p - to) > 1e-7;
      snapshot(); publish();
      if (!moving || latest.current.reduced) { settle(); return; }
      const curve = release ? carouselReleaseCurve25(proxy.p, to) : { durationMs: config.transitionMs, ease: carouselEase25 };
      tween = gsap.to(proxy, { p: to, duration: curve.durationMs / 1000,
        ease: curve.ease, overwrite: true,
        onUpdate: () => { if (live && token === currentToken) publish(); },
        onComplete: () => { if (live && token === currentToken) settle(); } });
      if (!eligible()) tween.pause();
    };
    const interact = () => { stopped = true; clear(); snapshot(); publish(); };
    function step(delta, source = 'user') {
      if (count() < 2 || !eligible()) return;
      const direction = carouselStep25(delta);
      if (source !== 'auto') interact();
      if (moving || dragging) { queued = direction; snapshot(); publish(); return; }
      animate(Math.round(proxy.p) + direction, source !== 'auto');
    }
    const sync = () => {
      if (!live) return;
      hidden = document.hidden;
      if (latest.current.reduced || latest.current.saveData) { stopped = true; if (tween) { tween.kill(); ++token; settle(); } }
      if (eligible()) tween?.resume(); else { tween?.pause(); clear(); }
      snapshot(); publish(); rest();
    };
    const api = {
      step,
      interact,
      toggle() { if (latest.current.reduced || latest.current.saveData || count() < 2) return; stopped = !stopped; snapshot(); publish(); rest(); },
      select(id) {
        // Explicit collection/shelf selection is independent of the pinned
        // scene's visibility and scrub endpoint. The parent guards startup and
        // external dialogs, then scrolls the existing intro to its exact end.
        if (hidden) return;
        const next = latest.current.products.findIndex(product => product.id === id); if (next < 0) return;
        interact(); clear(); tween?.kill(); ++token; queued = 0; moving = false; dragging = false;
        target = next; proxy.p = next; index = next; announceNext = false;
        announcement = `${latest.current.products[index].name}. ${index + 1} of ${count()}.`; publish(); snapshot(); rest();
      },
      begin() { if (!eligible() || count() < 2) return false; interact(); tween?.kill(); ++token; tween = null; queued = 0; dragging = true; moving = false; snapshot(); publish(); return true; },
      drag(value) { if (!dragging || !eligible() || !Number.isFinite(value)) return; proxy.p = value; publish(); },
      release(start, velocity) { if (!dragging) return; dragging = false; animate(carouselDragTarget25(proxy.p, start, velocity), true, true); },
      sync,
    };
    engine.current = api;
    const visibility = () => sync(); document.addEventListener('visibilitychange', visibility);
    publish(); snapshot(); rest();
    return () => {
      live = false; clear(); tween?.kill(); ++token; engine.current = null; gesture.current = null;
      document.removeEventListener('visibilitychange', visibility);
      if (root.current) for (const key of ['top', 'mid', 'floor']) root.current.style.removeProperty(`--showroom-${key}`);
    };
  }, [identity, options.owner, root, signal]);
  useLayoutEffect(() => { engine.current?.sync(); }, [options.enabled, options.active, options.blocked, options.ready, options.reduced, options.saveData]);
  const actions = useMemo(() => ({
    previous: () => engine.current?.step(-1), next: () => engine.current?.step(1),
    interact: () => engine.current?.interact(), toggle: () => engine.current?.toggle(), select: id => engine.current?.select(id),
    dragHandlers: {
      onPointerDown(event) {
        if (event.button !== 0 || !event.isPrimary || event.target.closest(interactive) || event.ctrlKey || event.metaKey) return;
        engine.current?.interact();
        gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: '', start: signal.current,
          lastTime: event.timeStamp, trail: [], velocity: 0, pixels: carouselDragPixels25(event.currentTarget.clientWidth) };
      },
      onPointerMove(event) {
        const g = gesture.current; if (!g || g.id !== event.pointerId) return;
        const dx = event.clientX - g.x, dy = event.clientY - g.y;
        if (!g.axis) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < config.intentPixels) return;
          if (Math.abs(dy) > Math.abs(dx) * config.axisRatio) { g.axis = 'y'; return; }
          if (Math.abs(dx) <= Math.abs(dy) * config.axisRatio) return;
          if (!engine.current?.begin()) { gesture.current = null; return; }
          g.axis = 'x'; g.start = signal.current; g.x = event.clientX; g.lastTime = event.timeStamp;
          g.trail = [{ x: event.clientX, time: event.timeStamp }];
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }
        if (g.axis !== 'x') return;
        event.preventDefault();
        g.trail.push({ x: event.clientX, time: event.timeStamp });
        while (g.trail.length > 2 && event.timeStamp - g.trail[0].time > config.velocityWindowMs) g.trail.shift();
        const first = g.trail[0], dt = Math.max(1, event.timeStamp - first.time);
        g.velocity = -(event.clientX - first.x) / dt; g.lastTime = event.timeStamp;
        const delta = -(event.clientX - g.x) / g.pixels;
        engine.current?.drag(g.start + delta);
      },
      onPointerUp(event) {
        const g = gesture.current; if (!g || g.id !== event.pointerId) return;
        gesture.current = null;
        if (g.axis === 'x') { engine.current?.release(g.start, event.timeStamp - g.lastTime >= config.velocityWindowMs ? 0 : g.velocity); if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }
      },
      onPointerCancel(event) { const g = gesture.current; if (!g || g.id !== event.pointerId) return; gesture.current = null; if (g.axis === 'x') engine.current?.release(g.start, 0); },
      onLostPointerCapture(event) { const g = gesture.current; if (g?.id === event.pointerId) { gesture.current = null; if (g.axis === 'x') engine.current?.release(g.start, 0); } },
    },
  }), [signal]);
  return { ...state, progress: signal, ...actions };
}
