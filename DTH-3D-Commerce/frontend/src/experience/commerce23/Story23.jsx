import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../shop/useStore';
import { MODE } from '../../shop/api';
import { visitStory } from '../journey/journey.logic.mjs';
import { useStartupWebGL } from '../loader/StartupRenderContext.jsx';
import { hasWebGL, useExperiencePolicy } from '../interaction/useExperiencePolicy';
import { useSceneInputGate } from '../interaction/useSceneInputGate';
import useIntroCover from '../journey/useIntroCover';
import { createStoryDirector22S, productLink22S, selectStoryProduct22S } from '../story22s/story22s.logic.mjs';
import { useStoryMotion22S } from '../story22s/useStoryMotion22S.js';
import StoryPhoto22S from '../story22s/StoryPhoto22S.jsx';
import '../story22s/story22s.css';
import './story-cinematic242.css';

const StudyScene22S = lazy(() => import('../story22s/StoryStudyScene22S.jsx'));
const CHAPTERS = Object.freeze([
  ['opening', 'The ride', 's22-opening'], ['riders', 'The crew', 's22-riders'], ['craft', 'The form', 's22-form'],
  ['detail', 'The detail', 's22-detail'], ['closing', 'Your next', 's22-closing'],
]);
const SCENE_LABELS = { loading: 'Preparing 3D', ready: 'Live 3D', error: '3D unavailable', unavailable: '3D unavailable' };

function ChapterMark({ number, children }) {
  return <p className="s242-mark"><span aria-hidden="true">{number}</span>{children}</p>;
}

