import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import AppLoaderGate from '../loader/AppLoaderGate';
import { useStartupCovered } from '../loader/StartupRenderContext';
import { useAppReadiness } from '../loader/useAppReadiness';
import StatementIntro25 from '../spatial25/StatementIntro25';
import StudioColorWash25 from '../spatial25/StudioColorWash25';
import { WelcomeAuthPreviewContent } from '../welcomeAuthPreview/WelcomeAuthPreview';
import { currentUser } from '../../shop/api';
import { ProductDetails, DirectionIcon } from '../studioIndustrialPreview/StudioIndustrialPreview';
import { INDUSTRIAL_CATEGORIES, industrialSelection, stepIndustrialProduct, acceptsIndustrialStatus } from '../studioIndustrialPreview/industrial.logic.mjs';
import EntryProductStage from './EntryProductStage';
import usePublicStudioCatalog from './usePublicStudioCatalog';
import useStudioEntryProgress from './useStudioEntryProgress';
import { STUDIO_ENTRY_GREETING_LINES, sampleStudioEntry } from './studioEntry.logic.mjs';
import './studio-entry-preview.css';

const CONTEXT_KEY = 'dthStudioEntryPreview';
const id = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 100 ? value : '';
function readContext() {
  const value = history.state?.[CONTEXT_KEY];
  return value && Number.isFinite(value.progress) ? { progress: Math.max(0, Math.min(1, value.progress)), productId: id(value.productId), category: id(value.category) } : null;
}
function useReduced() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => { const media = matchMedia('(prefers-reduced-motion: reduce)'), change = () => setReduced(media.matches); media.addEventListener('change', change); return () => media.removeEventListener('change', change); }, []);
  return reduced;
}

