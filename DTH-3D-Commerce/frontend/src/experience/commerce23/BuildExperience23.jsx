import BuildFeedback232, { useBuildFeedback232 } from '../refinement232/BuildFeedback232';
import BuildPersistence236, { SavedBuildLoad236 } from './BuildPersistence236';
import BuildCommerceReview237 from './BuildCommerceReview237';
import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import gsap from 'gsap';
import {formatMoney} from '../../../../shared/domain.mjs';
import { commerceAvailability } from '../../../../shared/productCommerce.mjs';
import {NVX_MODELS} from '../../shop/discovery174/nvx3d/nvx3d.config.mjs';
import {usePublishedNVXModels} from '../../shop/discovery174/nvx3d/usePublishedNVXModels.mjs';
import {VEHICLE_PHOTOS} from '../../shop/discovery174/discovery.config.mjs';
import Photo from '../../shop/discovery174/Photo';
import {nvxChoices} from '../../shop/discovery174/discovery.logic.mjs';
import { BUILD_VEHICLE_CHANGE244A, leavesBuildDraft244A } from '../../shop/discovery174/buildDraft244A.logic.mjs';
import {modelSpec22A} from '../../shop/account22a/account22a.logic.mjs';
import ProductImage from '../../shop/catalog/components/ProductImage';
import {SYSTEMS23,assetKey23,isSystem23,safeProductHref23} from './spatial23.logic.mjs';
import { useReduced23 } from './useMotion23';
import Icon23 from './Icon23';
import './commerce23.css';
import './build-comparison235.css';
import './build-studio241.css';
const VehicleStage23=lazy(()=>import('./VehicleStage23'));
const PartPreview=lazy(()=>import('../../shop/presentation21/ProductPresentationPreview21'));
function useModalGate23(){const [blocked,set]=useState(false);useEffect(()=>{const read=()=>set(!!document.querySelector('dialog[open],.dth-support-panel'));const o=new MutationObserver(read);o.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});read();return()=>o.disconnect();},[]);return blocked;}
const categoryLabel = id => SYSTEMS23.find(system => system.id === id)?.label || id;
const priceLabel = value => Number.isSafeInteger(value) && value >= 1 && value <= 1e9 ? formatMoney(value) : 'Unavailable';
const compactPartsQuery = '(max-width: 760px)';

function BuildPartRow({ product, selected, inspected, pending, fromShop, onInspect, onAdd, onRemove }) {
  const pinned = selected?.id === product.id;
  const price = priceLabel(product.price);
  const availability = commerceAvailability(product);
  const issue = !availability.orderable ? availability.label : price === 'Unavailable' ? 'Price unavailable' : '';
  const href = safeProductHref23(product);
  const action = pinned ? 'Remove from build' : selected ? 'Replace selection' : 'Add to build';

  return (
    <article className="c23-part-row" data-build-product-id={product.id} data-pinned={pinned} data-inspected={inspected}>
      <button
        className="c23-part-image"
        type="button"
        aria-label={`Inspect ${product.name} in 3D`}
        aria-pressed={inspected}
        onClick={event => onInspect(product, event.currentTarget)}
      >
        <ProductImage product={product} />
        <span className="b241-part-3d" aria-hidden="true">3D</span>
      </button>
      <div className="c23-part-copy">
        <h3>{product.name}</h3>
        {product.finish && <p className="b241-part-finish">{product.finish}</p>}
        <div className="b241-part-facts">
          <strong>{price}</strong>
          <span data-part-state={issue ? 'unavailable' : pinned ? 'selected' : 'match'}>
            {issue || (pinned ? 'Selected' : 'Demo match')}
          </span>
          {pinned && issue && <span data-part-state="selected">Selected</span>}
        </div>
        <div className="r232-part-actions">
          <button type="button" disabled={pending} onClick={event => pinned ? onRemove(product.id) : onAdd(product, event.currentTarget)}>
            {action}
          </button>
          {href && <Link to={href} state={{ fromShop }}>Details</Link>}
        </div>
      </div>
    </article>
  );
}

