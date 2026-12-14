import { Suspense, lazy, useCallback, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import useWelcomeAuthProgress from './useWelcomeAuthProgress';
import useAuthDepthTransition from './useAuthDepthTransition';
import '../workshop/workshop.css';
import '../workshop/welcome-gradient.css';
import './welcome-auth-preview.css';

const WorkshopBackdrop = lazy(() => import('../workshop/WorkshopBackdrop'));

/** Same Welcome typography/phase ordering, isolated input director and form skin. */
export default function WelcomeAuthPreviewShell({ busy, covered, mode, onModeChange, children, initialSection = 'welcome' }) {
  const rootRef = useRef(null), scrollRef = useRef(null), title = useRef(null), welcome = useRef(null), auth = useRef(null);
  const introTimeline = useRef(null), rise = useRef(0), previousIntro = useRef(0), previousPhase = useRef('welcome');
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useLayoutEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(media.matches);
    media.addEventListener('change', change); return () => media.removeEventListener('change', change);
  }, []);
  const paint = useCallback(state => {
    previousIntro.current = state.intro;
    introTimeline.current?.progress(state.intro);
    rootRef.current?.style.setProperty('--workshop-auth-progress', String(state.auth));
    if (state.phase !== previousPhase.current) {
      const active = document.activeElement;
      if (state.phase === 'welcome' && auth.current?.contains(active)) {
        welcome.current.inert = false;
        welcome.current.querySelector('.workshop-enter')?.focus({ preventScroll: true });
      } else if (state.phase === 'auth' && welcome.current?.contains(active)) {
        auth.current.inert = false;
        const next = auth.current.querySelector(`[data-workshop-mode="${state.mode}"]:not(:disabled)`)
          || auth.current.querySelector('button:not(:disabled)');
        next?.focus({ preventScroll: true });
      }
      previousPhase.current = state.phase;
    }
  }, []);
  const director = useWelcomeAuthProgress({ rootRef, scrollRef, reduced, busy, covered, mode, onModeChange, onProgress: paint });
  const authVisible = director.phase === 'auth';
  useAuthDepthTransition({ rootRef, mode, reduced, enabled: authVisible });
  useLayoutEffect(() => {
    if (initialSection !== 'welcome') director.navigateTo(initialSection);
  }, [initialSection, director.navigateTo]);

  useLayoutEffect(() => {
    const heading = title.current, welcomeNode = welcome.current;
    if (!heading || !welcomeNode) return;
    let alive = true;
    function fit() {
      if (!alive) return;
      const slots = [...heading.querySelectorAll('.workshop-title-slot')];
      // Each measurement starts from the authored responsive sizes, avoiding
      // cumulative shrink after repeated resize/StrictMode effect replays.
      heading.style.removeProperty('--workshop-name-size'); heading.style.removeProperty('--workshop-dth-size');
      const measures = slots.map((slot, index) => ({ slot, index, width: slot.firstElementChild.offsetWidth,
        font: parseFloat(getComputedStyle(slot.firstElementChild).fontSize) }));
      for (const { slot, index, width, font } of measures) {
        if (width) heading.style.setProperty(index ? '--workshop-name-size' : '--workshop-dth-size',
          `${Math.min(font * slot.clientWidth * (index ? .96 : .99) / width, welcomeNode.clientHeight * (index ? .34 : .37))}px`);
      }
      rise.current = Math.min(0, (welcomeNode.clientHeight - heading.offsetHeight) / 2 - heading.offsetTop);
      introTimeline.current?.progress(0, true).invalidate().progress(previousIntro.current, true);
    }
    const observer = new ResizeObserver(fit); observer.observe(welcomeNode); observer.observe(heading);
    document.fonts?.ready.then(fit); document.fonts?.addEventListener('loadingdone', fit); fit();
    return () => { alive = false; observer.disconnect(); document.fonts?.removeEventListener('loadingdone', fit); };
  }, []);

  useLayoutEffect(() => {
    const context = gsap.context(() => {
      const timeline = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
      if (reduced) {
        timeline.fromTo(auth.current, { opacity: 0 }, { opacity: 1, duration: 1 }, 0)
          .fromTo(welcome.current, { opacity: 1 }, { opacity: 0, duration: 1 }, 0);
      } else {
        timeline.fromTo(title.current, { y: 0 }, { y: () => rise.current, duration: .35, ease: 'sine.out' }, 0)
          .fromTo('.wa-welcome-header', { opacity: 1 }, { opacity: 0, duration: .35 }, 0)
          .fromTo('.workshop-welcome-hint', { opacity: 1 }, { opacity: 0, duration: .055 }, 0)
          .fromTo('.workshop-word--dth', { xPercent: 0, scale: 1 }, { xPercent: -125, scale: 1.95, transformOrigin: 'left center', duration: .60, ease: 'sine.inOut' }, .35)
          .fromTo('.workshop-word--name', { xPercent: 0, scale: 1 }, { xPercent: 129, scale: 2.06, transformOrigin: 'right center', duration: .60, ease: 'sine.inOut' }, .35)
          .fromTo(auth.current, { opacity: 0 }, { opacity: 1, duration: .20 }, .80)
          .fromTo(welcome.current, { opacity: 1 }, { opacity: 0, duration: .20 }, .80);
      }
      introTimeline.current = timeline; timeline.progress(previousIntro.current);
    }, rootRef.current);
    return () => { introTimeline.current = null; context.revert(); };
  }, [reduced]);

  const interact = event => {
    if (event.target.closest('.workshop-form')) director.onFormInteraction(event);
  };
  return <main ref={rootRef} className="workshop-shell dth-welcome-auth-preview" data-testid="welcome-auth-preview"
    data-phase={director.phase} data-mode={mode === 'register' ? 'register' : 'sign-in'} data-reduced={reduced || undefined}>
    <Suspense fallback={<div className="workshop-backdrop" aria-hidden="true" />}>
      <WorkshopBackdrop rootRef={rootRef} reducedMotion={reduced} covered={covered} />
    </Suspense>
    <div ref={scrollRef} className="wa-scroll" data-testid="welcome-auth-preview-scroll" tabIndex={0} aria-label="Welcome and account access">
      <div className="wa-track"><div className="wa-viewport">
        <section ref={welcome} className="workshop-welcome wa-welcome" inert={covered || authVisible} aria-hidden={authVisible} aria-labelledby="wa-welcome-title">
          <header className="workshop-welcome-header wa-welcome-header">
            <div className="workshop-brand"><strong>DTH</strong><span>Workshop</span></div>
            <div className="wa-entry-actions"><span className="wa-preview-label">Design preview</span><button type="button" className="workshop-enter" onClick={() => director.navigateTo('signIn')}>Enter</button></div>
          </header>
          <div className="workshop-welcome-footer"><p className="workshop-welcome-hint">Scroll to continue</p>
            <h1 ref={title} id="wa-welcome-title" className="workshop-title"><span className="workshop-title-slot"><span className="workshop-word--dth">DTH</span></span>{' '}<span className="workshop-title-slot"><span className="workshop-word--name">WORKSHOP</span></span></h1>
          </div>
        </section>
        <section ref={auth} className="workshop-auth wa-auth" aria-label="Account access" inert={covered || !authVisible} aria-hidden={!authVisible}
          onFocusCapture={interact} onPointerDownCapture={interact} onInputCapture={interact}>
          {children({ returnToWelcome: () => director.navigateTo('welcome'), selectMode: director.navigateTo, authVisible })}
        </section>
      </div></div>
    </div>
    <div className="wa-review-note" aria-hidden="true">Welcome / Account access <span>Design preview</span></div>
  </main>;
}
