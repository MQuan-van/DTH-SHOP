import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { studioEntryGeometry, clampStudioEntryOffset, resizeStudioEntryOffset, sampleStudioEntry,
  followStudioEntryOffset, resolveStudioEntryTarget } from './studioEntry.logic.mjs';

const nativeKeys = new Set(['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', ' ']);
const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/** Native scroller -> one displayed offset -> greeting, room and camera.
 * No wheel handler, preventDefault, body lock, timer-driven reveal or model gate. */
export default function useStudioEntryProgress({ rootRef, scrollRef, reduced = false, covered = false,
  paused = false, initialProgress = 0, onProgress }) {
  const initial = useRef(Math.max(0, Math.min(1, Number.isFinite(initialProgress) ? initialProgress : 0)));
  const [geometry, setGeometry] = useState(() => studioEntryGeometry(window.innerHeight));
  const [semantic, setSemantic] = useState(() => {
    const sample = sampleStudioEntry(initial.current, { reduced });
    return { phase: sample.phase, complete: sample.complete, interactive: sample.interactive };
  });
  const progressRef = useRef({ ...sampleStudioEntry(initial.current, { reduced }), geometry, offset: initial.current * geometry.distance,
    target: initial.current * geometry.distance, moving: false });
  const inputs = useRef({ reduced, covered, paused, onProgress });
  inputs.current = { reduced, covered, paused, onProgress };
  const api = useRef(null);

  useLayoutEffect(() => {
    const root = rootRef.current, scroller = scrollRef.current;
    if (!root || !scroller) return;
    let live = true, frame = 0, lastFrame = 0;
    let shape = studioEntryGeometry(scroller.clientHeight || window.innerHeight);
    // Effect replay must retain an already-restored/deep-linked visual point.
    // A real route unmount gets fresh refs; StrictMode does not replay the intro.
    const retained = progressRef.current;
    let shown = retained.progress * shape.distance;
    let target = clampStudioEntryOffset(retained.target / retained.geometry.distance * shape.distance, shape);
    let lastNative = target, lastWritten = null;
    let absoluteUntil = 0, draggingScrollbar = false, previousModal = null;
    let oldSemantic = { ...semantic };
    const modal = () => root.querySelector('dialog[open]');
    const frozen = () => inputs.current.covered || inputs.current.paused || !!modal();
    const writeScroll = value => {
      const bounded = clampStudioEntryOffset(value, shape);
      lastWritten = bounded; lastNative = bounded;
      if (Math.abs(scroller.scrollTop - bounded) > 0.1) scroller.scrollTop = bounded;
    };
    function publish() {
      const sample = sampleStudioEntry(shown / shape.distance, { reduced: inputs.current.reduced });
      const moving = Math.abs(target - shown) > 0.2;
      const result = { ...sample, geometry: shape, offset: shown, target, moving };
      progressRef.current = result;
      Object.assign(root.dataset, {
        seProgress: sample.progress.toFixed(5), seTarget: target.toFixed(2), seOffset: shown.toFixed(2),
        sePhase: sample.phase, seMoving: String(moving), seComplete: String(sample.complete),
        seInteractive: String(sample.interactive), seDistance: String(shape.distance),
      });
      root.style.setProperty('--se-progress', String(sample.progress));
      root.style.setProperty('--se-scene-opacity', String(sample.scene));
      root.style.setProperty('--se-title-opacity', String(sample.content.title));
      root.style.setProperty('--se-product-opacity', String(sample.content.product));
      root.style.setProperty('--se-controls-opacity', String(sample.content.controls));
      root.style.setProperty('--se-backdrop-progress', String(sample.backdrop));
      inputs.current.onProgress?.(result);
      if (oldSemantic.phase !== sample.phase || oldSemantic.complete !== sample.complete || oldSemantic.interactive !== sample.interactive) {
        oldSemantic = { phase: sample.phase, complete: sample.complete, interactive: sample.interactive };
        setSemantic(oldSemantic);
      }
      return moving;
    }
    function tick(now) {
      frame = 0;
      if (!live) return;
      const elapsed = lastFrame ? now - lastFrame : 16.667; lastFrame = now;
      shown = followStudioEntryOffset(shown, target, elapsed, inputs.current.reduced);
      if (publish()) frame = requestAnimationFrame(tick);
      else lastFrame = 0;
    }
    function schedule() { if (live && !frame) frame = requestAnimationFrame(tick); }
    function freeze() { target = shown; writeScroll(shown); publish(); schedule(); }
    function scroll() {
      if (!live) return;
      const native = clampStudioEntryOffset(scroller.scrollTop, shape);
      if (lastWritten !== null && Math.abs(native - lastWritten) <= 1) { lastWritten = null; return; }
      lastWritten = null;
      if (frozen()) { writeScroll(shown); return; }
      const next = resolveStudioEntryTarget(shown, target, native, lastNative, shape,
        draggingScrollbar || performance.now() < absoluteUntil);
      lastNative = native; target = next;
      if (Math.abs(next - native) > 0.1) writeScroll(next);
      schedule();
    }
    function keydown(event) {
      if (modal() || event.defaultPrevented || !nativeKeys.has(event.key) || event.target.closest?.(editable)) return;
      absoluteUntil = performance.now() + 500;
    }
    function pointerdown(event) {
      const box = scroller.getBoundingClientRect(), gutter = scroller.offsetWidth - scroller.clientWidth;
      if (gutter > 0 && event.clientX >= box.right - gutter - 2) draggingScrollbar = true;
    }
    function pointerup() { draggingScrollbar = false; }
    function measure() {
      if (!live) return;
      const next = studioEntryGeometry(scroller.clientHeight || window.innerHeight);
      if (next.viewport !== shape.viewport) {
        shown = resizeStudioEntryOffset(shown, shape, next);
        target = resizeStudioEntryOffset(target, shape, next);
        shape = next; setGeometry(next);
      }
      root.style.setProperty('--se-track-height', `${shape.track}px`);
      root.style.setProperty('--se-viewport-height', `${shape.viewport}px`);
      writeScroll(target); publish(); schedule();
    }
    api.current = {
      seekProgress(value, { immediate = false } = {}) {
        if (!Number.isFinite(value)) return false;
        target = clampStudioEntryOffset(value * shape.distance, shape);
        if (immediate || inputs.current.reduced) shown = target;
        absoluteUntil = 0; writeScroll(target); publish(); schedule();
        return true;
      },
      freeze, refresh: measure,
    };
    scroller.addEventListener('scroll', scroll, { passive: true });
    scroller.addEventListener('keydown', keydown);
    scroller.addEventListener('pointerdown', pointerdown, { passive: true });
    window.addEventListener('pointerup', pointerup, { passive: true });
    window.addEventListener('pointercancel', pointerup, { passive: true });
    const resizeObserver = new ResizeObserver(measure); resizeObserver.observe(scroller);
    const modalObserver = new MutationObserver(() => {
      const next = modal(); if (next === previousModal) return;
      previousModal = next; if (next) freeze(); else schedule();
    });
    modalObserver.observe(root, { subtree: true, attributes: true, attributeFilter: ['open'], childList: true });
    document.fonts?.addEventListener('loadingdone', measure);
    document.fonts?.ready.then(() => { if (live) measure(); });
    measure();
    return () => {
      live = false; api.current = null; cancelAnimationFrame(frame);
      resizeObserver.disconnect(); modalObserver.disconnect();
      scroller.removeEventListener('scroll', scroll); scroller.removeEventListener('keydown', keydown);
      scroller.removeEventListener('pointerdown', pointerdown);
      window.removeEventListener('pointerup', pointerup); window.removeEventListener('pointercancel', pointerup);
      document.fonts?.removeEventListener('loadingdone', measure);
    };
  }, [rootRef, scrollRef]);

  useLayoutEffect(() => {
    if (covered || paused) api.current?.freeze();
    else api.current?.refresh();
  }, [covered, paused, reduced]);
  const seekProgress = useCallback((value, options) => api.current?.seekProgress(value, options) ?? false, []);
  const refresh = useCallback(() => api.current?.refresh(), []);
  return { ...semantic, geometry, progressRef, seekProgress, refresh };
}
