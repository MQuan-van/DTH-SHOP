import { CATEGORIES22H2, catalog22H2, bindProduct22H2, href22H2 } from '../studio22h2/studio22h2.logic.mjs';
import { filterStudioSuspension22H2 } from '../studio22h2/studioSuspensionCatalog.mjs';

export const INDUSTRIAL_CATEGORIES = CATEGORIES22H2;
/** Same published/active/category policy as Studio. Keep missing-model records explicit.
 * Suspension's existing display policy is unchanged; binary validation stays in the loader. */
export function industrialCatalog(records, binding) {
  return filterStudioSuspension22H2(catalog22H2(records))
    .map(product => bindProduct22H2(product, binding))
    .sort((a, b) => Number(a.modelUrl?.startsWith('/models/dth-demo/') || false)
      - Number(b.modelUrl?.startsWith('/models/dth-demo/') || false));
}
export function industrialSelection(products, category, requestedId) {
  const list = products.filter(product => product.category === category);
  const product = list.find(item => item.id === requestedId) || list[0] || null;
  return { list, product, index: product ? list.indexOf(product) : -1 };
}
export function stepIndustrialProduct(list, currentId, direction) {
  if (!list.length || ![-1, 1].includes(direction)) return null;
  const index = Math.max(0, list.findIndex(product => product.id === currentId));
  return list[(index + direction + list.length) % list.length].id;
}
export const industrialShopHref = href22H2;
export const acceptsIndustrialStatus = (productId, status) => !!productId && status?.productId === productId;
export function industrialFacts(product) {
  const facts = [];
  if (typeof product?.finish === 'string' && product.finish.trim()) facts.push(['Finish', product.finish]);
  for (const [key, value] of Object.entries(product?.specs || {})) {
    if (typeof value === 'string' || typeof value === 'number' && Number.isFinite(value)) facts.push([key, String(value)]);
  }
  return facts;
}
export function industrialPrice(product) {
  return Number.isSafeInteger(product?.price) && product.price >= 0 && product.currency === 'VND'
    ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(product.price)
    : null;
}
