import { categoryId } from '../../../../shared/categories.mjs';
import { changeBuild235, compareBuildEdits235, createBuild235, reviewBuild235 } from '../../../../shared/build-configuration235.mjs';
import { reviewSavedBuild236 } from '../../../../shared/saved-builds236.mjs';
import { isNVXId } from '../../../../shared/nvx.mjs';
import { explainFitment } from '../catalog/fitment/fitment.logic.mjs';

/** An explicit editor choice belongs to one signed-in/guest lifetime. It never
 * writes the Store's shopping preference, Garage default or cart. A formerly
 * available bound version remains identifiable when its catalog row is lost. */
export function editorVehicle244A(binding, { userId, identityEpoch, selectedVehicleId, catalog }) {
  if (binding?.userId === (userId || null) && binding.identityEpoch === identityEpoch && isNVXId(binding.vehicleId)) return binding.vehicleId;
  return isNVXId(selectedVehicleId) && catalog?.vehicles?.some(vehicle => vehicle.id === selectedVehicleId) ? selectedVehicleId : null;
}

export function bindEditorVehicle244A(vehicleId, { userId, identityEpoch, catalog }) {
  return isNVXId(vehicleId) && catalog?.vehicles?.some(vehicle => vehicle.id === vehicleId)
    ? { userId: userId || null, identityEpoch, vehicleId } : null;
}

/** Resume only the exact account/role after the expiry + sign-in epoch pair. */
export function resumeEditorVehicle244A(interrupted, { userId, role, identityEpoch }) {
  return interrupted && userId && interrupted.userId === userId && interrupted.role === role &&
    interrupted.draft.identityEpoch + 2 === identityEpoch && isNVXId(interrupted.draft.configuration.vehicleId)
    ? { userId, identityEpoch, vehicleId: interrupted.draft.configuration.vehicleId } : null;
}

/** The merged server/local review supplies evidence; retain only exact historical
 * references. These rows need an explicit replacement or removal before saving. */
export function unresolvedBuildRows244A(rows, configuration) {
  const refs = new Map(configuration.selections.map(row => [row.productId, row.category]));
  const states = new Set(['missing', 'inactive', 'incompatible', 'category-changed']);
  return [...new Map((Array.isArray(rows) ? rows : []).filter(row => row && refs.get(row.productId) === row.category && states.has(row.status))
    .map(row => [row.productId, { ...row }])).values()];
}

export function createBuildDraft244A({ owner, identityEpoch, vehicleId }) {
  return { owner, identityEpoch, scope: Symbol('build scope'), configuration: createBuild235(vehicleId), changes: [], saved: null, reviewUnavailable: [] };
}

/** Session expiry and the following sign-in each advance the identity epoch once. */
export function resumeBuildDraft244A(draft, context) {
  if (draft.owner !== context.owner || draft.identityEpoch + 2 !== context.identityEpoch) return null;
  return { ...draft, identityEpoch: context.identityEpoch, scope: Symbol('build scope') };
}

/** Reuse the existing Build reconciliation and retain the review rows from historical selections. */
export function reviewBuildDraft244A(previous, context) {
  const { owner, identityEpoch, catalog, catalogReady } = context;
  let draft = previous.owner === owner && previous.identityEpoch === identityEpoch ? previous : createBuildDraft244A(context);
  const comparison = reviewBuild235(draft.configuration, context);
  if (catalogReady && comparison.configuration !== draft.configuration) {
    const retained = new Set(comparison.configuration.selections.map(row => row.productId));
    const removed = draft.configuration.vehicleId
      ? reviewSavedBuild236(draft.configuration, catalog).rows.filter(row => !retained.has(row.productId))
      : [];
    draft = {
      ...draft,
      configuration: comparison.configuration,
      changes: compareBuildEdits235(draft.configuration, comparison.configuration),
      reviewUnavailable: [...new Map([...draft.reviewUnavailable, ...removed.map(row => ({
        ...row, status: row.status === 'available' ? 'incompatible' : row.status,
      }))].map(row => [row.productId, row])).values()],
    };
  }
  return { draft, comparison };
}