export default function Story23() {
  const store = useStore(), policy = useExperiencePolicy(), covered = useIntroCover();
  const root = useRef(null), study = useRef(null), stage = useRef(null), nav = useRef(null);
  const director = useMemo(createStoryDirector22S, []);
  const [chapter, setChapter] = useState('opening');
  const [studyView, setStudyView] = useState('craft');
  const [nearStudy, setNearStudy] = useState(false);
  const [photoMode, setPhotoMode] = useState('together');
  const [sceneStatus, setSceneStatus] = useState(null);
  const product = useMemo(() => selectStoryProduct22S(store.data?.products), [store.data?.products]);
  const modelKey = product ? `${product.id}:${product.modelUrl}` : '';
  const { allow3D, capable } = useStartupWebGL(hasWebGL);
  const motion = !policy.reduced && !policy.saveData && !covered;
  useSceneInputGate(director);
  const seek = useStoryMotion22S({ root, study, stage, nav, director, enabled: motion, compact: policy.compact, cinematic: true,
    onChapter: setChapter, onStudyView: setStudyView });
  const enter = useCallback(() => { if (store.user?.id) visitStory(MODE, store.user.id); }, [store.user?.id]);
  const onSceneStatus = useCallback(phase => {
    setSceneStatus(previous => previous?.key === modelKey && previous.phase === phase ? previous : { key: modelKey, phase });
  }, [modelKey]);
  const phase = product ? (sceneStatus?.key === modelKey ? sceneStatus.phase : 'loading') : store.loading ? 'loading' : 'unavailable';

  useEffect(() => { enter(); }, [enter]);
  useEffect(() => {
    const previous = document.title;
    document.title = 'Story — DTH';
    return () => { document.title = previous; };
  }, []);
  useEffect(() => {
    const region = study.current;
    if (!region) return undefined;
    if (typeof IntersectionObserver !== 'function') { setNearStudy(true); return undefined; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setNearStudy(true); observer.disconnect(); }
    }, { rootMargin: '600px 0px' });
    observer.observe(region);
    return () => observer.disconnect();
  }, []);

  function chapterLink(key, event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    seek.current(key, { history: true, focus: true });
  }

  return (
    <article ref={root} className="dth-story22s story-cinematic242" data-story-version="24.2" data-compact={policy.compact}
      data-motion={motion ? 'on' : 'off'} aria-label="DTH Story">
      {/* Optional typography loads after the route, so its failure cannot reject the lazy Story chunk. */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap" />
      <nav ref={nav} className="s22-chapter-nav s242-nav" aria-label="Story chapters">
        <div className="s242-nav-inner">
          <span className="s242-nav-title">Ride Journal</span>
          <div className="s242-nav-links">
            {CHAPTERS.map(([key, label, id]) => <a key={key} href={`#${id}`} onClick={event => chapterLink(key, event)}
              aria-current={chapter === key ? 'step' : undefined}>{label}</a>)}
          </div>
          <Link className="s242-nav-skip" to="/shop" onClick={enter}>Skip story</Link>
        </div>
      </nav>

      <section id="s22-opening" className="s242-shell s242-opening" aria-labelledby="s22-title">
        <div className="s242-opening-copy">
          <ChapterMark number="01">The ride</ChapterMark>
          <h1 id="s22-title" tabIndex={-1}>Built around<br />the ride.</h1>
          <p className="s242-lede">A parts studio for Yamaha NVX, from the street to the smallest detail.</p>
          <div className="s242-actions">
            <a className="s242-action" href="#s22-riders" onClick={event => chapterLink('riders', event)}><span>Explore the story</span></a>
            <Link className="s242-text-action" to="/shop?mode=build" onClick={enter}>Build your NVX</Link>
          </div>
        </div>
        <figure className="s242-opening-figure">
          <div className="s242-opening-frame"><StoryPhoto22S name="lineup" eager sizes="(max-width: 760px) 100vw, (max-width: 1800px) 55vw, 1000px" /></div>
          <figcaption><span>Yamaha NVX lineup</span><span>Street photography</span></figcaption>
        </figure>
      </section>

      <section id="s22-riders" className="s242-crew" aria-labelledby="s22-riders-title">
        <div className="s242-shell">
          <header className="s242-crew-head">
            <div><ChapterMark number="02">The crew</ChapterMark><h2 id="s22-riders-title" tabIndex={-1}>Different setups.<br />Same street.</h2></div>
            <p className="s242-lede">Side by side, each NVX shows a different take on the same ride.</p>
          </header>
          <figure className="s242-crew-figure" data-crop={photoMode}>
            <div className="s242-crew-frame" id="s242-crew-frame"><StoryPhoto22S name="crew" sizes="(min-width: 1900px) 1720px, 100vw" /></div>
            <figcaption>
              <span>The crew, parked together.</span>
              <div className="s242-segment" role="group" aria-label="Photo composition">
                <button type="button" onClick={() => setPhotoMode('together')} aria-controls="s242-crew-frame" aria-pressed={photoMode === 'together'}>Full frame</button>
                <button type="button" onClick={() => setPhotoMode('closer')} aria-controls="s242-crew-frame" aria-pressed={photoMode === 'closer'}>Closer crop</button>
              </div>
            </figcaption>
          </figure>
        </div>
      </section>

      <section id="s22-study" ref={study} className="s22-study s242-study" aria-label="Product form and detail">
        <div ref={stage} className="s22-study-stage s242-study-stage">
          <div className="s242-shell s242-study-frame">
            <div className="s242-study-beats">
              <div className="s242-beat" data-beat="form">
                <ChapterMark number="03">The form</ChapterMark>
                <h2 id="s22-form" tabIndex={-1} data-s22-form>Shape in focus.</h2>
                <p className="s242-lede">See the overall profile and how the surfaces catch the light.</p>
              </div>
              <div className="s242-beat" data-beat="detail" aria-hidden="true">
                <ChapterMark number="04">The detail</ChapterMark>
                <h2 id="s22-detail" tabIndex={-1} data-s22-detail>A closer look.</h2>
                <p className="s242-lede">Move closer to the same model to study its edges and finish.</p>
              </div>
            </div>
            <div className="s242-stage">
              <div className="s242-stage-meta"><span>Parts study</span><span data-phase={phase}>{SCENE_LABELS[phase]}</span></div>
              <div className="s22-study-visual s242-stage-visual">
                <div className="s22-study-shadow" aria-hidden="true" />
                {product ? nearStudy ? <Suspense fallback={<div className="s22-model-status" role="status">Preparing 3D…</div>}>
                  <StudyScene22S key={modelKey} product={product} director={director} compact={policy.compact}
                    allowed={allow3D} capable={capable} cinematic onStatus={onSceneStatus} />
                </Suspense> : <div className="s22-model-status" role="status">Preparing 3D…</div>
                  : <div className="s22-model-status">
                    <p role="status">{store.loading ? 'Loading parts…' : store.error ? 'The parts catalog is unavailable.' : 'No published 3D part is available.'}</p>
                    {!store.loading && store.error && <div className="s242-segment"><button type="button" onClick={store.refresh}>Reload catalog</button></div>}
                  </div>}
              </div>
              <div className="s242-stage-foot"><span>Illustrative model</span><span aria-hidden="true">{studyView === 'detail' ? '04 / Detail' : '03 / Overview'}</span></div>
              <div className="s242-progress" aria-hidden="true"><i data-s22-study-progress /></div>
            </div>
            <div className="s242-study-product">
              {product && <div><h3>{product.name}</h3>{product.finish && <p>{product.finish}</p>}</div>}
              <div className="s242-segment" role="group" aria-label="Product camera positions">
                <button type="button" disabled={phase !== 'ready'} onClick={() => seek.current('craft', { history: true, focus: false })}
                  aria-pressed={studyView === 'craft'}>Overview</button>
                <button type="button" disabled={phase !== 'ready'} onClick={() => seek.current('detail', { history: true, focus: false })}
                  aria-pressed={studyView === 'detail'}>Detail</button>
              </div>
              <Link className="s242-action" to={product ? productLink22S(product) : '/shop'} onClick={enter}>
                <span>{product ? 'View product' : 'Explore parts'}</span>
              </Link>
              <p className="s242-disclosure">Check compatibility before choosing a part.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="s22-closing" className="s242-closing" aria-labelledby="s22-closing-title">
        <div className="s242-shell s242-closing-inner">
          <div>
            <ChapterMark number="05">Your next</ChapterMark>
            <h2 id="s22-closing-title" tabIndex={-1}>Make it yours.</h2>
            <p className="s242-lede">Start with your NVX, or explore the parts one by one.</p>
          </div>
          <div className="s242-actions">
            <Link className="s242-action s242-action-light" to="/shop?mode=build" onClick={enter}><span>Build your NVX</span></Link>
            <Link className="s242-text-action" to="/shop?mode=shop&view=story" onClick={enter}>Explore parts</Link>
          </div>
        </div>
      </section>
    </article>
  );
}
