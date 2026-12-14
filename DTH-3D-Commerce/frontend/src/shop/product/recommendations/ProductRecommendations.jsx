import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { vehicleCaption } from '../../catalog/fitment/fitment.logic.mjs';
import { CATEGORY_LABELS } from '../productDecision.logic.mjs';
import { useProductActivity } from '../useProductMotion';
import { recommendationBrowseHref, recommendationSignature, selectProductRecommendations } from './recommendation.logic.mjs';
import { useRecommendationEntrance } from './useRecommendationMotion';
import RecommendationCard from './RecommendationCard';
import styles from './ProductRecommendations.module.css';

const TEXT = {
  build: { title: 'Related parts' },
  alternatives: { title: 'Alternative catalog matches' },
  unknown: { title: 'Alternative catalog matches' },
  unselected: { title: 'Related parts', note: 'Choose a vehicle to see matching parts.' },
  'unknown-vehicle': { title: 'Related parts', note: 'Choose a vehicle from the catalog.' },
  unavailable: { title: 'Related parts', note: 'Recommendations unavailable.' },
};

export default function ProductRecommendations({ product, products, vehicles, vehicleId, fromShop, onChooseVehicle, motion = false }) {
  const root = useRef(null), track = useRef(null), heading = useRef(null), focusedId = useRef(null);
  const titleId = useId(), trackId = useId();
  const result = useMemo(() => selectProductRecommendations({ currentProduct: product, products, vehicles, vehicleId }),
    [product, products, vehicles, vehicleId]);
  const text = TEXT[result.mode], signature = recommendationSignature(result);
  const { active, blocked } = useProductActivity(root);
  const animated = !!motion && active && !blocked;
  const label = result.vehicle ? vehicleCaption(result.vehicle) : '';
  const browseHref = recommendationBrowseHref(result.mode, result.category);
  const [edges, setEdges] = useState({ start: true, end: true });
  const scopeKey = `${product?.id || ''}:${vehicleId || ''}`;
  useRecommendationEntrance(root, signature, animated);
  useLayoutEffect(() => {
    if (track.current) track.current.scrollLeft = 0;
  }, [scopeKey]);
  useLayoutEffect(() => {
    if (focusedId.current && !result.items.some(item => item.id === focusedId.current)) {
      // Restore focus only when React removed the focused card, never steal it
      // from a vehicle picker, Support, browser chrome or another page control.
      if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
      focusedId.current = null;
    }
  }, [signature, result.items]);
  useEffect(() => {
    const node = track.current; if (!node) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const start = node.scrollLeft <= 2, end = node.scrollLeft + node.clientWidth >= node.scrollWidth - 2;
      setEdges(old => old.start === start && old.end === end ? old : { start, end });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    observer?.observe(node); node.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true }); measure();
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); node.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); };
  }, [signature]);
  function slide(direction) {
    const node = track.current;
    if (!node || blocked) return;
    node.scrollBy({ left: direction * node.clientWidth * .85, behavior: animated ? 'smooth' : 'auto' });
  }
  const vehicleKnown = !!result.vehicle;
  const empty = result.mode === 'build'
    ? 'No matches in other categories.'
    : `No other ${CATEGORY_LABELS[result.category]?.toLowerCase() || 'product'} parts match this vehicle.`;
  const announcement = result.items.length
    ? `${result.items.length} ${result.mode === 'build' ? 'parts from other categories' : 'same-category parts'} match ${label} in the catalog.`
    : vehicleKnown && ['build','unknown','alternatives'].includes(result.mode) ? empty : text.note;
  return <section ref={root} id="dth-product-recommendations" className={styles.recommendations}
    data-product-recommendations data-rec-mode={result.mode} data-motion={animated ? 'on' : 'off'} aria-labelledby={titleId}
    onFocusCapture={event => { const card = event.target.closest('[data-rec-id]'); if (card) focusedId.current = card.dataset.recId; }}
    onBlurCapture={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) focusedId.current = null; }}>
    <div className={styles.rule} aria-hidden="true"><i data-rec-sweep /></div>
    <header className={styles.heading}>
      <h2 id={titleId} ref={heading} tabIndex={-1}>{text.title}</h2>
      {vehicleKnown && <div className={styles.vehicle}>
        <strong>{label}</strong>
        <button type="button" onClick={onChooseVehicle} disabled={blocked}>
          Change vehicle
        </button>
      </div>}
    </header>
    <p className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
    {result.items.length ? <>
      <div className={styles.resultsBar}><p>{result.items.length} {result.items.length === 1 ? 'match' : 'matches'}</p>
        {result.items.length > 1 && <div className={styles.trackControls}>
          <button type="button" aria-label="Previous recommendations" aria-controls={trackId} disabled={edges.start || blocked} onClick={() => slide(-1)}>←</button>
          <button type="button" aria-label="Next recommendations" aria-controls={trackId} disabled={edges.end || blocked} onClick={() => slide(1)}>→</button>
        </div>}
      </div>
      <ul id={trackId} ref={track} className={styles.grid} data-count={result.items.length} style={{ '--rec-columns': result.items.length }} data-recommendation-track aria-label={text.title}>
        {result.items.map(item => <li key={item.id} data-rec-enter>
          <RecommendationCard product={item} vehicleLabel={label} fromShop={fromShop} motion={animated}/>
        </li>)}
      </ul>
      <div className={styles.footer}>
        <Link to={browseHref}>{result.mode === 'build' ? 'Browse matching parts' : 'All matches in this category'}</Link>
      </div>
      <details className={styles.explanation}><summary>Why these parts?</summary>
        <p>{result.mode === 'build' ? 'These parts are listed for your vehicle in other categories.' : 'These parts are listed for your vehicle in the same category.'}</p>
      </details>
    </> : <div className={styles.empty} data-rec-enter>
      <div>
        <p>{vehicleKnown && result.mode !== 'unavailable' ? empty : text.note}</p>
        <div className={styles.emptyActions}>
          {!vehicleKnown && <button type="button" onClick={onChooseVehicle} disabled={blocked}>{vehicleId ? 'Change vehicle' : 'Select vehicle'}</button>}
          <Link to="/shop">Browse all parts</Link>
        </div>
      </div>
    </div>}
  </section>;
}
