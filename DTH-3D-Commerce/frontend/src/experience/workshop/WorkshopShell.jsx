import { lazy, Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { workshopResizeOffset, workshopScrollAnchor, workshopScrollGeometry, workshopScrollState } from './workshop-navigation.mjs';
import './workshop.css';
import './welcome-gradient.css';

const SEEN_KEY = 'dth.workshop.welcome-entered';
let enteredInPage = false;
const noMotion = '(prefers-reduced-motion: reduce)';
const editable = 'input, textarea, select, [contenteditable]:not([contenteditable=false])';
function StaticBackdrop() { return <div className="workshop-backdrop" aria-hidden="true" />; }
const WorkshopBackdrop = lazy(() => import('./WorkshopBackdrop').catch(() => ({ default: StaticBackdrop })));

function hasEntered() {
  try { return enteredInPage || sessionStorage.getItem(SEEN_KEY) === '1'; }
  catch { return enteredInPage; }
}
function recordEntry() {
  enteredInPage = true;
  try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* Presentation flag only. */ }
}

function useFitTitle(title, welcomeLayer, baseHeight, rise, refreshTimeline) {
  useLayoutEffect(() => {
    const heading = title.current;
    if (!heading) return;
    let active = true;
    const words = [...heading.querySelectorAll('.workshop-title-slot')];
    function fit() {
      if (!active || !heading.clientWidth) return;
      words.forEach((slot, index) => {
        const word = slot.firstElementChild;
        const width = word.offsetWidth;
        const fontSize = Number.parseFloat(getComputedStyle(word).fontSize);
        const space = slot.clientWidth * (index ? .96 : .99);
        if (!width || !space) return;
        const property = index ? '--workshop-name-size' : '--workshop-dth-size';
        const size = Math.round(Math.min(fontSize * space / width, baseHeight.current * (index ? .34 : .37)));
        if (size > 0 && Math.abs(size - fontSize) > 1) heading.style.setProperty(property, `${size}px`);
      });
      // Layout offsets exclude GSAP's transforms. Welcome keeps the viewport's
      // height even when a tall auth form needs additional native page space.
      const next = Math.min(0, (welcomeLayer.current.clientHeight - heading.offsetHeight) / 2 - heading.offsetTop);
      if (next !== rise.current) {
        rise.current = next;
        refreshTimeline.current?.();
      }
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    observer?.observe(heading);
    observer?.observe(welcomeLayer.current);
    document.fonts?.ready.then(fit);
    document.fonts?.addEventListener('loadingdone', fit);
    fit();
    return () => {
      active = false;
      observer?.disconnect();
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, [title, welcomeLayer, baseHeight, rise, refreshTimeline]);
}

export default function WorkshopShell({ welcomeEntry, covered, busy, mode, onModeChange, children }) {
  const [phase, setPhase] = useState('welcome');
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia(noMotion).matches);
  const rootRef = useRef(null), track = useRef(null), welcomeLayer = useRef(null), authLayer = useRef(null), title = useRef(null);
  const baseHeight = useRef(window.innerHeight), geometry = useRef(workshopScrollGeometry(window.innerHeight));
  const trackTop = useRef(0), initialPosition = useRef(false);
  const initialDestination = useRef(welcomeEntry && !hasEntered() ? 'welcome' : 'signIn');
  const previous = useRef({ phase: 'welcome', mode: 'signIn', intro: 0, auth: 0 });
  const rise = useRef(0), refreshTimeline = useRef(null), seekIntro = useRef(null), paint = useRef(null), measure = useRef(null);
  const inputs = useRef({ covered, busy, mode, onModeChange });
  const introId = useId();

  useLayoutEffect(() => {
    inputs.current = { covered, busy, mode, onModeChange };
    // Reconcile scroll's desired mode when an existing submission finishes.
    paint.current?.();
  }, [covered, busy, mode, onModeChange]);

  useEffect(() => {
    const query = window.matchMedia(noMotion);
    const onChange = () => setReducedMotion(query.matches);
    query.addEventListener('change', onChange);
    onChange();
    return () => query.removeEventListener('change', onChange);
  }, []);

  useFitTitle(title, welcomeLayer, baseHeight, rise, refreshTimeline);

  useLayoutEffect(() => {
    let intro;
    const context = gsap.context(() => {
      intro = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
      if (reducedMotion) {
        intro.fromTo(authLayer.current, { opacity: 0 }, { opacity: 1, duration: 1 }, 0)
          .fromTo(welcomeLayer.current, { opacity: 1 }, { opacity: 0, duration: 1 }, 0);
      } else {
        intro.addLabel('split', .35).addLabel('auth', .80)
          .fromTo(title.current, { y: 0 }, { y: () => rise.current, duration: .35, ease: 'sine.out' }, 0)
          .fromTo('.workshop-welcome-header', { opacity: 1 }, { opacity: 0, duration: .35 }, 0)
          .fromTo('.workshop-welcome-hint', { opacity: 1 }, { opacity: 0, duration: .055 }, 0)
          .fromTo('.workshop-word--dth', { xPercent: 0, scale: 1 }, {
            xPercent: -125, scale: 1.95, transformOrigin: 'left center', duration: .60, ease: 'sine.inOut',
          }, 'split')
          .fromTo('.workshop-word--name', { xPercent: 0, scale: 1 }, {
            xPercent: 129, scale: 2.06, transformOrigin: 'right center', duration: .60, ease: 'sine.inOut',
          }, 'split')
          .fromTo(authLayer.current, { opacity: 0 }, { opacity: 1, duration: .20 }, 'auth')
          .fromTo(welcomeLayer.current, { opacity: 1 }, { opacity: 0, duration: .20 }, 'auth');
      }
      intro.progress(previous.current.intro);
    }, rootRef.current);
    seekIntro.current = value => intro.progress(value);
    refreshTimeline.current = () => intro.progress(0, true).invalidate().progress(previous.current.intro, true);
    return () => {
      seekIntro.current = null;
      refreshTimeline.current = null;
      context.revert();
    };
  }, [reducedMotion]);

  useLayoutEffect(() => {
    const node = rootRef.current;
    let frame = 0, resizeFrame = 0, live = true;
    let layoutWidth = window.innerWidth;
    const draw = () => {
      frame = 0;
      if (!live) return;
      const current = inputs.current;
      const next = workshopScrollState(window.scrollY - trackTop.current, geometry.current, previous.current);
      const oldPhase = previous.current.phase;
      const oldMode = previous.current.mode;
      previous.current = next;
      seekIntro.current?.(next.intro);
      node.style.setProperty('--workshop-auth-progress', String(next.auth));
      node.dataset.flowProgress = next.progress.toFixed(5);
      node.dataset.introProgress = next.intro.toFixed(5);
      node.dataset.authProgress = next.auth.toFixed(5);
      if (next.phase !== oldPhase) {
        // Move focus only when its whole layer is becoming inert. Mode changes
        // move focus out of the outgoing keyed form in AccessScreen181.
        if (!current.covered && next.phase === 'welcome' && authLayer.current.contains(document.activeElement)) {
          welcomeLayer.current.inert = false;
          welcomeLayer.current.querySelector('.workshop-enter')?.focus({ preventScroll: true });
        } else if (!current.covered && next.phase === 'auth' && welcomeLayer.current.contains(document.activeElement)) {
          authLayer.current.inert = false;
          authLayer.current.querySelector('[data-workshop-mode="signIn"]')?.focus({ preventScroll: true });
        }
        setPhase(next.phase);
      }
      if (next.phase === 'auth' && oldPhase !== 'auth') recordEntry();
      if (!current.covered && !current.busy && current.onModeChange && next.mode !== current.mode) {
        if (oldMode !== next.mode) authLayer.current.scrollTop = 0;
        current.onModeChange(next.mode);
      }
    };
    paint.current = draw;
    const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const measureLayout = () => {
      resizeFrame = 0;
      if (!live) return;
      const old = geometry.current;
      const offset = Math.max(0, window.scrollY - trackTop.current);
      // A keyboard changes the visual viewport, not the section the person is
      // editing. Keep anchors stable until focus leaves or orientation changes.
      if (window.innerWidth !== layoutWidth || !document.activeElement?.matches(editable)) {
        baseHeight.current = window.innerHeight;
        layoutWidth = window.innerWidth;
      }
      node.style.setProperty('--workshop-base-height', `${baseHeight.current}px`);
      // A short viewport scrolls the auth content natively first; at its edge,
      // normal browser scroll chaining reaches the document's next section.
      // In particular, focusing a below-fold Sign in field cannot scroll the
      // document through the Register boundary just to expose that field.
      const visual = window.visualViewport;
      const available = visual && Math.abs(visual.scale - 1) < .01 ? Math.min(window.innerHeight, visual.height) : window.innerHeight;
      node.style.setProperty('--workshop-auth-height', `${available}px`);
      const next = workshopScrollGeometry(baseHeight.current);
      geometry.current = next;
      node.style.setProperty('--workshop-viewport-height', `${window.innerHeight}px`);
      node.style.setProperty('--workshop-track-height', `${window.innerHeight + next.register}px`);
      trackTop.current = track.current.getBoundingClientRect().top + window.scrollY;
      node.dataset.signinScroll = String(trackTop.current + next.signIn);
      node.dataset.registerScroll = String(trackTop.current + next.register);
      if (initialPosition.current && (old.intro !== next.intro || old.hold !== next.hold || old.transition !== next.transition)) {
        window.scrollTo({ top: trackTop.current + workshopResizeOffset(offset, old, next), behavior: 'instant' });
      }
      refreshTimeline.current?.();
      draw();
    };
    measure.current = measureLayout;
    const scheduleMeasure = () => { if (!resizeFrame) resizeFrame = requestAnimationFrame(measureLayout); };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleMeasure, { passive: true });
    document.fonts?.addEventListener('loadingdone', scheduleMeasure);
    measureLayout();
    return () => {
      live = false;
      paint.current = null;
      measure.current = null;
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', scheduleMeasure);
      window.visualViewport?.removeEventListener('resize', scheduleMeasure);
      document.fonts?.removeEventListener('loadingdone', scheduleMeasure);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
    };
  }, []);

  useLayoutEffect(() => {
    if (covered || initialPosition.current) return;
    measure.current?.();
    initialPosition.current = true;
    window.scrollTo({ top: trackTop.current + workshopScrollAnchor(initialDestination.current, geometry.current), behavior: 'instant' });
    paint.current?.();
  }, [covered]);

  function selectSection(destination) {
    if (covered || busy) return;
    authLayer.current.scrollTop = 0;
    window.scrollTo({
      top: trackTop.current + workshopScrollAnchor(destination, geometry.current),
      behavior: reducedMotion ? 'instant' : 'smooth',
    });
  }
  const authVisible = phase === 'auth';
  return (
    <main ref={rootRef} id="dth-content" className="workshop-shell" data-access181
      data-phase={phase} data-mode={mode === 'register' ? 'register' : 'sign-in'}>
      <Suspense fallback={<StaticBackdrop />}>
        <WorkshopBackdrop rootRef={rootRef} reducedMotion={reducedMotion} covered={covered} />
      </Suspense>
      <div ref={track} className="workshop-scroll-track">
        <div className="workshop-viewport">
          <section ref={welcomeLayer} className="workshop-welcome" inert={covered || authVisible} aria-hidden={authVisible} aria-labelledby={introId}>
            <div className="dth-welcome-gradient" aria-hidden="true" />
            <header className="workshop-welcome-header workshop-welcome-chrome">
              <div className="workshop-brand"><strong>DTH</strong><span>Parts studio</span></div>
              <button type="button" className="workshop-enter" aria-label="Enter workshop"
                onClick={() => selectSection('signIn')}>Enter</button>
            </header>
            <div className="workshop-welcome-footer">
              <p className="workshop-welcome-hint workshop-welcome-chrome" aria-hidden="true">Scroll to continue</p>
              <h1 ref={title} id={introId} className="workshop-title">
                <span className="workshop-title-slot"><span className="workshop-word--dth">DTH</span></span>
                {' '}
                <span className="workshop-title-slot"><span className="workshop-word--name">WORKSHOP</span></span>
              </h1>
            </div>
          </section>
          <div ref={authLayer} className="workshop-auth" inert={covered || !authVisible} aria-hidden={!authVisible}>
            {children({ returnToWelcome: () => selectSection('welcome'), selectMode: selectSection, authVisible })}
          </div>
        </div>
      </div>
    </main>
  );
}
