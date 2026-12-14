import { CATEGORIES, categoryId } from './categories.mjs';
import { isNVXId } from './nvx.mjs';
import { validateAssemblyContract234b } from './assembly-contract234b.mjs';
import { sameAssetBinding234 } from './mounting234.mjs';

export const BUILD_SCHEMA235 = 1;
export const REPLACEMENT_LIFECYCLE235 = 'assembly-234b-v1';
const PRODUCT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const validProductId = id => typeof id === 'string' && id.length <= 80 && PRODUCT_ID.test(id);

function exactFields(value, fields) {
  return !!value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

function selectedVehicleId(value) {
  if (value === '' || value == null) return null;
  if (!isNVXId(value)) throw new TypeError('Build requires a supported NVX vehicle ID.');
  return value;
}

export function createBuild235(vehicleId = null) {
  return { schemaVersion: BUILD_SCHEMA235, vehicleId: selectedVehicleId(vehicleId), revision: 0, selections: [] };
}

/** Schema v1 is a price-free reference list. Category grouping is a shortlist policy. */
export function validateBuild235(value) {
  if (!exactFields(value, ['schemaVersion', 'vehicleId', 'revision', 'selections']) ||
    value.schemaVersion !== BUILD_SCHEMA235 || value.vehicleId !== null && !isNVXId(value.vehicleId) ||
    !Number.isSafeInteger(value.revision) || value.revision < 0 || !Array.isArray(value.selections) ||
    value.selections.length > CATEGORIES.length || value.vehicleId === null && value.selections.length) {
    throw new TypeError('Invalid Build configuration.');
  }

  const productIds = new Set();
  const categories = new Set();
  for (const ref of value.selections) {
    if (!exactFields(ref, ['productId', 'category']) || !validProductId(ref.productId) || !CATEGORIES.includes(ref.category) ||
      productIds.has(ref.productId) || categories.has(ref.category)) {
      throw new TypeError('Invalid, duplicate or conflicting Build selection.');
    }
    productIds.add(ref.productId);
    categories.add(ref.category);
  }
  return value;
}

function catalogMatches(eligible, vehicleId) {
  const matches = new Map();
  if (!vehicleId || !Array.isArray(eligible)) return matches;
  for (const product of eligible) {
    if (!validProductId(product?.id)) continue;
    const valid = product.active !== false && CATEGORIES.includes(categoryId(product.category)) &&
      Array.isArray(product.vehicleIds) && product.vehicleIds.every(id => typeof id === 'string' && id) &&
      product.vehicleIds.includes(vehicleId);
    matches.set(product.id, !matches.has(product.id) && valid ? product : null);
  }
  return matches;
}

function replaceSelections(configuration, selections) {
  if (configuration.revision === Number.MAX_SAFE_INTEGER) throw new RangeError('Build revision limit reached.');
  return { ...configuration, revision: configuration.revision + 1, selections };
}

function reconcile(value, vehicleId, matches) {
  if (value.vehicleId !== vehicleId) return createBuild235(vehicleId);
  const retained = value.selections.filter(ref => categoryId(matches.get(ref.productId)?.category) === ref.category);
  return retained.length === value.selections.length ? value : replaceSelections(value, retained);
}

/** Pass the full eligible catalog for the selected vehicle, before search/category filters. */
export function reconcileBuild235(value, { vehicleId, eligible } = {}) {
  validateBuild235(value);
  const id = selectedVehicleId(vehicleId);
  return reconcile(value, id, catalogMatches(eligible, id));
}

export function changeBuild235(value, action, { vehicleId, eligible } = {}) {
  validateBuild235(value);
  const type = action?.type;
  if (!(type === 'reset' && exactFields(action, ['type'])) &&
    !((type === 'add' || type === 'remove') && exactFields(action, ['type', 'productId']) && validProductId(action.productId))) {
    throw new TypeError('Invalid Build action.');
  }

  const id = selectedVehicleId(vehicleId);
  const matches = catalogMatches(eligible, id);
  const current = reconcile(value, id, matches);
  if (value.vehicleId !== id) return current;
  const { selections } = current;
  if (type === 'reset') return selections.length ? replaceSelections(current, []) : current;

  const selected = selections.some(ref => ref.productId === action.productId);
  if (type === 'remove') return selected ? replaceSelections(current, selections.filter(ref => ref.productId !== action.productId)) : current;

  const product = matches.get(action.productId);
  if (!product || selected) return current;
  const category = categoryId(product.category);
  return replaceSelections(current, [...selections.filter(ref => ref.category !== category), { productId: product.id, category }]);
}

/** Describe a change inside one owner/vehicle lifetime. Never persist these as saved selections. */
export function compareBuildEdits235(previous, current) {
  validateBuild235(previous);
  validateBuild235(current);
  if (previous.vehicleId !== current.vehicleId) return [];
  const before = new Map(previous.selections.map(ref => [ref.category, ref.productId]));
  const after = new Map(current.selections.map(ref => [ref.category, ref.productId]));
  return CATEGORIES.flatMap(category => {
    const fromProductId = before.get(category) ?? null;
    const toProductId = after.get(category) ?? null;
    if (fromProductId === toProductId) return [];
    const change = fromProductId && toProductId ? 'changed' : fromProductId ? 'removed' : 'added';
    return [{ category, change, fromProductId, toProductId }];
  });
}

function visualAvailability(vehicleId, { stockModelAvailable, assemblyStatus, expectedVehicleAssetKey }) {
  const preview = vehicleId && stockModelAvailable === true ? 'stock' : 'unavailable';
  const wrongVehicle = assemblyStatus?.vehicleId && assemblyStatus.vehicleId !== vehicleId;
  const wrongAsset = expectedVehicleAssetKey && assemblyStatus?.assetKey && assemblyStatus.assetKey !== expectedVehicleAssetKey;
  let reason = 'verified-replacement-required';
  if (!vehicleId) reason = 'vehicle-required';
  else if (preview === 'unavailable') reason = 'stock-model-unavailable';
  else if (wrongVehicle || wrongAsset) reason = 'asset-mismatch';
  else if (assemblyStatus?.phase === 'error') reason = 'assembly-error';
  return { preview, replacement: 'unavailable', reason };
}

const currentPrice = price => Number.isSafeInteger(price) && price >= 1 && price <= 1e9 ? price : null;

export function reviewBuild235(value, context = {}) {
  validateBuild235(value);
  const vehicleId = selectedVehicleId(context.vehicleId);
  const matches = catalogMatches(context.eligible, vehicleId);
  const configuration = reconcile(value, vehicleId, matches);
  const comparison = configuration.selections.map(ref => {
    const product = matches.get(ref.productId);
    return {
      product, category: ref.category, slotId: null, price: currentPrice(product.price), change: 'added',
      compatibility: 'catalog-demo-match', physicalFitment: 'not-assessed', visualCalibration: 'unavailable',
    };
  });
  const total = comparison.some(row => row.price === null) ? null : comparison.reduce((sum, row) => sum + row.price, 0);
  return {
    configuration, products: comparison.map(row => row.product), total,
    stock: { vehicleId, status: vehicleId ? 'original' : 'no-vehicle' },
    custom: { vehicleId, status: comparison.length ? 'selected' : 'empty' },
    comparison, visual: visualAvailability(vehicleId, context),
  };
}

/**
 * Prospective renderer capability. Supply measured bindings and approval only
 * from the active renderer. Its scope must change when the renderer or owner
 * changes. Availability still requires a successful attach before display.
 */
export function evaluateBuildReplacement235(value, { eligible, scope, runtimeContext, approval } = {}) {
  validateBuild235(value);
  const unavailable = reason => ({ available: false, reason });
  if (!approval || typeof scope !== 'symbol' || approval.scope !== scope || approval.revision !== value.revision) {
    return unavailable('stale-approval');
  }
  if (approval.mode !== 'replace' || approval.lifecycle !== REPLACEMENT_LIFECYCLE235) {
    return unavailable('unsupported-lifecycle');
  }

  const { vehicle, product, stockClassification } = runtimeContext ?? {};
  const matches = catalogMatches(eligible, value.vehicleId);
  const current = matches.get(product?.id);
  const selections = value.selections;
  if (!current || !selections.some(ref => ref.productId === current.id) ||
    selections.some(ref => categoryId(matches.get(ref.productId)?.category) !== ref.category)) {
    return unavailable('selection-mismatch');
  }
  if (vehicle?.id !== value.vehicleId || current.modelUrl !== product.assetUrl || categoryId(current.category) !== product.category ||
    !sameAssetBinding234(approval.vehicle, vehicle, 'vehicle') || !sameAssetBinding234(approval.product, product, 'product')) {
    return unavailable('asset-mismatch');
  }
  if (stockClassification === 'merged') return unavailable('unverified-replacement');

  try {
    const plan = validateAssemblyContract234b({ mode: 'replace', profile: approval.profile }, runtimeContext);
    return { available: true, reason: 'approved', slotId: plan.slotId };
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return unavailable('unverified-replacement');
  }
}
