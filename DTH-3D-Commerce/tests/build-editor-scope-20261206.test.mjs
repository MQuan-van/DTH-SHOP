import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProducts } from '../frontend/src/shop/discovery174/discovery.logic.mjs';
import { addProductToBuild244A, bindEditorVehicle244A, createBuildDraft244A, editBuildDraft244A, editorVehicle244A,
  productBuildOffer244A, resumeBuildDraft244A, resumeEditorVehicle244A, reviewBuildDraft244A, unresolvedBuildRows244A } from '../frontend/src/shop/discovery174/buildDraft244A.logic.mjs';

const v2 = 'yamaha-nvx-v2', v3 = 'yamaha-nvx-v3';
const shock = { id: 'shock', name: 'Shock', category: 'suspension', active: true, price: 200, vehicleIds: [v2, v3] };
const replacement = { ...shock, id: 'replacement-shock', name: 'Replacement' };
const catalog = { vehicles: [{ id: v2 }, { id: v3 }], products: [shock, replacement] };
const session = { userId: 'A', identityEpoch: 1, selectedVehicleId: v3, catalog };
function context({ userId = 'A', identityEpoch = 1, vehicleId = v2, shoppingVehicleId = v2, data = catalog } = {}) {
  return { owner: JSON.stringify([userId, vehicleId]), identityEpoch, catalogEpoch: 1, catalogReady: true,
    vehicleId, selectedVehicleId: vehicleId, shoppingVehicleId, catalog: data, eligible: buildProducts(data.products, data.vehicles, vehicleId) };
}

test('explicit editor binding preserves the target independently of the shopping choice and is owner/epoch scoped', () => {
  const binding = bindEditorVehicle244A(v2, session);
  assert.deepEqual(binding, { userId: 'A', identityEpoch: 1, vehicleId: v2 });
  assert.equal(editorVehicle244A(binding, session), v2);
  assert.equal(editorVehicle244A(binding, { ...session, selectedVehicleId: '' }), v2);
  assert.equal(editorVehicle244A(binding, { ...session, userId: 'B' }), v3);
  assert.equal(editorVehicle244A(binding, { ...session, identityEpoch: 2 }), v3);
  assert.equal(session.selectedVehicleId, v3);
  assert.equal(bindEditorVehicle244A('invented-vehicle', session), null);
});

test('a bound version disappearing later remains identifiable and never falls back to another model', () => {
  const binding = bindEditorVehicle244A(v2, session);
  const data = { ...catalog, vehicles: [{ id: v3 }] };
  assert.equal(bindEditorVehicle244A(v2, { ...session, catalog: data }), null);
  assert.equal(editorVehicle244A(binding, { ...session, catalog: data }), v2);
  const ctx = context();
  const selected = editBuildDraft244A(createBuildDraft244A(ctx), { type: 'add', productId: shock.id }, ctx);
  const reviewed = reviewBuildDraft244A(selected, context({ data }));
  assert.equal(reviewed.draft.configuration.vehicleId, v2);
  assert.deepEqual(reviewed.draft.configuration.selections, []);
  assert.equal(reviewed.draft.reviewUnavailable[0].productId, shock.id);
});

test('storefront offers and stale confirmed offers cannot add to a different bound editor vehicle', () => {
  const ctx = context();
  const draft = createBuildDraft244A(ctx), offer = productBuildOffer244A(draft, ctx, shock);
  assert.equal(offer.status, 'ready');
  const shoppingElsewhere = context({ shoppingVehicleId: v3 });
  assert.equal(productBuildOffer244A(draft, shoppingElsewhere, shock).status, 'unavailable');
  const result = addProductToBuild244A(draft, shoppingElsewhere, offer);
  assert.equal(result.result.status, 'unavailable');
  assert.equal(result.draft, draft);
  // Direct Build controls intentionally edit their own editor context.
  assert.equal(editBuildDraft244A(draft, { type: 'add', productId: shock.id }, shoppingElsewhere).configuration.selections[0].productId, shock.id);
});

