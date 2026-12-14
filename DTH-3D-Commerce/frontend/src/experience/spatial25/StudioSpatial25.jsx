import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigationType, useOutletContext } from 'react-router-dom';
import { useStore } from '../../shop/useStore.jsx';
import { fitment } from '../../../../shared/domain.mjs';
import { CATEGORIES, categoryLabel } from '../../../../shared/categories.mjs';
import { useStartupAllowed } from '../loader/StartupRenderContext.jsx';
import { useExperiencePolicy } from '../interaction/useExperiencePolicy.js';
import useIntroCover from '../journey/useIntroCover.js';
import { createSignal22H2, href22H2 } from '../studio22h2/studio22h2.logic.mjs';
import { galleryPrice } from '../galleryDemo24/gallery-demo.logic.mjs';
import { useGalleryInput24, useGalleryModal24 } from '../gallery24/useGalleryModal24.js';
import { spatialCatalog25, spatialSelection25 } from './spatial25.logic.mjs';
import { bundledStill25 } from './static-previews25.mjs';
import StatementIntro25 from './StatementIntro25.jsx';
import { sampleStatementIntro25 } from './statement-intro25.logic.mjs';
import useGalleryScroll25 from './useGalleryScroll25.js';
import useShowroomCarousel25 from './useShowroomCarousel25.js';
import ShowroomCarousel25 from './ShowroomCarousel25.jsx';
import { rememberStudioReturn25, resolveStudioReturn25 } from './studioReturn25.logic.mjs';
import './spatial25.css';
import './gallery-motion25.css';
import './showroom-integration25.css';
const SpatialStage25 = lazy(() => import('../studio25Preview/SpatialStage25.jsx'));

function Icon25({ name }) {
  const paths = { plus: 'M12 4v16M4 12h16', minus: 'M4 12h16', close: 'm5 5 14 14M19 5 5 19', pause: 'M8 5v14M16 5v14', play: 'm8 5 11 7-11 7Z', inspect: 'm12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5M12 12v10', expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.plus}/></svg>;
}
function StillFrame25({ src, pending = false, eager = false }) {
  const [failedSrc, setFailedSrc] = useState('');
  if (src && src !== failedSrc) return <img src={src} alt="" width="352" height="352" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable="false" onError={() => setFailedSrc(src)}/>;
  return <span className="dsp25-still-placeholder"><Icon25 name="inspect"/><span>{pending ? 'Preparing 3D preview…' : '3D preview unavailable'}</span></span>;
}

