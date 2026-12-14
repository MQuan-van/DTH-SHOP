// DTH Shop Product UX17 — scoped presentation integration.
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useOutletContext } from 'react-router-dom';
import { formatMoney } from '../../../../shared/domain.mjs';
import { commerceAvailability } from '../../../../shared/productCommerce.mjs';
import './productCommerce.css';
import { useStore } from '../useStore';
import { useBuildDraft244A } from '../discovery174/BuildDraft244A';
import BuildAddAction244A from '../discovery174/BuildAddAction244A';
import FitmentStatus from '../catalog/fitment/FitmentStatus';
import { vehicleCaption } from '../catalog/fitment/fitment.logic.mjs';
import { useExperiencePolicy } from '../../experience/interaction/useExperiencePolicy';
import ProductMedia from './ProductMedia';
import ProductRecommendations from './recommendations/ProductRecommendations';
import { animateBagFeedback, useProductActivity, useProductEntrance } from './useProductMotion';
import { CATEGORY_LABELS, matchingPartsHref, productAttribution, productBuildHref, productReturn, productSpecs, purchaseState, validatePurchase, validAccent, validPrice } from './productDecision.logic.mjs';
import styles from './ProductDecision.module.css';
import Disclosure from '../ux17/Disclosure';
import '../ux17/commerce17.css';
import '../discovery174/premium-shop.css';
import { useScrollReveals19 } from '../../experience/scroll19/useScrollReveals19.js';