function Entry() {
  const params = new URLSearchParams(location.search), snapshot = params.get('catalog') === 'snapshot';
  const initialContext = useRef(readContext()), requested = useRef(id(params.get('product')));
  const initialProgress = useRef(initialContext.current?.progress ?? (params.get('view') === 'auth' ? 1 : 0));
  const initialized = useRef(false), rootRef = useRef(null), scrollRef = useRef(null), greetingRef = useRef(null), stageApi = useRef(null);
  const latestSample = useRef(sampleStudioEntry(initialProgress.current));
  const [retry, setRetry] = useState(0), [category, setCategory] = useState(initialContext.current?.category || 'suspension');
  const [selectedId, setSelectedId] = useState(initialContext.current?.productId || requested.current || 'ohlins');
  const [authOpen, setAuthOpen] = useState(params.get('view') === 'auth'), [detailsOpen, setDetailsOpen] = useState(false);
  const [session, setSession] = useState(null), [stageStatus, setStageStatus] = useState(null), [hidden, setHidden] = useState(document.hidden);
  const reduced = useReduced(), covered = useStartupCovered(), catalog = usePublicStudioCatalog(snapshot, retry);
  const opener = useRef(null), authOpener = useRef(null);
  const previousAuthOpen = useRef(authOpen), categoryRef = useRef(category); categoryRef.current = category;
  // A product URL chooses its first display. A later history/reload restoration
  // keeps the visitor's subsequent selection and position, including reversal.
  const requestedProduct = !initialized.current && !initialContext.current
    && catalog.products.find(product => product.id === requested.current || product.slug === requested.current);
  const effectiveCategory = requestedProduct?.category || category;
  const selection = industrialSelection(catalog.products, effectiveCategory, requestedProduct?.id || selectedId);
  const { product, list, index } = selection;
  const productRef = useRef(product); productRef.current = product;
  useAppReadiness(catalog.phase === 'loading', catalog.phase === 'error');

  const remember = useCallback(() => {
    const context = { progress: latestSample.current.progress, productId: productRef.current?.id || '', category: categoryRef.current };
    history.replaceState({ ...history.state, [CONTEXT_KEY]: context }, '');
    return context;
  }, []);
  const paint = useCallback(sample => {
    latestSample.current = sample;
    greetingRef.current?.apply(sample.statement);
    stageApi.current?.setEntryProgress(sample.entry);
    const root = rootRef.current;
    if (!root) return;
    root.style.setProperty('--se-scene', String(sample.scene));
    root.style.setProperty('--se-room-depth', String(sample.backdrop));
    root.style.setProperty('--se-title', String(sample.content.title));
    root.style.setProperty('--se-product', String(sample.content.product));
    root.style.setProperty('--se-controls', String(sample.content.controls));
    // Store at rest, not on every animation frame. pagehide alone is too late
    // for some browsers' reload history snapshots, especially after reversal.
    if (initialized.current && sample.moving === false) remember();
  }, [remember]);
  const director = useStudioEntryProgress({ rootRef, scrollRef, reduced, covered, paused: authOpen || detailsOpen,
    initialProgress: initialProgress.current, onProgress: paint });
  const reportStage = useCallback(status => { if (acceptsIndustrialStatus(productRef.current?.id, status)) setStageStatus(status); }, []);
  const connectStage = useCallback(api => { stageApi.current = api; api?.setEntryProgress(latestSample.current.entry); }, []);

  useEffect(() => {
    if (catalog.phase !== 'ready' || initialized.current) return;
    initialized.current = true;
    if (requestedProduct) {
      setCategory(requestedProduct.category); setSelectedId(requestedProduct.id);
      director.seekProgress(1, { immediate: true });
    }
    // Native progress was seeded once at mount. Catalog retries and slow
    // responses must never rewind a visitor who has already moved past intro.
  }, [catalog.phase, requestedProduct, director.seekProgress]);
  useLayoutEffect(() => {
    if (previousAuthOpen.current && !authOpen) authOpener.current?.focus({ preventScroll: true });
    previousAuthOpen.current = authOpen;
  }, [authOpen]);
  useEffect(() => {
    let alive = true; currentUser().then(user => { if (alive) setSession(user); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    const pageHide = () => remember();
    const pop = () => {
      setAuthOpen(new URLSearchParams(location.search).get('view') === 'auth');
      const context = readContext();
      if (context) { setCategory(context.category || 'suspension'); setSelectedId(context.productId); director.seekProgress(context.progress, { immediate: true }); }
    };
    document.addEventListener('visibilitychange', visibility); window.addEventListener('pagehide', pageHide); window.addEventListener('popstate', pop);
    return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('pagehide', pageHide); window.removeEventListener('popstate', pop); };
  }, [remember, director.seekProgress]);
  useEffect(() => { if (director.complete) remember(); }, [director.complete, product?.id, remember]);

  function openAuth() {
    remember();
    const url = new URL(location.href); url.searchParams.set('view', 'auth');
    history.pushState({ ...history.state, studioPreviewAuth: true }, '', url);
    setAuthOpen(true);
  }
  function returnStudio(user) {
    if (user?.id) setSession(user);
    const url = new URL(location.href); url.searchParams.delete('view');
    history.replaceState({ ...history.state, studioPreviewAuth: false }, '', url);
    setAuthOpen(false);
  }
  const closeDetails = useCallback(() => setDetailsOpen(false), []);
  function selectCategory(next) { setCategory(next); setSelectedId(''); }
  const currentStatus = acceptsIndustrialStatus(product?.id, stageStatus) ? stageStatus : null;
  const enabled = director.interactive && !covered && !authOpen;
  return <>
    <div ref={rootRef} id="dth-content" tabIndex={-1} className={`se-root dsp25${authOpen ? ' se-auth-covered' : ''}`}
      data-testid="studio-entry-preview" data-auth-open={authOpen} data-public="true" aria-hidden={authOpen} inert={authOpen}>
      <StudioColorWash25 pageRoot={rootRef} enabled={!covered && !authOpen && !hidden} />
      <div className="se-room-shade" aria-hidden="true" />
      <header className="se-header">
        <a className="se-brand" href={location.pathname + (snapshot ? '?catalog=snapshot' : '')} onClick={remember}>DTH<span>Studio</span></a>
        <nav aria-label="Studio preview navigation"><span aria-current="page">Studio</span><a href="/shop" onClick={remember}>Shop</a><a href="/account" onClick={remember}>Account</a></nav>
        <div className="se-header-end"><span className="se-preview-label">Design preview</span>{session ? <a ref={authOpener} href="/account" onClick={remember}>My account</a>
          : <button ref={authOpener} type="button" onClick={openAuth}>Sign in</button>}</div>
      </header>
      <div ref={scrollRef} className="se-scroll" data-testid="studio-entry-scroll" tabIndex={0} aria-label="Studio introduction and products">
        <div className="se-track"><div className="se-viewport">
          <div className="se-greeting" data-testid="studio-entry-greeting">
            <StatementIntro25 ref={greetingRef} headingTag="h1" lines={STUDIO_ENTRY_GREETING_LINES} text={STUDIO_ENTRY_GREETING_LINES.join(' ')} />
            <p className="se-scroll-hint">Scroll to discover</p>
          </div>
          <section className="dth-industrial-preview se-showcase" data-testid="studio-entry-showcase" aria-label="Product collection" inert={!enabled}>
            <nav className="dth-industrial-categories se-categories" aria-label="Product categories" inert={!enabled}>
              {INDUSTRIAL_CATEGORIES.map(item => <button key={item.id} data-category={item.id} type="button" aria-pressed={item.id === effectiveCategory} onClick={() => selectCategory(item.id)} disabled={!enabled}>
                {item.label}<span>{catalog.phase === 'ready' ? catalog.products.filter(itemProduct => itemProduct.category === item.id).length : '–'}</span>
              </button>)}
            </nav>
            <div className="dth-industrial-showroom se-showroom">
              <div className="dth-industrial-copy se-copy">
                <h2 className="se-category-title">{INDUSTRIAL_CATEGORIES.find(item => item.id === effectiveCategory)?.label || 'Suspension'}</h2>
                {catalog.phase === 'loading' ? <div role="status" className="se-product-information"><h3>Opening the collection</h3><p>Loading public product information.</p></div>
                  : catalog.phase === 'error' ? <div role="alert" className="se-product-information"><h3>Collection unavailable</h3><p>{catalog.error}</p><button type="button" className="dth-industrial-primary" onClick={() => setRetry(value => value + 1)}>Retry catalog</button>{!snapshot && <a href="?catalog=snapshot">Open dated catalog snapshot</a>}</div>
                    : !product ? <div role="status" className="se-product-information"><h3>No products here yet.</h3><p>Choose another category.</p></div>
                      : <div className="se-product-information" key={product.id}><h3>{product.name}</h3><p>{product.description || 'Explore the model and published product details.'}</p>
                        <button ref={opener} type="button" className="dth-industrial-primary" disabled={!enabled} onClick={() => setDetailsOpen(true)}>View details<span aria-hidden="true">+</span></button></div>}
              </div>
              <div className="dth-industrial-model se-model"><EntryProductStage product={product} paused={authOpen || detailsOpen || hidden} reduced={reduced}
                onStatus={reportStage} onStageApi={connectStage} /></div>
            </div>
            <footer className="dth-industrial-footer se-footer" inert={!enabled}>
              <p className="dth-industrial-interaction-hint">Drag to rotate<span>Use the buttons to change products</span></p>
              <div className="dth-industrial-pagination" aria-label="Product navigation">
                <button type="button" className="dth-industrial-icon-button" aria-label="Previous product" disabled={!enabled || list.length < 2} onClick={() => setSelectedId(stepIndustrialProduct(list, product?.id, -1))}><DirectionIcon previous /></button>
                <span className="dth-industrial-counter"><strong>{String(index + 1).padStart(2, '0')}</strong><span>/</span>{String(list.length).padStart(2, '0')}</span>
                <button type="button" className="dth-industrial-icon-button" aria-label="Next product" disabled={!enabled || list.length < 2} onClick={() => setSelectedId(stepIndustrialProduct(list, product?.id, 1))}><DirectionIcon /></button>
              </div>
              <p className="dth-industrial-data-source">{catalog.source}<span>{snapshot ? 'Existing local GLBs · dated public data' : 'Published products only'}</span></p>
            </footer>
          </section>
        </div></div>
      </div>
      <ProductDetails product={product} open={detailsOpen} onClose={closeDetails} opener={opener} source={catalog.source} stageStatus={currentStatus} />
    </div>
    {authOpen && <div className="se-auth-view" data-testid="studio-entry-auth"><button type="button" className="se-auth-return" onClick={() => returnStudio()}>Back to Studio</button>
      <WelcomeAuthPreviewContent startAt="signIn" onVerified={returnStudio} />
    </div>}
  </>;
}

export default function StudioEntryPreview() {
  const authEntry = new URLSearchParams(location.search).get('view') === 'auth';
  return <MemoryRouter initialEntries={[authEntry ? '/login' : '/']}><AppLoaderGate storageKey="dth.studio-entry-preview.loaded.v1"><Entry /></AppLoaderGate></MemoryRouter>;
}
