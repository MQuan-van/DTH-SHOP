import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadCatalog, MODE, studioRequest } from '../../shop/api';
import IndustrialProductStage from './IndustrialProductStage';
import { INDUSTRIAL_CATEGORIES, industrialCatalog, industrialSelection, stepIndustrialProduct,
  industrialShopHref, acceptsIndustrialStatus, industrialFacts, industrialPrice } from './industrial.logic.mjs';
import './industrial-preview.css';

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(media.matches);
    media.addEventListener('change', change); return () => media.removeEventListener('change', change);
  }, []);
  return reduced;
}

export function DirectionIcon({ previous = false }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d={previous ? 'm14 6-6 6 6 6' : 'm10 6 6 6-6 6'} /></svg>;
}

export function ProductDetails({ product, open, onClose, opener, source, stageStatus }) {
  const dialog = useRef(null), closeButton = useRef(null);
  const [closing, setClosing] = useState(false);
  const finishClose = useCallback(() => {
    dialog.current?.close(); setClosing(false); onClose();
    if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
  }, [onClose, opener]);
  const requestClose = () => {
    if (!open || closing) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) finishClose();
    else setClosing(true);
  };
  useEffect(() => {
    if (open && !dialog.current.open) {
      setClosing(false); dialog.current.showModal(); closeButton.current?.focus({ preventScroll: true });
    } else if (!open && dialog.current.open) dialog.current.close();
  }, [open]);
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(finishClose, 240); return () => clearTimeout(timer);
  }, [closing, finishClose]);
  const facts = industrialFacts(product), price = industrialPrice(product);
  return <dialog ref={dialog} data-testid="industrial-details" className={`dth-industrial-details${closing ? ' is-closing' : ''}`}
    aria-labelledby="industrial-details-title" onCancel={event => { event.preventDefault(); requestClose(); }}
    onClick={event => { if (event.target === dialog.current) requestClose(); }}>
    <div className="dth-industrial-details-surface">
      <header className="dth-industrial-details-head"><span>Product details</span>
        <button ref={closeButton} type="button" onClick={requestClose} aria-label="Close details" className="dth-industrial-icon-button">
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>
      {product && <div className="dth-industrial-details-body">
        <h2 id="industrial-details-title">{product.name}</h2>
        <p className="dth-industrial-detail-category">{INDUSTRIAL_CATEGORIES.find(item => item.id === product.category)?.label}</p>
        <p className="dth-industrial-description">{product.description || 'No description has been published for this product.'}</p>
        {price && <div className="dth-industrial-price"><span>{product.demoOnly ? 'Demo price' : 'Price'}</span><strong>{price}</strong></div>}
        {facts.length > 0 && <section className="dth-industrial-facts" aria-label="Published product information">
          <h3>Product information</h3><dl>{facts.map(([key, value], index) => <div key={`${key}-${index}`}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        </section>}
        <section className="dth-industrial-model-note"><h3>3D model</h3>
          <p>{stageStatus?.phase === 'ready' ? 'Interactive model loaded. Drag to rotate; use the viewer controls to zoom.'
            : stageStatus?.phase === 'error' ? 'The 3D model could not load. Close this panel to retry.'
              : stageStatus?.phase === 'missing' || !product.modelUrl ? 'A supported 3D model has not been published for this product.' : 'The product model is being prepared.'}</p>
        </section>
        {product.demoOnly && <p className="dth-industrial-demo-note">Demo catalog information. Confirm specifications, availability and fitment before a real purchase.</p>}
        <a href={industrialShopHref(product)} className="dth-industrial-primary dth-industrial-shop-link">View in Shop</a>
        <p className="dth-industrial-source-note">{source} · Product ID: {product.id}</p>
      </div>}
    </div>
  </dialog>;
}

/** Isolated design preview. No StoreProvider mutations, commerce commands or auth changes. */
export default function StudioIndustrialPreview() {
  const snapshot = new URLSearchParams(location.search).get('catalog') === 'snapshot';
  const [catalog, setCatalog] = useState({ phase: 'loading', products: [], source: '', message: '' });
  const [retry, setRetry] = useState(0), [category, setCategory] = useState('suspension');
  const [requestedId, setRequestedId] = useState('ohlins'), [detailsOpen, setDetailsOpen] = useState(false);
  const [stageStatus, setStageStatus] = useState(null), [hidden, setHidden] = useState(document.hidden);
  const opener = useRef(null), reduced = useReducedMotion();
  useEffect(() => {
    let live = true; const abort = new AbortController();
    setCatalog({ phase: 'loading', products: [], source: '', message: '' });
    (async () => {
      if (snapshot) {
        const url = new URL('../../../../artifacts/demo-order-loop-20261206/catalog.json', import.meta.url);
        const response = await fetch(url, { signal: abort.signal });
        if (!response.ok) throw new Error('The dated snapshot could not load.');
        const data = await response.json();
        if (!Array.isArray(data.products)) throw new Error('The dated snapshot is not a product catalog.');
        return { products: industrialCatalog(data.products), source: 'Catalog snapshot · 06 Dec 2026', message: '' };
      }
      const data = await loadCatalog();
      let binding, message = '';
      if (MODE === 'api') {
        try { binding = (await studioRequest('/experience/home', {}, 5000)).data?.binding; }
        catch { message = 'Published presentation metadata is unavailable. Catalog asset links are unchanged.'; }
      }
      return { products: industrialCatalog(data.products, binding), source: MODE === 'api' ? 'Live catalog API' : 'Bundled demo catalog', message };
    })().then(result => { if (live) setCatalog({ ...result, phase: 'ready' }); })
      .catch(() => { if (live) setCatalog({ phase: 'error', products: [], source: '', message: snapshot
        ? 'The dated catalog snapshot could not be read. Check the local snapshot file, then retry.'
        : 'The catalog API is unavailable. Start the backend, then retry.' }); });
    return () => { live = false; abort.abort(); };
  }, [snapshot, retry]);
  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility); return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
  const { list, product, index } = industrialSelection(catalog.products, category, requestedId);
  const selectedId = product?.id;
  const selectionRef = useRef(selectedId); selectionRef.current = selectedId;
  const onStatus = useCallback(status => {
    if (acceptsIndustrialStatus(selectionRef.current, status)) setStageStatus(status);
  }, []);
  const currentStatus = acceptsIndustrialStatus(selectedId, stageStatus) ? stageStatus : null;
  const closeDetails = useCallback(() => setDetailsOpen(false), []);
  function selectCategory(id) { setCategory(id); setRequestedId(null); setDetailsOpen(false); }
  function step(direction) { setRequestedId(stepIndustrialProduct(list, selectedId, direction)); }
  return <div className="dth-industrial-preview" data-testid="industrial-preview" data-reduced-motion={reduced}>
    <a className="dth-industrial-skip" href="#industrial-collection">Skip to product</a>
    <header className="dth-industrial-header">
      <a className="dth-industrial-brand" href="/" aria-label="DTH home"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 3 2 29M21 3 11 29M30 3 20 29" /></svg><span>DTH</span></a>
      <nav aria-label="Preview navigation"><span aria-current="page">Studio</span><a href="/shop">Shop</a><a href="/account">Account</a></nav>
      <span className="dth-industrial-preview-label">Design preview</span>
    </header>
    <nav className="dth-industrial-categories" aria-label="Product categories">
      {INDUSTRIAL_CATEGORIES.map(item => {
        const count = catalog.products.filter(product => product.category === item.id).length;
        return <button key={item.id} type="button" data-category={item.id} aria-pressed={category === item.id}
          onClick={() => selectCategory(item.id)}>{item.label}<span>{catalog.phase === 'ready' ? count : '–'}</span></button>;
      })}
    </nav>
    <main id="industrial-collection" tabIndex={-1} className="dth-industrial-showroom">
      {catalog.phase === 'loading' ? <div className="dth-industrial-page-state" role="status"><span className="dth-industrial-loader" /><h1>Opening the collection</h1><p>Loading product information.</p></div>
        : catalog.phase === 'error' ? <div className="dth-industrial-page-state" role="alert"><h1>Collection unavailable</h1><p>{catalog.message}</p><button className="dth-industrial-primary" type="button" onClick={() => setRetry(value => value + 1)}>Retry catalog</button>{!snapshot && <a href="?catalog=snapshot">Open dated catalog snapshot</a>}</div>
          : !product ? <div className="dth-industrial-page-state" role="status"><h1>No products here yet.</h1><p>No published products in {INDUSTRIAL_CATEGORIES.find(item => item.id === category)?.label.toLowerCase()}. Choose another category.</p><button type="button" className="dth-industrial-primary" onClick={() => selectCategory('suspension')}>Explore suspension</button></div>
            : <>
              <div className="dth-industrial-copy" key={selectedId}>
                <h1>{product.name}</h1>
                <p>{product.description || 'Explore this product in 3D. Open the details for published information.'}</p>
                <button ref={opener} type="button" className="dth-industrial-primary" onClick={() => setDetailsOpen(true)}>View details<span className="dth-industrial-plus" aria-hidden="true">+</span></button>
              </div>
              <div className="dth-industrial-model"><IndustrialProductStage product={product} paused={detailsOpen || hidden} reduced={reduced} onStatus={onStatus} /></div>
            </>}
    </main>
    <footer className="dth-industrial-footer">
      <p className="dth-industrial-interaction-hint">{currentStatus?.phase === 'ready' ? 'Drag to rotate the model'
        : currentStatus?.phase === 'missing' ? 'No 3D model published'
          : currentStatus?.phase === 'error' ? 'Model unavailable · Retry in the viewer' : 'Explore the collection'}<span>Use the buttons to change products</span></p>
      <div className="dth-industrial-pagination" aria-label="Product navigation">
        <button type="button" className="dth-industrial-icon-button" aria-label="Previous product" disabled={list.length < 2} onClick={() => step(-1)}><DirectionIcon previous /></button>
        <span className="dth-industrial-counter" aria-live="polite" aria-atomic="true"><strong>{String(index + 1).padStart(2, '0')}</strong><span>/</span>{String(list.length).padStart(2, '0')}</span>
        <button type="button" className="dth-industrial-icon-button" aria-label="Next product" disabled={list.length < 2} onClick={() => step(1)}><DirectionIcon /></button>
      </div>
      <p className="dth-industrial-data-source">{catalog.source || 'Catalog connection'}<span>{snapshot ? 'Local GLBs · Snapshot data' : catalog.message || 'Manual product selection'}</span></p>
    </footer>
    <ProductDetails product={product} open={detailsOpen} onClose={closeDetails} opener={opener} source={catalog.source} stageStatus={currentStatus} />
  </div>;
}
