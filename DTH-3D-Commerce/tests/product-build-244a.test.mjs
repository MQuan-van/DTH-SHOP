import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProducts } from '../frontend/src/shop/discovery174/discovery.logic.mjs';
import { addProductToBuild244A, createBuildDraft244A, editBuildDraft244A, leavesBuildDraft244A, productBuildOffer244A, resumeBuildDraft244A, reviewBuildDraft244A } from '../frontend/src/shop/discovery174/buildDraft244A.logic.mjs';

const v2 = 'yamaha-nvx-v2', v3 = 'yamaha-nvx-v3';
const item = (id, category, extra = {}) => ({ id, name: id, active: true, category, vehicleIds: [v2], price: 200, ...extra });
const gold = item('ohlins-ttx-gold', 'suspension', { variantGroup: 'ohlins-ttx' });
const black = item('ohlins-ttx-black', 'suspension', { variantGroup: 'ohlins-ttx' });
const brake = item('demo-brake', 'brakes');
const rim = item('demo-rim', 'rims');
const nonmatch = item('wrong-nvx-shock', 'suspension', { vehicleIds: [v3] });
const unknown = item('unknown-fit-shock', 'suspension', { vehicleIds: null });
const catalog = { vehicles: [{ id: v2 }, { id: v3 }], products: [gold, black, brake, rim, nonmatch, unknown] };
function context({ vehicleId = v2, selectedVehicleId = vehicleId, identityEpoch = 1, catalogEpoch = 1, data = catalog, catalogReady = true } = {}) {
  return {
    owner: JSON.stringify(['demo-user', vehicleId]), identityEpoch, catalogEpoch, catalog: data, catalogReady, vehicleId, selectedVehicleId,
    eligible: buildProducts(data.products, data.vehicles, vehicleId),
  };
}
const ids = draft => draft.configuration.selections.map(row => row.productId);
const edit = (draft, product, ctx) => editBuildDraft244A(draft, { type: 'add', productId: product.id }, ctx);

test('product detail adds the exact variant to the existing Build configuration and duplicate clicks are idempotent', () => {
  const ctx = context();
  const current = edit(createBuildDraft244A(ctx), brake, ctx);
  const offer = productBuildOffer244A(current, ctx, gold);
  assert.equal(offer.status, 'ready');
  const outcome = addProductToBuild244A(current, ctx, offer);
  assert.equal(outcome.result.status, 'added');
  assert.deepEqual(ids(outcome.draft), [brake.id, gold.id]);
  assert.deepEqual(ids(current), [brake.id]);
  assert.equal(outcome.draft.scope, current.scope);
  assert.equal(outcome.draft.configuration.vehicleId, v2);
  const duplicate = addProductToBuild244A(outcome.draft, ctx, offer);
  assert.equal(duplicate.result.status, 'selected');
  assert.equal(duplicate.draft, outcome.draft);
  assert.deepEqual(reviewBuildDraft244A(duplicate.draft, ctx).comparison.products, [brake, gold]);
});

test('replacing a category requires the exact selected SKU and retains an opened cloud build as the base record', () => {
  const ctx = context();
  const current = edit(edit(createBuildDraft244A(ctx), brake, ctx), gold, ctx);
  current.saved = { id: 'fixture', configuration: current.configuration, revision: 9 };
  const replacement = productBuildOffer244A(current, ctx, black);
  assert.equal(replacement.status, 'replace');
  assert.equal(replacement.previous, gold);
  for (const confirmation of [null, brake.id, black.id]) {
    const refused = addProductToBuild244A(current, ctx, replacement, confirmation);
    assert.equal(refused.result.status, 'confirmation-required');
    assert.equal(refused.draft, current);
  }
  const accepted = addProductToBuild244A(current, ctx, replacement, gold.id);
  assert.equal(accepted.result.status, 'replaced');
  assert.deepEqual(ids(accepted.draft), [brake.id, black.id]);
  assert.equal(accepted.draft.saved, current.saved);
  assert.deepEqual(accepted.draft.saved.configuration.selections, current.configuration.selections);
  assert.deepEqual(accepted.draft.changes, [{ category: 'suspension', change: 'changed', fromProductId: gold.id, toProductId: black.id }]);
});