function BuildComparison({comparison, changes, products, vehicle, stockModel, heading, fromShop, blocked, persistence, store, onClose, onRemove}) {
 const name = id => products.find(product => product.id === id)?.name || id;
 return <section id="build-comparison" className="b235-comparison" data-build-comparison aria-labelledby="build-comparison-title"
  onKeyDown={event=>{if(event.key==='Escape'&&!event.defaultPrevented&&!blocked){event.preventDefault();onClose();}}}>
  <header className="b235-comparison-head">
   <h2 ref={heading} id="build-comparison-title" tabIndex={-1}>Build comparison</h2>
   <button type="button" className="b235-quiet" onClick={onClose}><Icon23 name="close"/>Close comparison</button>
  </header>
  <div className="b235-comparison-columns">
   <section className="b235-stock" data-build-view="stock" aria-labelledby="build-stock-title">
    <h3 id="build-stock-title">Stock configuration</h3>
    <strong className="b235-vehicle">{vehicle.make} {vehicle.model}</strong>
    <dl className="b235-stock-spec">
     <div><dt>Configuration</dt><dd>Original vehicle</dd></div>
     <div><dt>3D source</dt><dd>{stockModel?'Original vehicle model':'Model unavailable'}</dd></div>
    </dl>
   </section>
   <section className="b235-custom" data-build-view="custom" aria-labelledby="build-custom-title">
    <BuildCommerceReview237 comparison={comparison} changes={changes} persistence={persistence} store={store} fromShop={fromShop} onRemove={onRemove}/>
    <p className="b235-visual-status">Configuration comparison. {stockModel&&'The viewer uses the original vehicle model when available. '}Physical fitment has not been assessed.</p>
   </section>
  </div>
  {changes.length>0&&<div className="b235-changes" aria-label="Latest build changes" aria-live="polite">
   <h3>Latest changes</h3>
   <ul>{changes.map(({category,change,fromProductId,toProductId})=><li key={category} data-build-edit={change}>
    <span>{categoryLabel(category)}</span>
    {change==='changed'?<span><strong>Changed</strong> from {name(fromProductId)} to {name(toProductId)}</span>:change==='removed'?<span><strong>Removed</strong> {name(fromProductId)}</span>:<span><strong>Added</strong> {name(toProductId)}</span>}
   </li>)}</ul>
  </div>}
 </section>;
}

