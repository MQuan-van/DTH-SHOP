import { quoteOrder } from '../../../../shared/domain.mjs';
import { commerceAvailability } from '../../../../shared/productCommerce.mjs';
import { categoryId, isCategory } from '../../../../shared/categories.mjs';
import { explainFitment, matchingQuery } from '../catalog/fitment/fitment.logic.mjs';

export const PRODUCT_VIEW = Object.freeze({
  radius: 1.35, fov: 36, padding: 1.16, maxDpr: 1.5,
  secondsPerTurn: 32, transitionSeconds: 0.48, timeoutMs: 18000,
});
export { CATEGORY_LABELS } from '../../../../shared/categories.mjs';
const list = value => Array.isArray(value) ? value : [];
export const validPrice = value => Number.isSafeInteger(value) && value > 0 && value <= 1000000000;
export const validAccent = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#647888';
export function safeShopReturn(source) {
  if (typeof source !== 'string' || source.length > 4096 || /[\\\u0000-\u0020\u007f]/u.test(source)) return '/shop';
  try {
    const url = new URL(source, 'https://dth.invalid');
    if (!source.startsWith('/shop') || url.origin !== 'https://dth.invalid' || url.pathname !== '/shop') return '/shop';
    return `/shop${url.search}`;
  } catch { return '/shop'; }
}
export function productReturn(state) {
  if (state?.fromStudio === true) {
    const source = state.fromStudioProductHref;
    const proof = source === undefined ? {} : { fromStudioProductHref: typeof source === 'string' && /^\/products\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(source) ? source : '' };
    return { href: '/', label: 'Back to Studio', state: { fromStudio: true, ...proof } };
  }
  if (state?.fromBag === '/bag') return { href: '/bag', label: 'Back to bag', state: { fromBag: '/bag' } };
  const href = safeShopReturn(state?.fromShop);
  const build = new URLSearchParams(href.split('?')[1]).get('mode') === 'build';
  return { href, label: build ? 'Back to Build' : 'Back to parts', state: { fromShop: href } };
}
export function productBuildHref(source, product) {
  let params = new URLSearchParams(safeShopReturn(source).split('?')[1]);
  if (params.get('mode') !== 'build') params = new URLSearchParams({ mode: 'build' });
  // View build opens the current draft, even when the original link had a cloud load request.
  params.delete('savedBuild');
  // An acknowledged product handoff points at the exact SKU already in the
  // shared draft. Browsing filters must not hide it on arrival. This URL alone
  // never adds a part or enables fitted rendering.
  if (typeof product?.id === 'string' && product.id.length <= 80 &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.id) && isCategory(product.category)) {
    for (const key of ['q', 'max', 'fit', 'page']) params.delete(key);
    params.set('category', categoryId(product.category));
    params.set('spotlight', product.id);
  }
  return `/shop?${params}`;
}
export function matchingPartsHref(source) {
  const safe = safeShopReturn(source);
  const params = matchingQuery(safe.split('?')[1] || '');
  if (params.get('mode') === 'build') {
    params.set('mode', 'shop');
    params.delete('savedBuild');
  }
  return `/shop?${params}`;
}
export function validModelUrl(value) {
  // Same-origin GLB only. Meshopt and uncompressed GLB use the existing owned loader.
  return typeof value === 'string' && /^\/models\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.glb(?:\?v=[a-zA-Z0-9_-]{1,128})?$/.test(value);
}
export function productSpecs(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value).filter(([key, v]) => key && ['string', 'number', 'boolean'].includes(typeof v))
    .map(([key, v]) => [key, String(v)]);
}

/** Keep attribution text; internal generation IDs are not customer product details. */
export function productAttribution(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/(?:^|;\s*)internal job\s+[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?=\s*(?:;|$))/gi, '')
    .replace(/^;\s*/, '').trim();
}
export function purchaseState(product, vehicleId, vehicles, bag) {
  const match = explainFitment(product, vehicleId, vehicles);
  const items = list(bag);
  const lines = items.filter(item => item?.productId === product?.id && item?.vehicleId === vehicleId);
  const damaged = lines.some(item => !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 10);
  const inBag = damaged ? 10 : lines.reduce((n, item) => n + item.quantity, 0);
  const commerce = commerceAvailability(product);
  const allInBag = items.filter(item => item?.productId === product?.id).reduce((sum,item)=>sum+(Number.isSafeInteger(item?.quantity)?item.quantity:0),0);
  const remaining = Math.max(0, Math.min(10 - inBag, commerce.kind==='in_stock' ? commerce.max-allInBag : 10));
  const full = lines.length === 0 && items.length >= 20;
  const available = !!product && product.active !== false && commerce.orderable;
  const priceOK = validPrice(product?.price);
  const canAdd = available && match.canAdd && priceOK && remaining > 0 && !full && !damaged;
  let reason = '';
  if (!product || product.active === false) reason = 'This product is no longer available.';
  else if (!commerce.orderable) reason = 'This variant is out of stock.';
  else if (!priceOK) reason = 'Price unavailable. Please check the catalog again.';
  else if (!match.canAdd) reason = match.detail;
  else if (damaged) reason = 'Review this item in your bag before continuing.';
  else if (full) reason = 'Your bag has reached its 20-line limit.';
  else if (!remaining) reason = commerce.kind === 'in_stock' && allInBag >= commerce.max
    ? 'All indicative stock for this variant is already in your bag.'
    : 'Limit reached: 10 of this part per vehicle.';
  return { match, inBag, remaining, full, available, priceOK, canAdd, reason };
}
export function validatePurchase({ product, products, vehicleId, vehicles, bag, quantity }) {
  const current = list(products).find(item => item?.id === product?.id && item.active !== false);
  const state = purchaseState(current, vehicleId, vehicles, bag);
  if (!state.canAdd) throw new Error(state.reason || 'Choose a matching vehicle.');
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > state.remaining) {
    throw new Error('Choose a valid quantity within the bag limit.');
  }
  // The same domain rule as checkout, not a compatibility verdict from the 3D mesh.
  const quote = quoteOrder([{ productId: current.id, vehicleId, quantity }], list(products), list(vehicles));
  return { product: current, quantity, vehicleId, quote };
}