export function editBuildDraft244A(draft, action, context) {
  const configuration = changeBuild235(draft.configuration, action, context);
  if (configuration === draft.configuration && !(action.type === 'reset' && draft.reviewUnavailable.length)) return draft;
  const selection = action.type === 'add' ? configuration.selections.find(row => row.productId === action.productId) : null;
  const reviewUnavailable = action.type === 'reset' ? []
    : selection ? draft.reviewUnavailable.filter(row => row.category !== selection.category && row.productId !== selection.productId) : draft.reviewUnavailable;
  return { ...draft, configuration, reviewUnavailable, changes: compareBuildEdits235(draft.configuration, configuration) };
}

export const BUILD_VEHICLE_CHANGE244A = 'Changing vehicle clears the current Build draft. Continue?';

export function leavesBuildDraft244A({ configuration, saved, reviewUnavailable }, nextVehicleId) {
  if (configuration.vehicleId === (nextVehicleId || null)) return false;
  return Boolean(configuration.selections.length || reviewUnavailable.length ||
    saved && compareBuildEdits235(saved.configuration, configuration).length);
}

const unavailable = reason => ({ status: 'unavailable', reason });
const stale = () => ({ status: 'stale', reason: 'Your build has changed. Review the current selection and try again.' });

export function productBuildOffer244A(draft, context, product) {
  if (!context.catalogReady) return unavailable('The catalog is unavailable. Try again after it reloads.');
  if (context.shoppingVehicleId !== undefined && context.shoppingVehicleId !== context.vehicleId) {
    return unavailable('Your current Build uses a different vehicle. Continue it in Build Studio, or start a build for your shopping vehicle.');
  }
  // A catalog product ID identifies the exact SKU for both standalone products and variant groups.
  if (!product?.id || !context.catalog.products.includes(product) || product.active === false) {
    return unavailable('This product is no longer available in the catalog.');
  }
  const match = explainFitment(product, context.selectedVehicleId, context.catalog.vehicles);
  if (!match.canAdd || !context.vehicleId) return unavailable(match.canAdd ? 'Choose an NVX version for your build.' : match.detail);
  const { configuration, scope } = draft;
  const action = { type: 'add', productId: product.id };
  const category = categoryId(product.category);
  const existing = configuration.selections.find(row => row.category === category);
  const status = existing?.productId === product.id ? 'selected' : existing ? 'replace' : 'ready';
  // Consult the canonical contract for unsupported categories, duplicate product references and exact fitment.
  if (status !== 'selected' && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.id) || product.id.length > 80 ||
      configuration.revision >= Number.MAX_SAFE_INTEGER || changeBuild235(configuration, action, context) === configuration)) {
    return unavailable('This product is unavailable for the selected build.');
  }
  const previous = status === 'replace' ? context.eligible.find(item => item.id === existing.productId) : null;
  return { status, previous, product, scope, vehicleId: context.vehicleId, revision: configuration.revision, catalogEpoch: context.catalogEpoch };
}

export function addProductToBuild244A(draft, context, offer, confirmedReplacementId = null) {
  if (!offer?.product || offer.scope !== draft.scope || offer.vehicleId !== context.vehicleId || offer.catalogEpoch !== context.catalogEpoch) {
    return { draft, result: stale() };
  }
  const current = productBuildOffer244A(draft, context, offer.product);
  if (current.status === 'selected' || current.status === 'unavailable') return { draft, result: current };
  if (offer.revision !== current.revision) return { draft, result: stale() };
  if (current.status === 'replace' && (!current.previous || current.previous.id !== confirmedReplacementId)) {
    return { draft, result: { status: 'confirmation-required', reason: 'Confirm the part this selection will replace.' } };
  }
  const next = editBuildDraft244A(draft, { type: 'add', productId: current.product.id }, context);
  return next === draft
    ? { draft, result: unavailable('The build did not accept this product.') }
    : { draft: next, result: { status: current.status === 'replace' ? 'replaced' : 'added' } };
}