/** DiscoveryPage supplies the shared Build draft, vehicle selection and catalog filters. */
export default function BuildExperience23({
  store, query, matches, eligible, draft, comparison, changes = [], persistence, motion, policy, fromShop,
  onSelect, onVehicle, onCategory, onReset, onResetBuild, onPin, onRemove,
}) {
  const stageApi = useRef(null);
  const panel = useRef(null);
  const panelBody = useRef(null);
  const partsToggle = useRef(null);
  const partsId = useId();
  const partHost = useRef(null);
  const heading = useRef(null);
  const partTrigger = useRef(null);
  const summaryHeading = useRef(null);
  const reviewButton = useRef(null);
  const revealedSelection = useRef(null);
  const resetScope = useRef(null);
  const [params] = useSearchParams();
  const identityEpoch = store.getIdentityEpoch();
  const vehicles = nvxChoices(store.data.vehicles);
  const selectedVehicle = vehicles.find(vehicle => vehicle.id === store.vehicleId);
  const preview = selectedVehicle || (!store.vehicleId ? vehicles.find(vehicle => vehicle.id === 'yamaha-nvx-v3') || vehicles[0] : null);
  const published = usePublishedNVXModels();
  const rawSpec = modelSpec22A(preview, NVX_MODELS, published);
  const specKey = assetKey23(rawSpec);
  const spec = useMemo(() => rawSpec, [specKey]);
  const reduced = useReduced23();
  const blocked = useModalGate23();
  const animate = motion && !reduced && !policy.saveData;
  const system = isSystem23(query.categories?.[0]) ? query.categories[0] : '';
  const [part, setPart] = useState(null);
  const [stockStill, setStockStill] = useState(null);
  const [summary, setSummary] = useState(false);
  const [partVisible, setPartVisible] = useState(true);
  const [partsOpen, setPartsOpen] = useState(null);
  const expanded = partsOpen ?? Boolean(system);
  const selectSystem = useCallback(id => {
    setPartsOpen(Boolean(id));
    onCategory(id);
  }, [onCategory]);
  const shown = useMemo(() => system ? matches.filter(product => product.category === system) : [], [matches, system]);
  const categoryCounts = useMemo(() => {
    const counts = new Map();
    for (const product of eligible) counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
    return counts;
  }, [eligible]);
  const selectedParts = useMemo(() => new Map(draft.map(product => [product.category, product])), [draft]);
  const currentPart = part ? store.data.products.find(product => product.id === part && product.active !== false) : null;
  const stockImage = stockStill?.key === specKey ? stockStill : null;
  const referencePhoto = preview && VEHICLE_PHOTOS[preview.id];
  const estimate = comparison.total;
  const author = store.user?.role === 'admin' && params.get('focus-editor') === '1';
  const feedback232 = useBuildFeedback232({ draft, userId: store.user?.id, identityEpoch, vehicleId: store.vehicleId, onPin });

  useEffect(() => {
    const nextScope = JSON.stringify([store.user?.id, identityEpoch, store.vehicleId]);
    // StrictMode replays setup for the same owner. Do not clear a handoff which
    // the following effect has already revealed in that same setup cycle.
    if (resetScope.current === nextScope) return;
    resetScope.current = nextScope;
    revealedSelection.current = null;
    partTrigger.current = null;
    setPart(null);
    setStockStill(null);
    setSummary(false);
    setPartsOpen(null);
  }, [store.user?.id, identityEpoch, store.vehicleId]);
  const requestedPartId = params.get('spotlight');
  useEffect(() => {
    // A storefront handoff can reveal only an exact selection in this vehicle's
    // authoritative draft. A URL alone never adds a part or claims installation.
    const requestKey = JSON.stringify([store.user?.id, identityEpoch, store.vehicleId, requestedPartId]);
    if (!requestedPartId || blocked || !selectedVehicle || revealedSelection.current === requestKey) return;
    const requested = draft.find(product => product.id === requestedPartId);
    if (!requested) return;
    revealedSelection.current = requestKey;
    setStockStill(stageApi.current?.captureStock(specKey) ?? null);
    setSummary(false);
    setPartsOpen(true);
    setPart(requested.id);
  }, [requestedPartId, store.user?.id, identityEpoch, store.vehicleId, selectedVehicle, draft, blocked, specKey]);
  useEffect(() => {
    if (part && !currentPart) setPart(null);
  }, [part, currentPart?.id]);
  useEffect(() => {
    if (!currentPart || !partHost.current) return;
    heading.current?.focus({ preventScroll: !window.matchMedia(compactPartsQuery).matches });
    const observer = new IntersectionObserver(entries => setPartVisible(entries[0]?.isIntersecting === true), { threshold: .01 });
    observer.observe(partHost.current);
    return () => observer.disconnect();
  }, [currentPart?.id]);
  useEffect(() => {
    if (!part || blocked) return;
    function handleEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setPart(null);
      restorePartFocus();
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [part, blocked]);
  useEffect(() => {
    if (summary) summaryHeading.current?.focus({ preventScroll: false });
  }, [summary]);
  useLayoutEffect(() => {
    const body = panelBody.current;
    if (!body || !animate || !expanded) return;
    const context = gsap.context(() => {
      gsap.fromTo(body, { y: 5, opacity: .72 }, { y: 0, opacity: 1, duration: .22, ease: 'power2.out', clearProps: 'transform,opacity' });
    }, body);
    return () => context.revert();
  }, [animate, expanded, system]);

  function inspect(product, trigger) {
    partTrigger.current = trigger;
    if (!currentPart) setStockStill(stageApi.current?.captureStock(specKey) ?? null);
    setSummary(false);
    setPart(product.id);
    onSelect(product.id);
  }
  function closeStudy() {
    setPart(null);
    restorePartFocus();
  }
  function restorePartFocus() {
    const row = [...(panel.current?.querySelectorAll('[data-build-product-id]') || [])]
      .find(element => element.dataset.buildProductId === part);
    const controls = [partTrigger.current, row?.querySelector('.c23-part-image'), partsToggle.current, reviewButton.current];
    controls.find(element => element?.isConnected && element.getClientRects().length)?.focus();
  }
  function chooseVehicle(id) {
    if (leavesBuildDraft244A(persistence, id) && !window.confirm(BUILD_VEHICLE_CHANGE244A)) return;
    onVehicle(id);
  }
  function chooseCategory(id) {
    if (system === id && !expanded && window.matchMedia(compactPartsQuery).matches) {
      setPartsOpen(true);
      return;
    }
    selectSystem(system === id ? '' : id);
  }
  function closeCategory() {
    const activeCategory = panel.current?.querySelector('.c23-system-rail [aria-pressed="true"]');
    selectSystem('');
    activeCategory?.focus({ preventScroll: true });
  }
  function handlePartsEscape(event) {
    if (event.key !== 'Escape' || event.defaultPrevented || blocked || !expanded || !window.matchMedia(compactPartsQuery).matches) return;
    event.preventDefault();
    setPartsOpen(false);
    partsToggle.current?.focus({ preventScroll: true });
  }
  function openComparison() {
    setPart(null);
    setSummary(true);
    if (summary) summaryHeading.current?.focus();
  }
  function closeComparison() {
    setSummary(false);
    reviewButton.current?.focus();
  }
  function resetBuild() {
    if (!(draft.length || persistence.reviewUnavailable?.length) || !window.confirm('Remove all parts from the current build?')) return;
    onResetBuild();
    reviewButton.current?.focus();
  }
  function removeFromComparison(id) {
    onRemove(id);
    summaryHeading.current?.focus({ preventScroll: true });
  }
  function reviewSelection() {
    feedback232.close();
    openComparison();
    requestAnimationFrame(() => summaryHeading.current?.focus({ preventScroll: false }));
  }

  return (
    <section className="c23 c23-build build-studio241" data-commerce-build="23.1" data-refinement232 data-build235 data-study={!!currentPart} data-b241-motion={animate}>
      <header className="c23-build-head">
        <div className="b241-heading">
          {preview && <p>Build Studio</p>}
          <h1>{preview?.model || 'Build Studio'}</h1>
        </div>
        <div className="b241-head-controls">
          <div className="c23-version-switch" role="group" aria-label="Choose NVX version">
            {vehicles.map(vehicle => (
              <button key={vehicle.id} type="button" aria-pressed={store.vehicleId === vehicle.id} onClick={() => chooseVehicle(vehicle.id)}>
                {vehicle.model.replace('NVX ', '')}
              </button>
            ))}
          </div>
          <Link to="/account?view=vehicle" className="c23-text-link">My garage</Link>
        </div>
      </header>
      <SavedBuildLoad236 persistence={persistence} vehicles={vehicles} catalogError={store.error} refreshCatalog={store.refresh} />
      {store.vehicleId && !selectedVehicle && <p className="b236-panel" role="alert">This build's vehicle is unavailable. Its saved configuration is unchanged. Choose another version explicitly to start a different configuration.</p>}
      <div className="c23-build-workspace" data-has-panel={!!system}>
        <div className="c23-build-stage">
          {!currentPart && !author && selectedVehicle && <p className="b235-stage-label">Stock vehicle</p>}
          {!currentPart && spec && (
            <Suspense fallback={<div className="c23-scene-status" role="status">Opening vehicle…</div>}>
              <VehicleStage23
                spec={spec}
                system={system}
                onSystem={selectSystem}
                apiRef={stageApi}
                reduced={!animate}
                compact={policy.compact || policy.saveData}
                blocked={blocked}
                author={author}
                presentation={author ? undefined : 'showroom'}
              />
            </Suspense>
          )}
          {!spec && !currentPart && <div className="c23-scene-status" role="status">No published vehicle is available.</div>}
          {currentPart && (
            <section ref={partHost} className="c23-part-study" aria-labelledby="c23-part-title"
              data-build-part-id={currentPart.id} data-build-preview="separate"
              data-build-selection={selectedParts.get(currentPart.category)?.id === currentPart.id ? 'selected' : 'not-selected'}>
              <div className="c23-part-study-top">
                <h2 ref={heading} tabIndex={-1} id="c23-part-title">{currentPart.name}</h2>
                <button className="c23-tool" type="button" onClick={closeStudy}><Icon23 name="close" />Return to vehicle</button>
              </div>
              <div className="b241-study-views">
                <figure className="b241-stock-reference">
                  {stockImage ? <img data-stock-preview="rendered" src={stockImage.src} width={stockImage.width} height={stockImage.height}
                    alt={`${preview.model} stock model`} />
                    : referencePhoto ? <Photo photo={referencePhoto} contain sizes="(max-width: 760px) 36vw, 28vw" />
                    : <p>Vehicle reference unavailable</p>}
                  <figcaption>{preview?.model} {stockImage ? 'stock view' : referencePhoto ? 'reference photo' : ''}</figcaption>
                </figure>
                <div className="b241-study-model">
                  <Suspense fallback={<div className="c23-scene-status" role="status">Opening part…</div>}>
                    <PartPreview key={`${currentPart.id}:${currentPart.modelUrl}`} product={currentPart} motion={animate && !blocked && partVisible} interactive={!blocked} />
                  </Suspense>
                </div>
              </div>
              <p>{selectedParts.get(currentPart.category)?.id === currentPart.id ? 'Selected for this build. ' : 'Not selected for this build. '}
                This part is shown separately because it is not fitted to the vehicle.</p>
            </section>
          )}
          {!selectedVehicle && preview && (
            <div className="c23-preview-state">
              <span>Previewing {preview.model}</span>
              <button type="button" onClick={() => onVehicle(preview.id)}>Use this vehicle</button>
            </div>
          )}
        </div>
        <aside ref={panel} className="c23-parts-panel" aria-label="Choose a part" data-parts-open={expanded} onKeyDown={handlePartsEscape}>
          <div className="b241-panel-header">
            <h2>Parts</h2>
            <button ref={partsToggle} className="b241-parts-toggle" type="button" aria-expanded={expanded} aria-controls={partsId} onClick={() => setPartsOpen(!expanded)}>
              {expanded ? 'Hide parts' : 'Show parts'}
            </button>
          </div>
          <nav className="c23-system-rail" aria-label="Vehicle systems">
            {SYSTEMS23.map(category => (
              <button key={category.id} type="button" aria-pressed={system === category.id} onClick={() => chooseCategory(category.id)}>
                <Icon23 name={category.id} />
                <span>{category.label}</span>
                {selectedVehicle && <small aria-hidden="true">{categoryCounts.get(category.id) ?? 0}</small>}
                {selectedParts.has(category.id) && <i className="c23-selected-dot" aria-hidden="true" />}
              </button>
            ))}
          </nav>
          <div ref={panelBody} id={partsId} className="b241-parts-body">
            {!selectedVehicle ? (
              <p className="c23-panel-empty">Choose an NVX version to see matching demo parts.</p>
            ) : !system ? (
              <p className="c23-panel-empty">Select a category to compare parts for {selectedVehicle.model}.</p>
            ) : (
              <>
                <div className="c23-panel-title">
                  <div>
                    <h3>{categoryLabel(system)}</h3>
                    <p className="c23-panel-count" aria-live="polite">{shown.length} {shown.length === 1 ? 'match' : 'matches'}</p>
                  </div>
                  <button type="button" aria-label="Close category" onClick={closeCategory}><Icon23 name="close" /></button>
                </div>
                {shown.length > 0 ? (
                  <div className="c23-parts-list">
                    {shown.map(product => (
                      <BuildPartRow
                        key={product.id}
                        product={product}
                        selected={selectedParts.get(product.category)}
                        inspected={currentPart?.id === product.id}
                        pending={feedback232.pending}
                        fromShop={fromShop}
                        onInspect={inspect}
                        onAdd={feedback232.add}
                        onRemove={onRemove}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="c23-panel-empty">
                    <p>No matching parts with these filters.</p>
                    <button className="c23-button c23-secondary" type="button" onClick={onReset}>Clear filters</button>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
      <footer className="c23-build-footer b235-build-footer">
        <div aria-live="polite">
          <strong>{draft.length ? `${draft.length} selected ${draft.length === 1 ? 'part' : 'parts'}` : 'Current build'}</strong>
          <span>{persistence.saved?.name || 'Unsaved shortlist'}</span>
        </div>
        <div className="c23-build-total">
          <span>Parts estimate</span>
          <strong>{!draft.length ? '—' : estimate === null ? 'Unavailable' : formatMoney(estimate)}</strong>
        </div>
        <div className="b235-footer-actions">
          <button type="button" className="b235-quiet" disabled={!draft.length && !persistence.reviewUnavailable?.length} onClick={resetBuild}><Icon23 name="reset" />Reset build</button>
          <button ref={reviewButton} type="button" className="c23-button" disabled={!selectedVehicle} onClick={openComparison} aria-controls={summary ? 'build-comparison' : undefined} aria-expanded={summary}>Review build</button>
        </div>
      </footer>
      <BuildPersistence236 persistence={persistence} store={store} />
      {summary && selectedVehicle && (
        <BuildComparison comparison={comparison} changes={changes} products={store.data.products} vehicle={selectedVehicle} stockModel={Boolean(spec?.file)} heading={summaryHeading} fromShop={fromShop} blocked={blocked} persistence={persistence} store={store} onClose={closeComparison} onRemove={removeFromComparison} />
      )}
      {feedback232.error && <p className="r232-build-error" role="alert">{feedback232.error}</p>}
      <BuildFeedback232 receipt={feedback232.receipt} vehicle={selectedVehicle} estimate={estimate} onClose={feedback232.close} onReview={reviewSelection} />
      <p className="c23-disclosure">Illustrative 3D and demo compatibility. Vehicle part replacement is unavailable.</p>
    </section>
  );
}
