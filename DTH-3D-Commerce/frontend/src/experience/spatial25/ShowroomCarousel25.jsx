import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { categoryLabel } from '../../../../shared/categories.mjs';
import { vehicleLabel } from '../../../../shared/nvx.mjs';
import { showroomReferenceLayout25 } from '../studio25Preview/showroom-pose25.mjs';
import './showroom-carousel25.css';

function ShowroomIcon25({ name }) {
  const paths = {
    previous: 'M19 12H5m6-6-6 6 6 6', next: 'M5 12h14m-6-6 6 6-6 6',
    pause: 'M8 5v14M16 5v14', play: 'm8 5 11 7-11 7Z',
    inspect: 'm12 3 8 4.5v9L12 21l-8-4.5v-9ZM4 7.5l8 4.5 8-4.5M12 12v9',
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

const realText25 = value => typeof value === 'string' && value.trim() ? value.trim() : '';

/** DOM presentation only. The parent owns committed identity and the one shared carousel clock. */
export default function ShowroomCarousel25({
  product, products = [], price, href, vehicle, fitment: match, specs = [], selectedIndex = 0,
  moving = false, busy = false, ready = false, inspect = false, autoplay = false,
  pauseReason = '', reduced = false, announcement = '', visible = true,
  onPrev, onNext, onToggleAutoplay, onInspect, onVehicle, onOpenCollection, onUserInteract, onViewProduct,
}) {
  const surface = useRef(null), panel = useRef(null), headlineText = useRef(null);
  const details = useRef(null), detailsTrigger = useRef(null), detailsFocusPending = useRef(false), detailsId = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const count = products.length;
  const locked = moving || busy || !ready || !product;
  const viewLocked = moving || !product;
  const canMove = count > 1;
  const index = count ? Math.min(count, Math.max(1, selectedIndex + 1)) : 0;
  const finish = realText25(product?.finish);
  const brand = realText25(product?.brand);
  const facts = (product?.specs && typeof product.specs === 'object' ? Object.entries(product.specs) : specs)
    .filter(([key, value]) => realText25(key) && (realText25(value) || typeof value === 'number' && Number.isFinite(value)));
  const currentVehicle = typeof vehicle === 'string' ? vehicle : vehicle ? vehicleLabel(vehicle) : '';
  const blockedLink = event => { if (viewLocked) event.preventDefault(); };
  // Clicking Play must not first turn its intent into Pause through a capture
  // handler. Keyboard focus is an explicit pause; pointer controls are owned by
  // their parent callbacks, and links report their own interaction below.
  const focus = event => { if (event.target.matches?.(':focus-visible')) onUserInteract?.('keyboard'); };
  const linkInteraction = () => onUserInteract?.('pointer');
  const viewProduct = event => { onViewProduct?.(event); linkInteraction(); };
  const status = moving ? 'Moving between parts…' : busy ? 'Loading the original 3D model…' : !ready && product ? '3D preview unavailable' : '';

  useLayoutEffect(() => { setDetailsOpen(false); }, [product?.id, currentVehicle]);
  useLayoutEffect(() => {
    const dialog = details.current;
    if (!detailsOpen || !dialog) return;
    const html = document.documentElement, body = document.body;
    const htmlOverflow = html.style.overflow, bodyOverflow = body.style.overflow;
    const position = { left: window.scrollX, top: window.scrollY };
    html.style.overflow = 'hidden'; body.style.overflow = 'hidden';
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      html.style.overflow = htmlOverflow; body.style.overflow = bodyOverflow;
      if (surface.current?.isConnected) {
        window.scrollTo({ ...position, behavior: 'instant' });
        detailsFocusPending.current = true;
      }
    };
  }, [detailsOpen]);
  useLayoutEffect(() => {
    // The shared native-dialog gate removes inert on the next render. Restore
    // only after that render, so the Details trigger can actually receive focus.
    if (!detailsOpen && visible && detailsFocusPending.current) {
      detailsFocusPending.current = false;
      detailsTrigger.current?.focus({ preventScroll: true });
    }
  }, [detailsOpen, visible]);

  useLayoutEffect(() => {
    let alive = true;
    const fitType = () => {
      if (!alive || !surface.current || !headlineText.current) return;
      // A detached 2D context measures the existing font; no image, WebGL scene,
      // external font or second render loop is created for this display word.
      const context = document.createElement('canvas').getContext('2d');
      if (!context) return;
      context.font = `450 100px ${getComputedStyle(surface.current).fontFamily}`;
      const metrics = context.measureText('RIDE OUT');
      const ascent = metrics.actualBoundingBoxAscent || 72, descent = metrics.actualBoundingBoxDescent || 0;
      const scale = 198.5 / Math.max(1, ascent + descent);
      headlineText.current.setAttribute('font-size', String(100 * scale));
      headlineText.current.setAttribute('y', String(ascent * scale));
    };
    fitType(); document.fonts?.ready.then(fitType);
    return () => { alive = false; };
  }, []);

  useLayoutEffect(() => {
    const host = surface.current;
    if (!host) return;
    const hero = host.closest('.dsp25-hero'), header = document.querySelector('[data-studio-shellheader]');
    const oldToolbarTop = hero?.style.getPropertyValue('--showroom-toolbar-top') || '';
    const measure = () => {
      // Route entrance transforms must not become cached layout dimensions.
      const width = host.clientWidth, height = host.clientHeight;
      if (!(width > 0 && height > 0)) return;
      const panelHeight = panel.current?.offsetHeight;
      const safeBottom = panel.current ? Number.parseFloat(getComputedStyle(panel.current).bottom) || 0 : 0;
      const headerBottom = header?.offsetHeight || (width <= 600 ? 60 : 64);
      const layout = showroomReferenceLayout25({ width, height, panelHeight, safeBottom, headerBottom });
      const { tier, u, headline, arrows } = layout;
      host.dataset.layoutTier = tier;
      const variables = {
        '--showroom-word-left': headline.left, '--showroom-word-top': headline.top,
        '--showroom-word-width': headline.width, '--showroom-word-height': headline.height,
        '--showroom-arrow-left': arrows.leftX, '--showroom-arrow-right': arrows.rightX,
        '--showroom-arrow-y': arrows.y, '--showroom-arrow-diameter': arrows.diameter,
        '--showroom-panel-top': layout.panel.top, '--showroom-toolbar-top': layout.toolbar.top,
        '--showroom-grid-bottom': headline.top + headline.height * .75,
        '--showroom-word-mid': headline.top + headline.height * .5,
        '--showroom-word-bottom': headline.top + headline.height,
        '--showroom-floor-start': (headline.top + headline.height + layout.model.ground) / 2,
        '--showroom-ground': layout.model.ground,
        '--showroom-grid-x': 45.4 * u, '--showroom-grid-y': 41 * u,
        '--showroom-dot-radius': Math.max(.575, Math.min(.875, .875 * u)),
      };
      for (const [name, value] of Object.entries(variables)) {
        const next = `${value}px`;
        if (host.style.getPropertyValue(name) !== next) host.style.setProperty(name, next);
      }
      hero?.style.setProperty('--showroom-toolbar-top', `${layout.toolbar.top}px`);
      host.dataset.showroomLayout = JSON.stringify(layout);
    };
    const observer = new ResizeObserver(measure); observer.observe(host);
    if (panel.current) observer.observe(panel.current);
    if (header) observer.observe(header);
    let live = true;
    document.fonts?.ready.then(() => { if (live) measure(); }); measure();
    return () => {
      live = false; observer.disconnect();
      if (hero) oldToolbarTop ? hero.style.setProperty('--showroom-toolbar-top', oldToolbarTop) : hero.style.removeProperty('--showroom-toolbar-top');
    };
  }, []);

  return <div className="showroom25" ref={surface} data-showroom-carousel aria-hidden={!visible} inert={!visible} data-carousel-index={index ? index - 1 : 0} data-carousel-moving={moving} data-carousel-product={product?.id || ''} data-moving={moving} data-ready={ready} data-inspect={inspect} data-product-id={product?.id || ''}>
    <div className="showroom25-background" aria-hidden="true"/>
    <div className="showroom25-dot-grid" aria-hidden="true"/>
    <svg className="showroom25-headline" data-carousel-headline aria-hidden="true" viewBox="0 0 1357 198.5" preserveAspectRatio="none"><text ref={headlineText} x="0" y="198.5" fontSize="272" textLength="1357" lengthAdjust="spacingAndGlyphs">RIDE OUT</text></svg>

    {onOpenCollection && <button className="showroom25-collection" type="button" aria-haspopup="dialog" onFocusCapture={focus} onClick={onOpenCollection}>All parts <span>{count}</span></button>}

    <div className="showroom25-navigation" data-carousel-navigation role="group" aria-label="Choose a showroom product" onFocusCapture={focus}>
      <button className="showroom25-previous" type="button" aria-label="Previous product" disabled={!canMove || !onPrev} onClick={onPrev}><ShowroomIcon25 name="previous"/></button>
      <button className="showroom25-next" type="button" aria-label="Next product" disabled={!canMove || !onNext} onClick={onNext}><ShowroomIcon25 name="next"/></button>
    </div>

    <div className="showroom25-playback" onFocusCapture={focus}>
      <span className="showroom25-counter" aria-label={`${index} of ${count} products`}><strong>{String(index).padStart(2, '0')}</strong><span>/ {String(count).padStart(2, '0')}</span></span>
      <span className="showroom25-playback-state">{reduced ? 'Reduced motion' : canMove ? autoplay ? 'Autoplay' : 'Paused' : 'Original 3D'}</span>
      <button type="button" disabled={reduced || !canMove || !onToggleAutoplay || inspect} aria-label={autoplay ? 'Pause showroom autoplay' : 'Play showroom autoplay'} aria-pressed={autoplay} title={reduced ? 'Autoplay is off for reduced motion' : inspect ? 'Close Inspect to resume autoplay' : pauseReason || undefined} onClick={onToggleAutoplay}><ShowroomIcon25 name={autoplay ? 'pause' : 'play'}/></button>
    </div>

    <article ref={panel} className="showroom25-panel" data-carousel-panel aria-label="Product details" aria-busy={moving || busy} data-product-id={product?.id || ''} onFocusCapture={focus}>
      <div className="showroom25-product">
        <h1>{product?.name || 'No published 3D parts.'}</h1>
        {product ? <p className="showroom25-category">{categoryLabel(product.category)}{finish && <span>{finish}</span>}</p> : <p className="showroom25-category">The collection is waiting for an original model.</p>}
      </div>

      <div className="showroom25-facts">
        {product && <p className="showroom25-price">{price || 'Price unavailable'}<span>{price ? product.demoOnly ? 'Demo price' : 'Catalog price' : 'Check product details'}</span></p>}
        {product && <p className="showroom25-disclosure">{product.demoOnly ? 'Illustrative model · synthetic fitment' : 'Original uploaded model'}</p>}
        <p className="showroom25-model-status" role="status">{status}</p>
      </div>

      <div className="showroom25-actions">
        {product ? <>
          <div className="showroom25-product-actions">
            {href && (viewLocked ? <a className="showroom25-primary" data-carousel-action="view-product" data-product-id={product.id} role="link" aria-disabled="true" tabIndex={-1} onClick={blockedLink} onAuxClick={blockedLink}>View product</a> : <Link className="showroom25-primary" data-carousel-action="view-product" data-product-id={product.id} to={href} state={{ fromStudio: true, fromStudioProductHref: href }} onClick={viewProduct}>View product</Link>)}
            <button className="showroom25-inspect" data-carousel-action="inspect" data-product-id={product.id} type="button" disabled={locked || !onInspect} aria-pressed={inspect} onClick={onInspect}><ShowroomIcon25 name="inspect"/>{inspect ? 'Overview' : 'Inspect'}</button>
            <button ref={detailsTrigger} className="showroom25-details" type="button" disabled={moving} aria-haspopup="dialog" aria-expanded={detailsOpen} onClick={() => { linkInteraction(); setDetailsOpen(true); }}>Details</button>
          </div>
          <div className="showroom25-secondary-actions">
            {onVehicle && <button className="showroom25-vehicle" type="button" disabled={moving} aria-haspopup="dialog" onClick={event => { linkInteraction(); onVehicle(event); }}>{currentVehicle || 'Choose your NVX'}</button>}
            {currentVehicle && match?.text && <p className="showroom25-fitment" data-match={match.status}>{match.text}</p>}
          </div>
        </> : <Link className="showroom25-primary" to="/shop" onClick={linkInteraction}>View collection</Link>}
      </div>
    </article>
    <p className="showroom25-announcement" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
    {createPortal(<dialog ref={details} className="showroom25-details-dialog" aria-labelledby={detailsId}
      onCancel={event => { event.preventDefault(); setDetailsOpen(false); }} onClose={() => setDetailsOpen(false)}>
      <header><h2 id={detailsId}>{product?.name || 'Product details'}</h2><button type="button" onClick={() => setDetailsOpen(false)}>Close</button></header>
      <p>{product && categoryLabel(product.category)}{finish && ` · ${finish}`}{brand && brand !== finish && ` · ${brand}`}</p>
      <p className="showroom25-details-price">{price || 'Price unavailable'} <small>{price && (product?.demoOnly ? 'Demo price' : 'Catalog price')}</small></p>
      {!!facts.length && <dl>{facts.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}</dl>}
      <p>{product?.demoOnly ? 'Illustrative model · synthetic fitment' : 'Original uploaded model'}</p>
      {currentVehicle && <p>{currentVehicle}{match?.text && ` · ${match.text}`}</p>}
      {status && <p role="status">{status}</p>}
      {href && <Link to={href} state={{ fromStudio: true, fromStudioProductHref: href }} onClick={event => { onViewProduct?.(event); setDetailsOpen(false); }}>View product</Link>}
    </dialog>, document.body)}
  </div>;
}
