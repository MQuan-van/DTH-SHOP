import { validateBuild235, reviewBuild235 } from './build-configuration235.mjs';
import { categoryId } from './categories.mjs';

export const SAVED_BUILD_NAME_MAX236 = 80;
export const SAVED_BUILD_DESCRIPTION_MAX236 = 500;
export const SAVED_BUILD_REQUEST_KEY_MIN236 = 8;
export const SAVED_BUILD_REQUEST_KEY_MAX236 = 80;
export const isSavedBuildRequestKey236 = value => typeof value === 'string' &&
  value.length >= SAVED_BUILD_REQUEST_KEY_MIN236 && value.length <= SAVED_BUILD_REQUEST_KEY_MAX236 && /^[a-zA-Z0-9-]+$/.test(value);
export const isSavedBuildId236 = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);

export function savedBuildHref236(id) {
  if (!isSavedBuildId236(id)) throw new TypeError('Invalid saved build ID.');
  return `/shop?mode=build&savedBuild=${id}`;
}

/** Keep the existing Build v1 schema and detach the persisted references from their input. */
export function validateSavedBuildConfiguration236(value) {
  const build = validateBuild235(value);
  if (!build.vehicleId) throw new TypeError('Choose an NVX version before saving a build.');
  return {
    schemaVersion: build.schemaVersion,
    vehicleId: build.vehicleId,
    revision: build.revision,
    selections: build.selections.map(({ productId, category }) => ({ productId, category })),
  };
}

/** Resolve historical references without guessing substitutes or reusing historical prices. */
export function reviewSavedBuild236(value, { products, vehicles } = {}) {
  const saved = validateSavedBuildConfiguration236(value);
  const vehicleAvailable = Array.isArray(vehicles) && vehicles.some(vehicle => vehicle?.id === saved.vehicleId);
  const referenced = new Set(saved.selections.map(ref => ref.productId));
  const catalog = new Map();
  for (const product of Array.isArray(products) ? products : []) {
    if (referenced.has(product?.id)) catalog.set(product.id, catalog.has(product.id) ? null : product);
  }
  const eligible = [];
  const rows = saved.selections.map(({ productId, category }) => {
    const product = catalog.get(productId);
    let status = 'available';
    if (!product) status = 'missing';
    else if (product.active === false) status = 'inactive';
    else if (categoryId(product.category) !== category) status = 'category-changed';
    else if (!vehicleAvailable || !Array.isArray(product.vehicleIds) ||
      !product.vehicleIds.every(id => typeof id === 'string' && id) || !product.vehicleIds.includes(saved.vehicleId)) status = 'incompatible';
    if (status === 'available') eligible.push(product);
    return { productId, category, name: typeof product?.name === 'string' && product.name.trim() ? product.name : productId, status };
  });
  // A loaded copy begins a new local editing lifetime. The saved record's revision
  // is independent and remains the concurrency token for the next API write.
  const current = reviewBuild235({ ...saved, revision: 0 }, { vehicleId: saved.vehicleId, eligible });
  const prices = new Map(current.comparison.map(row => [row.product.id, row.price]));
  const total = vehicleAvailable && rows.every(row => row.status === 'available') ? current.total : null;
  return { configuration: current.configuration, vehicleAvailable, rows: rows.map(row => ({ ...row, price: prices.get(row.productId) ?? null })), total };
}

const ROW_STATUSES = new Set(['available', 'missing', 'inactive', 'incompatible', 'category-changed']);
const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

/** Reject partial or inconsistent API responses before exposing a record to the account UI. */
export function readSavedBuild236(record, expectedId) {
  const invalid = () => new TypeError('The saved build response could not be read. Refresh and try again.');
  if (!isSavedBuildId236(record?.id) || expectedId !== undefined && expectedId !== record.id ||
    typeof record.name !== 'string' || !record.name.trim() || record.name.length > SAVED_BUILD_NAME_MAX236 ||
    typeof record.description !== 'string' || record.description.length > SAVED_BUILD_DESCRIPTION_MAX236 ||
    !Number.isSafeInteger(record.revision) || record.revision < 0 || !timestamp(record.createdAt) || !timestamp(record.updatedAt)) throw invalid();

  const configuration = validateSavedBuildConfiguration236(record.configuration);
  const { id, name, description, revision, createdAt, updatedAt } = record;
  const view = { id, name, description, revision, createdAt, updatedAt, configuration };
  if (record.catalogReview === undefined) return view;

  const { vehicleAvailable, rows, total } = record.catalogReview ?? {};
  if (typeof vehicleAvailable !== 'boolean' || !Array.isArray(rows) || rows.length !== configuration.selections.length) throw invalid();
  const references = new Map(configuration.selections.map(ref => [ref.productId, ref.category]));
  const checked = Array.from(rows, row => {
    if (!row || !references.has(row.productId) || references.get(row.productId) !== row.category ||
      typeof row.name !== 'string' || !row.name.trim() || !ROW_STATUSES.has(row.status) ||
      (row.status === 'available' && !vehicleAvailable) ||
      (row.price !== null && (row.status !== 'available' || !Number.isSafeInteger(row.price) || row.price < 1 || row.price > 1e9))) throw invalid();
    references.delete(row.productId);
    return { productId: row.productId, category: row.category, name: row.name, status: row.status, price: row.price };
  });
  const expectedTotal = vehicleAvailable && checked.every(row => row.price !== null)
    ? checked.reduce((sum, row) => sum + row.price, 0) : null;
  if (total !== expectedTotal) throw invalid();
  return { ...view, catalogReview: { vehicleAvailable, rows: checked, total } };
}