test('same-account expiry resume restores the editor target even when shopping differs, but rejects other identities', () => {
  const ctx = context({ shoppingVehicleId: v3 });
  const draft = editBuildDraft244A(createBuildDraft244A(ctx), { type: 'add', productId: shock.id }, ctx);
  const interrupted = { userId: 'A', role: 'customer', draft };
  const binding = resumeEditorVehicle244A(interrupted, { userId: 'A', role: 'customer', identityEpoch: 3 });
  assert.deepEqual(binding, { userId: 'A', identityEpoch: 3, vehicleId: v2 });
  const restored = resumeBuildDraft244A(draft, context({ identityEpoch: 3, shoppingVehicleId: v3 }));
  assert.deepEqual(restored.configuration.selections, draft.configuration.selections);
  assert.notEqual(restored.scope, draft.scope);
  for (const next of [{ userId: 'B', role: 'customer', identityEpoch: 3 }, { userId: 'A', role: 'admin', identityEpoch: 3 },
    { userId: 'A', role: 'customer', identityEpoch: 4 }, { role: 'customer', identityEpoch: 3 }]) {
    assert.equal(resumeEditorVehicle244A(interrupted, next), null);
  }
});

test('merged remote unavailable evidence is retained only for exact historical refs and explicit replacement resolves its category', () => {
  const ctx = context(), historical = { ...createBuildDraft244A(ctx).configuration,
    selections: [{ productId: shock.id, category: 'suspension' }] };
  const rows = [{ productId: shock.id, category: 'suspension', name: 'Previously saved shock', status: 'inactive', price: null },
    { productId: 'unrelated', category: 'suspension', name: 'Unknown', status: 'missing' },
    { productId: shock.id, category: 'brakes', name: 'Wrong category', status: 'missing' }];
  const unresolved = unresolvedBuildRows244A(rows, historical);
  assert.deepEqual(unresolved, [rows[0]]);
  assert.notEqual(unresolved[0], rows[0]);
  const opened = { ...createBuildDraft244A(ctx), saved: { id: 'existing', configuration: historical }, reviewUnavailable: unresolved };
  const edited = editBuildDraft244A(opened, { type: 'add', productId: replacement.id }, ctx);
  assert.equal(edited.reviewUnavailable.length, 0);
  assert.equal(edited.saved, opened.saved);
  assert.deepEqual(edited.saved.configuration.selections, historical.selections);
});

test('explicit reset clears an unresolved-only editing draft without altering its historical saved record', () => {
  const ctx = context(), empty = createBuildDraft244A(ctx);
  const historical = { ...empty.configuration, selections: [{ productId: shock.id, category: shock.category }] };
  const saved = { id: 'existing', configuration: historical, revision: 4 };
  const draft = { ...empty, saved, reviewUnavailable: [{ productId: shock.id, category: shock.category, status: 'missing', name: shock.name }] };
  const reset = editBuildDraft244A(draft, { type: 'reset' }, ctx);
  assert.notEqual(reset, draft);
  assert.equal(reset.configuration, draft.configuration);
  assert.equal(reset.scope, draft.scope);
  assert.deepEqual(reset.reviewUnavailable, []);
  assert.equal(reset.saved, saved);
  assert.deepEqual(saved.configuration.selections, historical.selections);
  assert.equal(draft.reviewUnavailable.length, 1);
  assert.equal(editBuildDraft244A(reset, { type: 'reset' }, ctx), reset);
});

test('explicitly choosing a moved SKU repairs its old category reference without changing the historical snapshot', () => {
  const moved = { ...shock, category: 'rims' }, ctx = context({ data: { ...catalog, products: [moved] } });
  const original = { ...createBuildDraft244A(ctx).configuration, selections: [{ productId: shock.id, category: 'suspension' }] };
  const draft = { ...createBuildDraft244A(ctx), saved: { id: 'existing', configuration: original },
    reviewUnavailable: [{ productId: shock.id, category: 'suspension', name: shock.name, status: 'category-changed' }] };
  const repaired = editBuildDraft244A(draft, { type: 'add', productId: moved.id }, ctx);
  assert.deepEqual(repaired.configuration.selections, [{ productId: moved.id, category: 'rims' }]);
  assert.deepEqual(repaired.reviewUnavailable, []);
  assert.equal(repaired.saved, draft.saved);
  assert.deepEqual(original.selections, [{ productId: shock.id, category: 'suspension' }]);
});
