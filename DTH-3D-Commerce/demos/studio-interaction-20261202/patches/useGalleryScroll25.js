import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { STATEMENT_INTRO25, sampleStatementIntro25 } from './statement-intro25.logic.mjs';
import { terminalViewport25 } from './terminal-scroll25.logic.mjs';
import { studioActionsAvailable25, studioLayoutTop25 } from './studioInteraction25.logic.mjs';

/** Native document position → one bounded GSAP scrub → statement and Studio.
 * The short catch-up tween never chooses a phase or plays a sentence by itself.
 * R3F still owns all 3D draws; no second renderer/RAF or wheel interception.
 */
export default function useGalleryScroll25(root, runway, reduced, { statement, suspended = false, restoreEnd = false } = {}) {
  const progress = useMemo(() => {
    const listeners = new Set();
    return { current: 0, raw: 0, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      seek(value) { if (this.current === value) return; this.current = value; for (const listener of listeners) listener(); } };
  }, []);
  const gate = useRef(suspended), controller = useRef(null); gate.current = suspended;
  const restoredReturn = useRef(false), everMeasured = useRef(false);
  const [complete, setComplete] = useState(false), [studioVisible, setStudioVisible] = useState(false), [interactive, setInteractive] = useState(false);
  useLayoutEffect(() => {
    const page = root.current, track = runway.current;
    if (!page || !track) return;
    const travelScreens = reduced ? STATEMENT_INTRO25.reducedScrollScreens : STATEMENT_INTRO25.scrollScreens;
    page.style.setProperty('--gallery-runway-screens', String(1 + travelScreens));
    let start = 0, distance = 1, measured = false, alive = true, quick, pendingViewport = false;
    let viewport = [];
    const visual = window.visualViewport;
    const proxy = { p: progress.current };
    const publish = () => {
      if (!alive) return;
      const p = Math.max(0, Math.min(1, proxy.p));
      const sample = sampleStatementIntro25(p, { reduced });
      page.style.setProperty('--gallery-theme', String(sample.theme));
      page.style.setProperty('--gallery-studio', String(sample.studio));
      page.dataset.galleryProgress = String(p); page.dataset.galleryPhase = sample.phase;
      page.dataset.galleryReveal = String(sample.statement.reveal); page.dataset.galleryTheme = String(sample.theme);
      page.dataset.galleryStudio = String(sample.studio); page.dataset.galleryTone = sample.theme >= .52 ? 'light' : 'dark';
      statement?.current?.update(sample.statement);
      const actionsAvailable = studioActionsAvailable25(sample);
      page.dataset.galleryInteractive = String(actionsAvailable);
      setComplete(p >= 1); setStudioVisible(sample.studio > 0); setInteractive(actionsAvailable);
      progress.seek(p);
    };
    const context = gsap.context(() => {
      quick = gsap.quickTo(proxy, 'p', {
        duration: STATEMENT_INTRO25.scrubSeconds, ease: 'power2.out', onUpdate: publish,
        onComplete: () => { proxy.p = progress.raw; publish(); },
      });
      quick.tween.pause();
    }, page);
    const update = (snap = false) => {
      if (!snap && (gate.current || document.hidden)) return;
      const p = Math.max(0, Math.min(1, (window.scrollY - start) / distance));
      const changed = progress.raw !== p; progress.raw = p;
      page.dataset.galleryRawProgress = String(p);
      if (snap || reduced) { quick.tween.pause(); proxy.p = p; publish(); }
      else if (changed && !gate.current && !document.hidden) quick(p);
    };
    const measure = preserve => {
      if (measured && (gate.current || document.hidden)) { pendingViewport = true; return; }
      const oldRaw = progress.raw;
      const geometry = terminalViewport25({ layoutHeight: innerHeight, visualHeight: visual?.height, visualScale: visual?.scale, screens: travelScreens });
      const changed = viewport[0] !== innerWidth || viewport[1] !== innerHeight || viewport[2] !== geometry.sceneHeight;
      const keep = measured ? preserve || changed : everMeasured.current;
      viewport = [innerWidth, innerHeight, geometry.sceneHeight];
      page.style.setProperty('--gallery-top', '0px');
      page.style.setProperty('--studio-viewport-height', geometry.sceneHeight + 'px');
      page.style.setProperty('--studio-scrollport-height', geometry.scrollportHeight + 'px');
      page.style.setProperty('--gallery-travel-px', geometry.distance + 'px');
      start = studioLayoutTop25(track); distance = geometry.distance;
      track.dataset.galleryStart = String(start); track.dataset.galleryDistance = String(distance);
      track.dataset.sceneHeight = String(geometry.sceneHeight); track.dataset.runwayHeight = String(geometry.runwayHeight);
      if (!measured && restoreEnd && !restoredReturn.current) {
        window.scrollTo({ top: Math.ceil(start + distance), behavior: 'instant' });
        // One validated return, after the route shell's layout effects. This is
        // not a render reset or timer-owned intro; subsequent scrolling is native.
        queueMicrotask(() => { if (alive && track.isConnected && !restoredReturn.current) { restoredReturn.current = true; window.scrollTo({ top: Math.ceil(start + distance), behavior: 'instant' }); update(true); } });
      }
      else if (keep) { const target = start + oldRaw * distance; window.scrollTo({ top: oldRaw === 1 ? Math.ceil(target) : target, behavior: 'instant' }); }
      update(!measured || keep); measured = true; everMeasured.current = true; pendingViewport = false;
    };
    const scroll = () => update(false);
    const resize = () => measure(true);
    const syncGate = () => {
      if (gate.current || document.hidden) quick.tween.pause();
      else {
        if (pendingViewport) measure(true);
        if (proxy.p !== progress.raw) { if (reduced) { proxy.p = progress.raw; publish(); } else quick(progress.raw); }
      }
    };
    controller.current = syncGate;
    const observer = new ResizeObserver(() => measure(false)); observer.observe(track);
    window.addEventListener('scroll', scroll, { passive: true }); window.addEventListener('resize', resize, { passive: true });
    visual?.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', syncGate);
    measure(false);
    return () => {
      alive = false; controller.current = null; observer.disconnect();
      window.removeEventListener('scroll', scroll); window.removeEventListener('resize', resize);
      visual?.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', syncGate); quick.tween.kill(); context.revert();
      page.style.removeProperty('--gallery-theme'); page.style.removeProperty('--gallery-studio'); page.style.removeProperty('--gallery-top');
      page.style.removeProperty('--gallery-runway-screens');
      for (const key of ['--studio-viewport-height', '--studio-scrollport-height', '--gallery-travel-px']) page.style.removeProperty(key);
    };
  }, [root, runway, progress, reduced, statement, restoreEnd]);
  useLayoutEffect(() => { controller.current?.(); }, [suspended]);
  return { progress, complete, studioVisible, interactive };
}