/** Live Studio presentation. StoreProvider, published experience and original model validators own facts. */
export default function StudioSpatial25({ config, version = 0, binding }) {
  const store = useStore(), outlet = useOutletContext(), policy = useExperiencePolicy();
  const startup = useStartupAllowed(), covered = useIntroCover(), allowed = startup && !covered, reduced = policy.reduced;
  const root = useRef(null), hero = useRef(null), canvasHost = useRef(null), sceneApi = useRef(null);
  const dialog = useRef(null), dialogTrigger = useRef(null), revealSelection = useRef(false);
  const collectionAtEnd = useRef(false), collectionFocusPending = useRef(false);
  const slot = useRef(null), expandedDialog = useRef(null), expandButton = useRef(null), closeExpanded = useRef(null), expandedMode = useRef(false), restoreExpandFocus = useRef(false);
  const runway = useRef(null), statement = useRef(null);
  const signal = useMemo(createSignal22H2, []);
  const [status, setStatus] = useState({ phase: 'loading', displayProductId: '' });
  const [inspect, setInspect] = useState(false), [active, setActive] = useState(true), [sceneStarted, setSceneStarted] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false), [expanded, setExpanded] = useState(false), [filter, setFilter] = useState('all'), [search, setSearch] = useState('');
  expandedMode.current = expanded;
  // Exclude the active gallery dialog from the external gate; collectionOpen still blocks its scene.
  const ownDialog = useMemo(() => ({ get current() { return expandedMode.current ? expandedDialog.current : dialog.current; } }), []);
  const externalBlocked = useGalleryInput24(signal, ownDialog);
  const portalHost = useGalleryModal24(expanded, setExpanded, slot, expandedDialog, closeExpanded, expandButton);
  const products = useMemo(() => spatialCatalog25(store.data?.products, binding), [store.data?.products, binding]);
  const location = useLocation(), navigationType = useNavigationType();
  const returnScope = JSON.stringify([store.user?.id || '', store.getIdentityEpoch(), store.vehicleId || '']);
  const [initialReturn] = useState(() => ({scope:returnScope,context:resolveStudioReturn25({scope:returnScope,
    entryKey:location.key,navigationType,fromStudio:location.state?.fromStudio===true,
    fromProductHref:location.state?.fromStudioProductHref,productIds:products.map(product=>product.id)})}));
  const returnContext = initialReturn.scope===returnScope ? initialReturn.context : null;
  const scroll = useGalleryScroll25(root, runway, reduced, {
    statement, suspended: !allowed || externalBlocked || collectionOpen || expanded || inspect, restoreEnd:!!returnContext,
  });
  // Preserve the existing catalogue selection; the statement has no asset dependency.
  const studioDefault = spatialSelection25(products, '', products.some(product => product.id === 'ohlins') ? 'ohlins' : config?.productId);
  const carouselProducts = useMemo(() => {
    const index = products.findIndex(product => product.id === studioDefault?.id);
    return index > 0 ? [...products.slice(index), ...products.slice(0, index)] : products;
  }, [products, studioDefault?.id]);
  const carousel = useShowroomCarousel25(carouselProducts, root, {
    enabled: allowed && scroll.interactive, active,
    blocked: externalBlocked || collectionOpen || expanded || inspect,
    ready: status.phase === 'ready', reduced, saveData: policy.saveData, owner: store.user?.id || 'guest',
    initialProductId:returnContext?.productId,initialAutoplay:returnContext?.autoplay,
  });
  const selected = carouselProducts[carousel.index] || studioDefault;
  const intro = useMemo(() => ({ progress: scroll.progress, sample: sampleStatementIntro25 }), [scroll.progress]);
  const showroom = useMemo(() => ({ products: carouselProducts, progress: carousel.progress, committedId: selected?.id || '' }), [carouselProducts, carousel.progress, selected?.id]);
  const displayed = selected;
  const blocked = externalBlocked || collectionOpen, ready = status.phase === 'ready' && status.displayProductId === displayed?.id, moving = carousel.moving;
  const currentError = status.phase === 'error' && (status.productId === displayed?.id || status.displayProductId === displayed?.id);
  const stillSrc = bundledStill25;
  const canInspect = !!displayed && ready && !moving && allowed && active && !blocked && scroll.interactive;
  const price = galleryPrice(displayed), href = href22H2(displayed), vehicle = store.data?.vehicles?.find(item => item.id === store.vehicleId);
  const match = displayed ? fitment(displayed, store.vehicleId, store.data?.vehicles || []) : null;
  const specs = Object.entries(displayed?.specs || {}).filter(([key, value]) => key && (typeof value === 'string' || typeof value === 'number' && Number.isFinite(value))).slice(0, 2);
  const filtered = products.filter(product => (filter === 'all' || product.category === filter) && `${product.name} ${product.finish || ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const owner = JSON.stringify([store.user?.id || '', store.vehicleId || '']);

  useLayoutEffect(() => {
    const html = document.documentElement, previous = html.getAttribute('data-studio-spatial25');
    html.setAttribute('data-studio-spatial25', 'true');
    return () => { previous === null ? html.removeAttribute('data-studio-spatial25') : html.setAttribute('data-studio-spatial25', previous); };
  }, []);
  useEffect(() => { if (allowed && scroll.studioVisible) setSceneStarted(true); }, [allowed, scroll.studioVisible]);
  useEffect(() => {
    if (!scroll.interactive) setInspect(false);
  }, [scroll.interactive]);
  useEffect(() => {
    let live = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (live && entry?.target === hero.current && entry.target.isConnected) setActive(entry.isIntersecting);
    }, { threshold: .01 });
    if (hero.current) observer.observe(hero.current);
    return () => { live = false; observer.disconnect(); };
  }, [portalHost, expanded, collectionOpen]);
  useEffect(() => { restoreExpandFocus.current = false; setCollectionOpen(false); setExpanded(false); setInspect(false); sceneApi.current?.reset(); }, [owner]);
  useEffect(() => {
    if (!restoreExpandFocus.current || expanded || !canInspect) return;
    restoreExpandFocus.current = false;
    if (document.activeElement === document.body || document.activeElement === expandedDialog.current) {
      const target = expandButton.current || hero.current?.querySelector('[data-carousel-action="inspect"]');
      target?.focus({ preventScroll: true });
    }
  }, [expanded, canInspect]);
  useEffect(() => {
    if (!expanded || !canInspect || inspect) return;
    setInspect(true); sceneApi.current?.setInspect(true);
  }, [expanded, canInspect, inspect]);
  const report = useCallback(value => { setStatus(value); if (value.phase === 'transition' || value.phase === 'error') setInspect(false); }, []);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!collectionOpen || !el) return;
    if (!el.open) el.showModal();
    return () => {
      if (el.open) el.close();
      collectionFocusPending.current = true;
      // Native dialog autofocus/scroll restoration can move the document back
      // into the pinned tail. Preserve the exact endpoint from which it opened.
      queueMicrotask(() => {
        if (!root.current?.isConnected || !collectionAtEnd.current || !runway.current) return;
        const { galleryStart, galleryDistance } = runway.current.dataset;
        const end = Number(galleryStart) + Number(galleryDistance);
        if (galleryStart !== undefined && galleryDistance !== undefined && Number.isFinite(end)) window.scrollTo({ top: Math.ceil(end), behavior: 'instant' });
      });
    };
  }, [collectionOpen]);
  useLayoutEffect(() => {
    if (collectionOpen || !collectionFocusPending.current || !scroll.interactive) return;
    collectionFocusPending.current = false;
    if (dialogTrigger.current?.isConnected) dialogTrigger.current.focus({ preventScroll: true });
  }, [collectionOpen, scroll.interactive]);
  const modalOpen = collectionOpen || expanded;
  useLayoutEffect(() => {
    if (!modalOpen && !inspect) return;
    const html = document.documentElement, body = document.body;
    const previous = html.style.overflow, previousBody = body.style.overflow;
    // Expanded mode's shared portal owns its body lock. Inline Inspect keeps
    // body overflow visible so it remains a viewport-sticky ancestor; the root
    // scrollport lock and saved position isolate its wheel input instead.
    const ownsBody = collectionOpen && !expanded;
    html.style.overflow = 'hidden';
    if (ownsBody) body.style.overflow = 'hidden';
    const track = runway.current;
    const savedY = track ? Math.round(Number(track.dataset.galleryStart) + scroll.progress.raw * Number(track.dataset.galleryDistance)) : window.scrollY;
    const preserve = () => { if (Number.isFinite(savedY) && window.scrollY !== savedY) window.scrollTo({ top: savedY, behavior: 'instant' }); };
    window.addEventListener('scroll', preserve, { passive: true }); preserve();
    return () => {
      window.removeEventListener('scroll', preserve);
      html.style.overflow = previous;
      if (ownsBody) body.style.overflow = previousBody;
    };
  }, [modalOpen, inspect, expanded, scroll.progress]);
  useEffect(() => {
    if (collectionOpen || !revealSelection.current) return;
    revealSelection.current = false;
    if (runway.current) {
      const track = runway.current; window.scrollTo({ top: Math.ceil(Number(track.dataset.galleryStart) + Number(track.dataset.galleryDistance)), behavior: reduced ? 'instant' : 'smooth' });
    }
  }, [selected?.id, collectionOpen, reduced]);

  function select(product) {
    if (!allowed || externalBlocked) return;
    restoreExpandFocus.current = false;
    if (product.id !== selected?.id) { carousel.select(product.id); setInspect(false); revealSelection.current = true; }
    setCollectionOpen(false);
  }
  function toggleInspect() { if (!canInspect) return; carousel.interact(); const next = !inspect; setInspect(next); sceneApi.current?.setInspect(next); }
  function reset() { restoreExpandFocus.current = true; setInspect(false); sceneApi.current?.reset(); }
  function endExpanded() { restoreExpandFocus.current = true; setExpanded(false); reset(); }
  function enterStudio() {
    const track = runway.current;
    if (!track) return;
    const end = Number(track.dataset.galleryStart) + Number(track.dataset.galleryDistance);
    if (Number.isFinite(end)) window.scrollTo({ top: Math.ceil(end), behavior: reduced ? 'instant' : 'smooth' });
  }
  function preserveShowroomFocus() {
    if (!scroll.interactive || expanded || blocked || !allowed) return;
    // Native focus scrolling can align an absolute child to the beginning of
    // its long sticky runway. Retain the completed scene only while focus stays
    // inside it; Tab leaving the scene and all wheel/page scrolling stay native.
    queueMicrotask(() => {
      const focused = document.activeElement, track = runway.current;
      if (!root.current?.isConnected || !hero.current?.contains(focused) || focused?.closest('dialog[open]') || !track) return;
      const end = Number(track.dataset.galleryStart) + Number(track.dataset.galleryDistance);
      if (Number.isFinite(end) && window.scrollY < Math.ceil(end)) window.scrollTo({ top: Math.ceil(end), behavior: 'instant' });
    });
  }
  const statusText = !selected ? 'No published 3D parts are available.' : !allowed ? 'Preparing the studio…' : status.phase === 'error' ? status.message || 'The original model could not load. Try again.' : blocked ? '3D paused' : status.phase === 'loading' ? `Opening ${selected.name}…` : moving ? `Moving to ${selected.name}…` : ready ? 'Original 3D model' : 'Opening the collection…';

  return <div className="dsp25" data-studio="spatial25" data-live="true" data-showroom="true" data-statement-intro="true" data-terminal-studio="true" data-gallery-enabled="true" data-gallery-complete={scroll.complete} data-gallery-interactive={scroll.interactive} data-experience-version={version} data-phase={products.length ? status.phase : 'empty'} data-active={active} data-allowed={allowed} data-blocked={blocked} ref={root}>
    <button className="dsp25-skip" type="button" onClick={enterStudio}>Skip to Studio</button>
    <div ref={runway} className="dsp25-motion-runway" data-reduced={reduced}>
      <div className="dsp25-motion-pin">
        <div ref={slot} className="dsp25-stage-slot"/>
      </div>
    </div>
    <dialog ref={expandedDialog} className="dsp25-expanded-shell" aria-label="Expanded 3D product inspection" onCancel={event => { event.preventDefault(); endExpanded(); }}/>
    {createPortal(<section className="dsp25-hero" ref={hero} aria-label="Spatial product gallery" data-transition={moving} data-expanded={expanded} data-inspect={inspect}
      onKeyDownCapture={event => { if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) preserveShowroomFocus(); if (event.key === 'Escape') { if (expanded) { event.preventDefault(); event.stopPropagation(); endExpanded(); } else if (inspect) { event.preventDefault(); reset(); } } }}>
      <div className="dsp25-stage-halo" aria-hidden="true"/>
      <div className="dsp25-canvas" ref={canvasHost}>
        <Suspense fallback={<p className="dsp25-scene-message">Opening the 3D studio…</p>}>
          {!!products.length && sceneStarted && <SpatialStage25 key={store.user?.id || 'guest'} products={products} selectedId={selected?.id || ''} active={active && allowed && scroll.studioVisible} reduced={reduced} orbitDisabled={policy.saveData} blocked={blocked} onStatus={report} apiRef={sceneApi} intro={intro} showroom={showroom}/>}
        </Suspense>
      </div>
      <StatementIntro25 ref={statement}/>
      <p className="dsp25-motion-hint" aria-hidden="true">Scroll to explore</p>
      <ShowroomCarousel25 product={displayed} products={carouselProducts} price={price} href={href} vehicle={vehicle} fitment={match} specs={specs}
        selectedIndex={carousel.index} moving={moving} busy={!!displayed && status.phase === 'loading'} ready={ready}
        inspect={inspect} autoplay={carousel.autoplay} pauseReason={carousel.pauseReason} reduced={reduced || policy.saveData}
        announcement={carousel.announcement} visible={allowed && !blocked && !expanded && scroll.interactive}
        onPrev={inspect ? undefined : carousel.previous} onNext={inspect ? undefined : carousel.next} onToggleAutoplay={carousel.toggle}
        onInspect={toggleInspect} onVehicle={outlet?.chooseVehicle} onUserInteract={carousel.interact}
        onViewProduct={event=>{
          if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!displayed||moving)return;
          rememberStudioReturn25({scope:returnScope,entryKey:location.key,productId:displayed.id,autoplay:false,href});
        }}
        onOpenCollection={event => { carousel.interact(); collectionAtEnd.current = scroll.complete; dialogTrigger.current = event.currentTarget; setCollectionOpen(true); }}/>
      <div className="dsp25-showroom-drag" data-carousel-drag aria-hidden="true"
        data-enabled={allowed && !blocked && !inspect && !expanded && scroll.interactive} {...carousel.dragHandlers}/>
      {expanded ? <div className="dsp25-expanded-top"><span>{displayed?.name}</span><strong>{price || 'Price unavailable'}{price && <small>{displayed?.demoOnly ? 'Demo price' : 'Catalog price'}</small>}</strong><button type="button" ref={closeExpanded} onClick={endExpanded}><Icon25 name="close"/>Close expanded view</button></div> : inspect && <button className="dsp25-expand" type="button" ref={expandButton} disabled={!canInspect} aria-label="Expand 3D view" onClick={() => setExpanded(true)}><Icon25 name="expand"/><span>Expand</span></button>}
      {inspect && <div className="dsp25-tools" role="group" aria-label="3D viewing controls">
        <button type="button" disabled={!canInspect} onClick={() => sceneApi.current?.orbit(-Math.PI / 8)}>Rotate left</button><button type="button" disabled={!canInspect} onClick={() => sceneApi.current?.orbit(Math.PI / 8)}>Rotate right</button>
        <button type="button" disabled={!canInspect} aria-label="Zoom out" onClick={() => sceneApi.current?.zoom(1.12)}><Icon25 name="minus"/></button><button type="button" disabled={!canInspect} aria-label="Zoom in" onClick={() => sceneApi.current?.zoom(.89)}><Icon25 name="plus"/></button><button type="button" disabled={!canInspect} onClick={reset}>Reset</button>
      </div>}
      {scroll.studioVisible && currentError && !moving && <p className="dsp25-showroom-error" role="alert">{statusText}<button type="button" disabled={!allowed || blocked} onClick={() => sceneApi.current?.retry()}>Retry model</button></p>}
    </section>, portalHost)}
    <dialog ref={dialog} className="dsp25-dialog" aria-labelledby="dsp25-live-collection-title" onCancel={event => { event.preventDefault(); setCollectionOpen(false); }} onClose={event => { if (!event.currentTarget.open) setCollectionOpen(false); }}>
      <header className="dsp25-dialog-header"><div><span>The collection</span><h2 id="dsp25-live-collection-title">Find your next part.</h2></div><button type="button" aria-label="Close collection" onClick={() => setCollectionOpen(false)}><Icon25 name="close"/></button></header>
      <div className="dsp25-collection-tools"><label>Category<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All parts ({products.length})</option>{CATEGORIES.map(id => <option key={id} value={id}>{categoryLabel(id)} ({products.filter(product => product.category === id).length})</option>)}</select></label><label>Search parts<input type="search" name="studio-product-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Product name…" maxLength="120" autoComplete="off"/></label></div>
      <div className="dsp25-collection-grid">{filtered.map(product => {
        const src = stillSrc(product);
        return <button type="button" key={product.id} className="dsp25-collection-product" aria-pressed={selected?.id === product.id} onClick={() => select(product)}><span className="dsp25-dialog-still" aria-hidden="true"><StillFrame25 src={src}/></span><span><small>{categoryLabel(product.category)}</small><strong>{product.name}</strong><span>{galleryPrice(product) || 'Price unavailable'}</span></span></button>;
      })}</div>
      {!filtered.length && <div className="dsp25-empty"><h3>No parts here yet.</h3><p>Try another category or clear your search.</p><button type="button" onClick={() => { setFilter('all'); setSearch(''); }}>View all parts</button></div>}
    </dialog>
  </div>;
}