test('replacement confirmations from stale draft, catalog, identity or vehicle snapshots cannot edit the active Build', () => {
  const ctx = context();
  const current = edit(createBuildDraft244A(ctx), gold, ctx);
  const offer = productBuildOffer244A(current, ctx, black);
  const changedCatalog = context({ catalogEpoch: 2 });
  const changedOwner = context({ identityEpoch: 2 });
  const changedVehicle = context({ vehicleId: v3 });
  for (const [draft, next] of [
    [edit(current, rim, ctx), ctx], [current, changedCatalog],
    [reviewBuildDraft244A(current, changedOwner).draft, changedOwner],
    [reviewBuildDraft244A(current, changedVehicle).draft, changedVehicle],
  ]) {
    const result = addProductToBuild244A(draft, next, offer, gold.id);
    assert.equal(result.result.status, 'stale');
    assert.equal(result.draft, draft);
  }
});

test('product handoff gates unselected, incompatible, unknown, inactive and duplicate catalog identities', () => {
  const refuted = item('inactive', 'suspension', { active: false });
  const duplicate = { ...gold, name: 'Duplicate product ID' };
  for (const [ctx, product, message] of [
    [context({ vehicleId: null }), gold, /Choose a demo vehicle/],
    [context(), nonmatch, /not listed/],
    [context(), unknown, /no usable compatibility/],
    [context({ data: { ...catalog, products: [...catalog.products, refuted] } }), refuted, /no longer available/],
    [context({ data: { ...catalog, products: [...catalog.products, duplicate] } }), gold, /unavailable for the selected build/],
    [context({ catalogReady: false }), gold, /catalog is unavailable/],
  ]) {
    const offer = productBuildOffer244A(createBuildDraft244A(ctx), ctx, product);
    assert.equal(offer.status, 'unavailable');
    assert.match(offer.reason, message);
  }
});

test('catalog refresh retains draft until reconciliation, and a vehicle change warns even for cleared saved selections', () => {
  const ctx = context();
  const existing = edit(createBuildDraft244A(ctx), gold, ctx);
  existing.saved = { configuration: existing.configuration };
  const missing = { ...catalog, products: catalog.products.filter(item => item !== gold) };
  const loading = context({ data: missing, catalogReady: false });
  assert.equal(reviewBuildDraft244A(existing, loading).draft, existing);
  const reviewed = reviewBuildDraft244A(existing, context({ data: missing })).draft;
  assert.deepEqual(ids(reviewed), []);
  assert.equal(reviewed.reviewUnavailable[0].productId, gold.id);
  const reset = editBuildDraft244A(existing, { type: 'reset' }, ctx);
  assert.equal(leavesBuildDraft244A(reset, v2), false);
  assert.equal(leavesBuildDraft244A(reset, v3), true);
  assert.equal(leavesBuildDraft244A(reset, ''), true);
  assert.equal(leavesBuildDraft244A(createBuildDraft244A(ctx), v3), false);
});

test('resuming after expiry retains the exact draft only for the next sign-in of its account and vehicle', () => {
  const original = context();
  const draft = edit(createBuildDraft244A(original), gold, original);
  const offer = productBuildOffer244A(draft, original, black);
  const next = context({ identityEpoch: 3 });
  const restored = resumeBuildDraft244A(draft, next);
  assert.deepEqual(ids(restored), [gold.id]);
  assert.equal(restored.configuration.vehicleId, v2);
  assert.notEqual(restored.scope, draft.scope);
  assert.equal(addProductToBuild244A(restored, next, offer, gold.id).result.status, 'stale');
  assert.equal(resumeBuildDraft244A(draft, { ...next, owner: JSON.stringify(['other-user', v2]) }), null);
  assert.equal(resumeBuildDraft244A(draft, context({ vehicleId: v3, identityEpoch: 3 })), null);
  assert.equal(resumeBuildDraft244A(draft, context({ identityEpoch: 5 })), null);
});
