import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { welcomeAuthGeometry, welcomeAuthAnchor, welcomeAuthState, resizeWelcomeOffset,
  clampWelcomeOffset, followWelcomeOffset, normalizeWelcomeWheel, createWelcomeWheelGuard, isWelcomeNativeScrollIntent } from './welcomeAuthProgress.logic.mjs';

const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
function innerCanScroll(target, delta, outer) {
  for (let node = target instanceof Element ? target : target?.parentElement; node && node !== outer; node = node.parentElement) {
    if (node.scrollHeight <= node.clientHeight + 1 || !/(auto|scroll)/.test(getComputedStyle(node).overflowY)) continue;
    if (delta > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1 || delta < 0 && node.scrollTop > 1) return true;
  }
  return false;
}

/** Presentation-only controller for the isolated design preview.
 * Native scrollTop is the sole target; one bounded follower supplies every
 * visual/active state. No body/window scroll lock, Lenis or smooth-scroll queue.
 */
export default function useWelcomeAuthProgress({ rootRef, scrollRef, reduced = false, busy = false,
  covered = false, mode = 'signIn', onModeChange, onProgress }) {
  const [geometry, setGeometry] = useState(() => welcomeAuthGeometry(window.innerHeight));
  const [semantic, setSemantic] = useState({ phase: 'welcome', mode: 'signIn' });
  const progressRef = useRef({ ...welcomeAuthState(0, geometry), offset: 0, target: 0, geometry });
  const inputs = useRef({ reduced, busy, covered, mode, onModeChange, onProgress });
  inputs.current = { reduced, busy, covered, mode, onModeChange, onProgress };
  const api = useRef(null);

  useLayoutEffect(() => {
    const root = rootRef.current, scroller = scrollRef.current;
    if (!root || !scroller) return;
    let live = true, frame = 0, lastFrame = 0, shown = 0, target = 0, programmatic = false;
    let shape = welcomeAuthGeometry(scroller.clientHeight || window.innerHeight);
    let previous = welcomeAuthState(0, shape), previousSemantic = { phase: 'welcome', mode: 'signIn' };
    const wheelGuard = createWelcomeWheelGuard(() => shape);
    const writeScroll = value => { scroller.scrollTop = clampWelcomeOffset(value, shape); };
    const openModal = () => root.querySelector('dialog[open]');

    function publish() {
      const next = welcomeAuthState(shown, shape, previous);
      previous = next;
      const moving = Math.abs(shown - target) > .2;
      const modalOpen = !!openModal();
      const result = { ...next, offset: shown, target, moving, modalOpen, geometry: shape };
      progressRef.current = result;
      root.style.setProperty('--wa-auth-progress', String(next.auth));
      Object.assign(root.dataset, {
        waProgress: next.progress.toFixed(5), waIntroProgress: next.intro.toFixed(5), waAuthProgress: next.auth.toFixed(5),
        waOffset: shown.toFixed(2), waTarget: target.toFixed(2), waPhase: next.phase, waMode: next.mode,
        waMoving: String(moving), waSigninScroll: String(shape.signIn), waRegisterScroll: String(shape.register),
        waModalOpen: String(modalOpen),
      });
      inputs.current.onProgress?.(result);
      if (next.phase !== previousSemantic.phase || next.mode !== previousSemantic.mode) {
        previousSemantic = { phase: next.phase, mode: next.mode };
        setSemantic(previousSemantic);
      }
      if (!inputs.current.busy && !inputs.current.covered && !modalOpen && next.mode !== inputs.current.mode) inputs.current.onModeChange?.(next.mode);
      return moving;
    }
    function tick(now) {
      frame = 0;
      if (!live) return;
      const delta = lastFrame ? now - lastFrame : 16.667;
      lastFrame = now;
      shown = followWelcomeOffset(shown, target, delta, inputs.current.reduced);
      if (publish()) frame = requestAnimationFrame(tick);
      else { lastFrame = 0; programmatic = false; }
    }
    function schedule() { if (live && !frame) frame = requestAnimationFrame(tick); }
    function freeze() {
      target = shown;
      writeScroll(target);
      programmatic = false;
      wheelGuard.block(performance.now());
      schedule();
    }
    function scroll() {
      if (!live) return;
      if (inputs.current.busy || inputs.current.covered || openModal()) { writeScroll(shown); return; }
      const bounded = wheelGuard.clamp(scroller.scrollTop, performance.now());
      if (Math.abs(bounded - scroller.scrollTop) > .1) writeScroll(bounded);
      target = clampWelcomeOffset(bounded, shape);
      schedule();
    }
    function wheel(event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || !event.cancelable) return;
      const delta = normalizeWelcomeWheel(event, shape.viewport);
      if (!delta || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const modal = openModal();
      if (modal) {
        // A native dialog may scroll its own contents, never its background.
        // Stop the ancestry walk before any outer auth/scene scroll container.
        if (modal.contains(event.target) && innerCanScroll(event.target, delta, modal.parentElement)) return;
        event.preventDefault(); freeze(); return;
      }
      // Long form content keeps native scrolling before the section director.
      if (innerCanScroll(event.target, delta, scroller)) return;
      const activeInput = document.activeElement?.matches(editable) && root.contains(document.activeElement);
      const insideForm = event.target instanceof Element && !!event.target.closest('form,[data-wa-form-scroll]');
      if (inputs.current.busy || inputs.current.covered || activeInput && insideForm) {
        event.preventDefault(); freeze(); return;
      }
      const decision = wheelGuard.accept({ offset: scroller.scrollTop, shown, delta, now: performance.now(), programmatic });
      programmatic = false;
      if (decision.preventDefault) {
        event.preventDefault();
        target = decision.target;
        writeScroll(target);
        schedule();
      }
      // Otherwise the native default action updates scrollTop and emits scroll.
    }
    function pointer(event) {
      if (openModal()) return;
      const bounds = scroller.getBoundingClientRect();
      if (event.clientX >= bounds.right - (scroller.offsetWidth - scroller.clientWidth + 2)) {
        wheelGuard.reset(); programmatic = false;
      }
    }
    function keydown(event) {
      // Native modal focus/keyboard scrolling stays with the dialog. Outer
      // scroll events are gated independently if a key would otherwise chain.
      if (openModal()) return;
      const editing = event.target instanceof Element && !!event.target.closest(editable);
      if (!isWelcomeNativeScrollIntent(event, editing)) return;
      // A keyboard action is explicit navigation, not wheel inertia. Release
      // only the wheel latch; leave the native key's default action intact.
      wheelGuard.reset(); programmatic = false;
    }
    function measure() {
      if (!live) return;
      const next = welcomeAuthGeometry(scroller.clientHeight || window.innerHeight);
      if (next.viewport !== shape.viewport) {
        shown = resizeWelcomeOffset(shown, shape, next);
        target = resizeWelcomeOffset(target, shape, next);
        shape = next; wheelGuard.reset();
      }
      root.style.setProperty('--wa-track-height', `${shape.track}px`);
      root.style.setProperty('--wa-viewport-height', `${shape.viewport}px`);
      setGeometry(shape);
      writeScroll(target);
      publish(); schedule();
    }
    api.current = {
      navigate(destination) {
        if (inputs.current.busy || inputs.current.covered || openModal()) return false;
        const destinationOffset = welcomeAuthAnchor(destination, shape);
        wheelGuard.reset(); programmatic = true;
        target = destinationOffset; writeScroll(target); schedule();
        return true;
      },
      freeze,
      refresh: schedule,
    };
    // Every isolated preview mount starts at Welcome, independent of production
    // sessionStorage flags and browser restoration from another screen.
    writeScroll(0);
    scroller.addEventListener('scroll', scroll, { passive: true });
    scroller.addEventListener('wheel', wheel, { passive: false });
    scroller.addEventListener('pointerdown', pointer, { passive: true });
    scroller.addEventListener('keydown', keydown);
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    let previousModal = null;
    const modalChanged = () => {
      if (!live) return;
      const modal = openModal();
      if (modal === previousModal) return;
      previousModal = modal;
      if (modal) freeze();
      else { wheelGuard.reset(); schedule(); }
    };
    const modalObserver = new MutationObserver(modalChanged);
    modalObserver.observe(root, { subtree: true, attributes: true, attributeFilter: ['open'], childList: true });
    measure();
    modalChanged();
    return () => {
      live = false; api.current = null;
      cancelAnimationFrame(frame); observer.disconnect(); modalObserver.disconnect();
      scroller.removeEventListener('scroll', scroll);
      scroller.removeEventListener('wheel', wheel);
      scroller.removeEventListener('pointerdown', pointer);
      scroller.removeEventListener('keydown', keydown);
    };
  }, [rootRef, scrollRef]);

  useLayoutEffect(() => {
    if (busy || covered) api.current?.freeze();
    api.current?.refresh();
  }, [reduced, busy, covered]);
  const navigateTo = useCallback(destination => api.current?.navigate(destination) ?? false, []);
  const onFormInteraction = useCallback(() => api.current?.freeze(), []);
  return { ...semantic, geometry, progressRef, navigateTo, onFormInteraction };
}