export default function ProductDecisionPage({ product }) {
  const store = useStore(), { chooseVehicle } = useOutletContext();
  const build = useBuildDraft244A();
  const location = useLocation(), navigate = useNavigate();
  const navigationType = useNavigationType();
  const root = useRef(null), heading = useRef(null), buyButton = useRef(null);
  const latch = useRef(false), releaseTimer = useRef(null), cancelFeedback = useRef(() => {}), focusDone = useRef(false);
  const bagHelpId = useId(), buildHelpId = useId();
  const fitmentId = 'dth-product-buying';
  const policy = useExperiencePolicy();
  const [paused, setPaused] = useState(false), [quantity, setQuantity] = useState(1);
  const [error, setError] = useState(''), [receipt, setReceipt] = useState(null), [cooldown, setCooldown] = useState(false);
  const { active, blocked } = useProductActivity(root);
  const motion = !paused && !policy.reduced;
  const state = purchaseState(product, store.vehicleId, store.data.vehicles, store.bag);
  const origin = productReturn(location.state);
  const fromShop = origin.state.fromShop;
  const alternatives = matchingPartsHref(fromShop);
  const offer = build.offer(product);
  const selected = offer.status === 'selected';
  const decisionScope = `${store.getIdentityEpoch()}:${store.vehicleId}:${product.id}`;
  const currentReceipt = receipt?.scope === decisionScope ? receipt : null;
  const specs = productSpecs(product.specs);
  const compatibleVehicles = store.data.vehicles.filter(v => Array.isArray(product.vehicleIds) && product.vehicleIds.includes(v.id));
  const description = typeof product.description === 'string' ? product.description.trim() : '';
  const attribution = productAttribution(product.assetLicense);
  const commerce = commerceAvailability(product);
  const availability = commerce.kind === 'demo' ? '' : commerce.kind === 'preorder' ? 'Pre-order' : commerce.orderable ? 'In stock' : 'Out of stock';
  const variants = product.variantGroup ? store.data.products.filter(item => item.active !== false && item.variantGroup === product.variantGroup && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug || ''))
    .sort((a,b)=>(a.finish||'').localeCompare(b.finish||'')) : [];
  useProductEntrance(root, motion && active, product.id);
  useScrollReveals19(root, { enabled: motion && !policy.saveData, compact: policy.compact, contentKey: product.id });
  useEffect(() => {
    setQuantity(1); setReceipt(null); setError('');
    setCooldown(false);
    clearTimeout(releaseTimer.current); latch.current = false; cancelFeedback.current();
    // Explicitly preserves every vehicle stored on existing bag lines.
  }, [decisionScope]);
  useEffect(() => { setQuantity(q => Math.max(1, Math.min(q, state.remaining))); }, [state.remaining]);
  useEffect(() => {
    if (!active || !motion) cancelFeedback.current();
  }, [active, motion]);
  useEffect(() => {
    if (!blocked && navigationType !== 'POP' && !focusDone.current) {
      heading.current?.focus({ preventScroll: true });
      focusDone.current = true;
    }
  }, [blocked, navigationType]);
  useEffect(() => {
    // Runs after the outer shell's title reset, without repeatedly writing on model frames.
    const previous = document.title;
    const frame = requestAnimationFrame(() => { document.title = `${product.name} — DTH Parts Studio`; });
    return () => { cancelAnimationFrame(frame); document.title = previous; };
  }, [product.name]);
  useEffect(() => () => { clearTimeout(releaseTimer.current); cancelFeedback.current(); latch.current = false; }, []);
  function changeQuantity(value) {
    const next = Number(value);
    if (Number.isSafeInteger(next) && next >= 1 && next <= state.remaining) { setQuantity(next); setReceipt(null); setError(''); }
  }
  function buy(event) {
    event.preventDefault();
    if (blocked || latch.current) return;
    setError('');
    if (!state.match.canAdd) { if (state.available && state.priceOK) chooseVehicle(); return; }
    try {
      const checked = validatePurchase({ product, products: store.data.products, vehicleId: store.vehicleId,
        vehicles: store.data.vehicles, bag: store.bag, quantity });
      latch.current = true;
      if (!store.add(checked.product, checked.vehicleId, checked.quantity)) {
        latch.current = false; setError('Could not add this part. Check your vehicle and bag limits.'); return;
      }
      // Success is shown only after the existing store accepts the operation.
      setReceipt({ scope: decisionScope, name: checked.product.name, quantity: checked.quantity, vehicle: state.match.vehicleLabel });
      setQuantity(1); setCooldown(true);
      cancelFeedback.current(); cancelFeedback.current = animateBagFeedback(buyButton.current, motion && active);
      clearTimeout(releaseTimer.current);
      releaseTimer.current = setTimeout(() => { latch.current = false; setCooldown(false); }, 550);
    } catch (e) { latch.current = false; setError(e.message || 'Unable to add this product.'); }
  }
  const buttonLabel = !state.available || !state.priceOK ? 'Unavailable' : !state.match.canAdd ? 'Choose matching vehicle'
    : !state.remaining || state.full ? 'Bag limit reached' : currentReceipt && cooldown ? 'Added to bag' : commerce.kind === 'preorder' ? 'Add pre-order to bag' : 'Add to bag';
  const bagHelp = !state.canAdd && (state.match.canAdd || !state.available || !state.priceOK) ? state.reason : '';
  const buildHelp = offer.status === 'unavailable' ? offer.reason : '';
  return <section ref={root} className={`${styles.page} p24-product`} data-premium-product data-product-detail data-scroll19-product data-product-ux="17" data-motion={motion ? 'on' : 'off'}>
    <div className={styles.container} data-ux17-container>
      <div className={styles.navigation}>
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link to={origin.href} state={origin.state}>{origin.label}</Link><span aria-hidden="true">/</span><span aria-current="page">{product.name}</span>
        </nav>
        <a href={`#${fitmentId}`} className={styles.decisionJump}>Fit &amp; actions</a>
        <button type="button" disabled={policy.reduced} aria-pressed={motion} onClick={() => setPaused(v => !v)}>
          {policy.reduced ? 'Reduced motion' : motion ? 'Pause motion' : 'Play motion'}</button>
      </div>
      <div className={styles.hero}>
        <header className={styles.identity} data-product-enter>
          <p className={styles.eyebrow}>{CATEGORY_LABELS[product.category] || 'Parts collection'}</p>
          <h1 ref={heading} tabIndex={-1}>{product.name}</h1>
          <p className={styles.price}>{state.priceOK ? formatMoney(product.price) : 'Price unavailable'}</p>
          <div className={styles.finishRow}>
            {product.finish && <p className={styles.finish}><i style={{ backgroundColor: validAccent(product.accent) }} aria-hidden="true"/>{product.finish}</p>}
          </div>
        </header>
        <div className={styles.mediaColumn} data-scroll19-media data-product-enter>
          <ProductMedia key={`${product.id}:${product.modelUrl}`} product={product} motion={motion} policy={policy}/>
        </div>
        <div className={styles.information}>
          {variants.length > 1 && <nav aria-label="Choose product variant" className={styles.variants}>
            <div className="dth-color-variants">{variants.map(item => (
              <Link key={item.id} to={`/products/${item.slug}`} state={origin.state} aria-current={item.id === product.id ? 'page' : undefined}>
                <i style={{ backgroundColor: validAccent(item.accent) }} aria-hidden="true"/>
                <span>{item.finish || item.name}<small>{validPrice(item.price) ? formatMoney(item.price) : 'Price unavailable'}</small></span>
              </Link>
            ))}</div>
          </nav>}
          <div id={fitmentId} className={styles.fitmentPanel}>
            <FitmentStatus concise product={product} vehicleId={store.vehicleId} vehicles={store.data.vehicles}
              motion={motion && active} onChooseVehicle={chooseVehicle} onExploreMatches={() => navigate(alternatives)}/>
          </div>
          {availability && <div className={styles.availability} data-availability={commerce.kind}>
            <strong>{availability}</strong>{commerce.kind === 'preorder' && <p>{commerce.detail}</p>}
          </div>}
          <section aria-label="Product actions">
            <form className={styles.purchase} onSubmit={buy}>
              <div className={styles.quantityRow}><label htmlFor="dth-product-quantity">Quantity</label>
                <div className={styles.quantityControl} data-p24-quantity-control>
                  <button type="button" disabled={!state.canAdd || quantity <= 1 || cooldown} aria-label="Decrease quantity" onClick={() => changeQuantity(quantity - 1)}>−</button>
                  <select id="dth-product-quantity" value={quantity} disabled={!state.canAdd || cooldown} onChange={e => changeQuantity(e.target.value)}>
                    {Array.from({ length: Math.max(1, state.remaining) }, (_,i) => <option key={i+1} value={i+1}>{i+1}</option>)}
                  </select>
                  <button type="button" disabled={!state.canAdd || quantity >= state.remaining || cooldown} aria-label="Increase quantity" onClick={() => changeQuantity(quantity + 1)}>+</button>
                </div>
              </div>
              <div className={styles.actionButtons}>
                <button ref={buyButton} className={styles.addButton} type="submit"
                  aria-describedby={bagHelp ? bagHelpId : !state.match.canAdd ? fitmentId : undefined}
                  disabled={blocked || cooldown || !state.available || !state.priceOK || (state.match.canAdd && !state.canAdd)}>
                  {buttonLabel}
                </button>
                <BuildAddAction244A product={product} fromShop={fromShop} onChooseVehicle={chooseVehicle}
                  className={styles.buildButton} label="Add to build" blocked={blocked}
                  describedBy={buildHelp ? buildHelpId : !state.match.canAdd ? fitmentId : undefined} />
              </div>
              {bagHelp && <p id={bagHelpId} className={styles.formHelp}>{bagHelp}</p>}
              {buildHelp && <p id={buildHelpId} className={styles.formHelp}>{buildHelp}</p>}
              <div className={styles.confirmation} role="status" aria-atomic="true">
                {currentReceipt && <><p><strong>{currentReceipt.quantity} × {currentReceipt.name}</strong> added for {currentReceipt.vehicle}.</p><Link to="/bag">View bag</Link></>}
              </div>
              <div className={styles.confirmation} role="status" aria-atomic="true">
                {selected && <><p>Selected for the {state.match.vehicle?.model || 'current NVX'} draft.</p><Link to={productBuildHref(fromShop, product)}>View build</Link></>}
              </div>
              {error && <p className={styles.error} role="alert">{error}</p>}
            </form>
          </section>
        </div>
      </div>
      <section className={styles.details} aria-label="Product details" data-scroll19-reveal="details">
        {(description || attribution) && <div id="dth-product-about">
          <h2>Details</h2>
          {description && <p>{description}</p>}
          {attribution && <small>{attribution}</small>}
        </div>}
        <div id="dth-product-fitment">
          <h2>Vehicle compatibility</h2>
          {compatibleVehicles.length ? <ul className={styles.vehicleList}>{compatibleVehicles.map(v => (
            <li key={v.id}><span>{vehicleCaption(v)}</span>{store.vehicleId === v.id && <strong>Selected</strong>}</li>
          ))}</ul> : <p>{Array.isArray(product.vehicleIds) && product.vehicleIds.length === 0
            ? 'This product is not listed for any catalog vehicle.'
            : 'Vehicle compatibility has not been confirmed in the catalog.'}</p>}
          <small>Confirm fitment before installation.</small>
        </div>
        {specs.length > 0 && <Disclosure id="dth-product-specs" title="Specifications" motion={motion}>
          <dl className={styles.specs}>{specs.map(([key,value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        </Disclosure>}
      </section>
      <div data-scroll19-reveal="recommendations">
        <ProductRecommendations product={product} products={store.data.products} vehicles={store.data.vehicles}
          vehicleId={store.vehicleId} fromShop={fromShop} onChooseVehicle={chooseVehicle} motion={motion}/>
      </div>
    </div>
  </section>;
}
