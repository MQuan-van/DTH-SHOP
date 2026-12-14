import gsap from 'gsap';
import { STORY22S, sampleStudy22S } from './story22s.logic.mjs';

const hashes = new Map([
  ['opening', '#s22-opening'], ['riders', '#s22-riders'], ['craft', '#s22-form'],
  ['detail', '#s22-detail'], ['closing', '#s22-closing'],
]);
export const storyHash242 = chapter => hashes.get(chapter);
export function storyChapter242(hash) {
  if (hash === '#s22-study') return 'craft';
  for (const [chapter, anchor] of hashes) if (anchor === hash) return chapter;
  return null;
}

const studyChapter = chapter => chapter === 'craft' || chapter === 'detail';
const viewProgress = chapter => chapter === 'detail' ? 0.84 : 0.12;

export function mountCinematicStory({ page, runway, panel, navigation, director, enabled, compact, onChapter, onStudyView, onHash }) {
  const header = document.querySelector('.dth-header');
  const form = page.querySelector('[data-s22-form]');
  const detail = page.querySelector('[data-s22-detail]');
  const formBeat = form?.closest('[data-beat]') ?? form;
  const detailBeat = detail?.closest('[data-beat]') ?? detail;
  const line = page.querySelector('[data-s22-study-progress]');
  const sections = [
    ['opening', page.querySelector('#s22-opening')], ['riders', page.querySelector('#s22-riders')],
    ['study', runway], ['closing', page.querySelector('#s22-closing')],
  ];
  const stickyStudy = enabled && !compact && runway && panel && getComputedStyle(panel).position === 'sticky';
  const proxy = { progress: director.state.progress };
  const originalStyles = ['--s22-header', '--s22-nav'].map(key => [key, page.style.getPropertyValue(key)]);
  const originalView = page.dataset.studyView;
  const originalBeats = [formBeat, detailBeat].filter(Boolean).map(node => ({
    node, opacity: node.style.opacity, transform: node.style.transform,
    visibility: node.style.visibility, hidden: node.getAttribute('aria-hidden'),
  }));
  const originalLine = line?.style.transform;
  let mounted = true, refreshFrame = 0, scrollFrame = 0, scrollTween, manualTween;
  let offset = 0, studyTop = Infinity, studyBottom = 0, closingTop = Infinity, scrollLimit = 0;
  let markers = [], currentChapter = null, paintedView = null;
  let previousProgress = null, blocked = director.state.blocked;

  const canUpdate = () => mounted && !document.hidden && !director.state.blocked;
  function measure() {
    const headerStyle = header && getComputedStyle(header);
    const headerHeight = headerStyle && ['sticky', 'fixed'].includes(headerStyle.position)
      ? Math.ceil(header.getBoundingClientRect().height) + (parseFloat(headerStyle.top) || 0) : 0;
    const navHeight = Math.ceil(navigation.getBoundingClientRect().height);
    const stickyNav = ['sticky', 'fixed'].includes(getComputedStyle(navigation).position);
    for (const [key, value] of [['--s22-header', headerHeight], ['--s22-nav', navHeight]]) {
      const pixels = `${value}px`;
      if (page.style.getPropertyValue(key) !== pixels) page.style.setProperty(key, pixels);
    }
    offset = headerHeight + (stickyNav ? navHeight : 0);
    const y = window.scrollY;
    markers = sections.filter(([, el]) => el).map(([key, el]) => ({ key, top: y + el.getBoundingClientRect().top }));
    studyTop = markers.find(marker => marker.key === 'study')?.top ?? Infinity;
    studyBottom = runway ? y + runway.getBoundingClientRect().bottom : 0;
    closingTop = markers.find(marker => marker.key === 'closing')?.top ?? Infinity;
    scrollLimit = document.documentElement.scrollHeight - window.innerHeight;
  }

  function updateChapter() {
    if (!canUpdate()) return;
    const y = window.scrollY;
    director.set({ active: studyTop < y + window.innerHeight && studyBottom > y + offset });
    const readingLine = y + offset + Math.max(20, (window.innerHeight - offset) * 0.15);
    let chapter = 'opening';
    for (const marker of markers) if (marker.top <= readingLine) chapter = marker.key;
    if (y >= scrollLimit - 2 && closingTop < y + window.innerHeight) chapter = 'closing';
    if (chapter === 'study') chapter = paintedView === 'detail' ? 'detail' : 'craft';
    if (chapter !== currentChapter) {
      currentChapter = chapter;
      onChapter(chapter);
    }
  }

  function paint(state) {
    if (state.progress === previousProgress || !canUpdate()) return;
    previousProgress = state.progress;
    const pose = sampleStudy22S(state.progress, enabled);
    const active = pose.detail ? detailBeat : formBeat;
    const inactive = pose.detail ? formBeat : detailBeat;
    const activeHeading = pose.detail ? detail : form;
    const transferFocus = inactive?.contains(document.activeElement);
    for (const [node, opacity, y] of [[formBeat, pose.formAlpha, pose.formY], [detailBeat, pose.detailAlpha, pose.detailY]]) {
      if (!node) continue;
      node.style.opacity = String(opacity);
      if (enabled) node.style.transform = `translate3d(0,${y * 0.42}px,0)`;
      node.style.visibility = opacity === 0 ? 'hidden' : 'visible';
    }
    if (line) line.style.transform = `scaleX(${pose.progress})`;
    const view = pose.detail ? 'detail' : 'form';
    if (view === paintedView) return;
    paintedView = view;
    page.dataset.studyView = view;
    active?.removeAttribute('aria-hidden');
    if (transferFocus) activeHeading?.focus({ preventScroll: true });
    inactive?.setAttribute('aria-hidden', 'true');
    onStudyView?.(pose.detail ? 'detail' : 'craft');
    updateChapter();
  }

  const setProgress = () => {
    if (canUpdate()) director.set({ progress: proxy.progress });
  };
  function syncGate() {
    if (!canUpdate()) { manualTween?.pause(); return; }
    manualTween?.resume();
    setProgress();
    paint(director.state);
    updateChapter();
  }

  measure();
  const off = director.subscribe(state => {
    paint(state);
    if (state.blocked !== blocked) { blocked = state.blocked; syncGate(); }
  });
  director.set({ motion: enabled });
  const context = gsap.context(() => {
    if (stickyStudy) scrollTween = gsap.fromTo(proxy, { progress: 0 }, {
      progress: 1, ease: 'none', onUpdate: setProgress,
      scrollTrigger: {
        trigger: runway, start: () => `top top+=${offset}`,
        end: () => `+=${Math.max(1, runway.offsetHeight - panel.offsetHeight)}`,
        scrub: STORY22S.scrubSeconds, invalidateOnRefresh: true,
      },
    });
  }, page);

  function seek(chapter, { history = false, focus = false, scroll = focus, instant = false } = {}) {
    const hash = storyHash242(chapter);
    if (!hash || !canUpdate()) return;
    const destination = page.querySelector(hash);
    if (!destination) return;
    // Record the old entry's scroll position before jumping to the chapter.
    if (history) onHash(hash);
    const view = studyChapter(chapter);
    const trigger = scrollTween?.scrollTrigger;
    const smooth = enabled && !focus && !instant && !!trigger;

    if (view && trigger) {
      const top = Math.max(0, trigger.start + (trigger.end - trigger.start) * viewProgress(chapter));
      if (smooth) window.scrollTo({ top, behavior: 'smooth' });
      else {
        // Update ScrollTrigger's cached scroll position before focusing the revealed heading.
        trigger.scroll(top);
        trigger.update();
        trigger.getTween()?.progress(1);
        scrollTween.progress(trigger.progress);
      }
    } else {
      if (!view || scroll) {
        const section = view ? runway : destination;
        const y = window.scrollY;
        let top = y + section.getBoundingClientRect().top - offset;
        if (view && focus) {
          // Keep as much of the stage in view as possible while exposing the focused heading.
          top = Math.max(top, y + destination.getBoundingClientRect().bottom - window.innerHeight + 16);
        }
        window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
      }
      if (view) {
        manualTween?.kill();
        const progress = viewProgress(chapter);
        if (enabled && !focus && !instant) {
          manualTween = gsap.to(proxy, {
            progress, duration: 0.48, ease: 'power2.inOut', onUpdate: setProgress,
            onComplete: () => { manualTween = undefined; },
          });
        } else {
          proxy.progress = progress;
          setProgress();
        }
      }
    }
    paint(director.state);
    updateChapter();
    if (focus) (view ? destination : destination.querySelector('h1, h2'))?.focus({ preventScroll: true });
  }

  function refresh() {
    if (refreshFrame) return;
    refreshFrame = requestAnimationFrame(() => {
      refreshFrame = 0;
      if (!mounted) return;
      measure();
      const trigger = scrollTween?.scrollTrigger;
      if (trigger) {
        trigger.refresh();
        trigger.update();
        scrollTween.progress(trigger.progress);
      }
      updateChapter();
    });
  }
  function onScroll() {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      updateChapter();
    });
  }

  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(refresh) : null;
  for (const element of [page, header, navigation, runway, panel]) if (element) resize?.observe(element);
  window.addEventListener('resize', refresh, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', syncGate);
  document.fonts?.ready.then(() => { if (mounted) refresh(); });
  paint(director.state);
  updateChapter();

  return {
    seek,
    chapter: () => currentChapter,
    destroy() {
      mounted = false;
      cancelAnimationFrame(refreshFrame);
      cancelAnimationFrame(scrollFrame);
      resize?.disconnect();
      off();
      window.removeEventListener('resize', refresh);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', syncGate);
      manualTween?.kill();
      context.revert();
      director.set({ active: false });
      for (const [key, value] of originalStyles) value ? page.style.setProperty(key, value) : page.style.removeProperty(key);
      for (const { node, opacity, transform, visibility, hidden } of originalBeats) {
        node.style.opacity = opacity;
        node.style.transform = transform;
        node.style.visibility = visibility;
        if (hidden === null) node.removeAttribute('aria-hidden'); else node.setAttribute('aria-hidden', hidden);
      }
      if (line) line.style.transform = originalLine;
      if (originalView === undefined) delete page.dataset.studyView; else page.dataset.studyView = originalView;
    },
  };
}
