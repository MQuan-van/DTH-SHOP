import assert from 'node:assert/strict';
import test from 'node:test';
import {
  changeBuild235, compareBuildEdits235, createBuild235, evaluateBuildReplacement235,
  reconcileBuild235, REPLACEMENT_LIFECYCLE235, reviewBuild235, validateBuild235,
} from '../shared/build-configuration235.mjs';
import { STOCK_ISOLATION_SCHEMA234B } from '../shared/assembly-contract234b.mjs';
import {
  CALIBRATION_NORMALIZATION242, CALIBRATION_ORIENTATION242, CALIBRATION_SLOT242,
  createCalibration242, editCalibration242, reviewCalibration242,
} from '../shared/mount-calibration242.mjs';
import { MOUNT_SPACE234 } from '../shared/mounting234.mjs';

const v2 = 'yamaha-nvx-v2';
const v3 = 'yamaha-nvx-v3';
const ttx = Object.freeze({ id: 'fixture-ttx', name: 'Fixture TTX', category: 'suspension', price: 4_500_000,
  vehicleIds: Object.freeze([v2]), modelUrl: '/models/test/fixture-ttx.glb', active: true });
const suspension = Object.freeze({ ...ttx, id: 'fixture-other-shock', name: 'Fixture spare shock', price: 2_000_000 });
const rims = Object.freeze({ ...ttx, id: 'fixture-rims', name: 'Fixture rims', category: 'wheels', price: 1_000_000 });
const eligible = Object.freeze([ttx, suspension, rims]);
const context = { vehicleId: v2, eligible, stockModelAvailable: true };
const add = (value, id, options = context) => changeBuild235(value, { type: 'add', productId: id }, options);
const remove = (value, id, options = context) => changeBuild235(value, { type: 'remove', productId: id }, options);
const selected = () => add(createBuild235(v2), ttx.id);

test('adds and removes stable product references without adding bag, price or slot data', () => {
  const empty = createBuild235(v2);
  const value = add(empty, ttx.id);
  assert.deepEqual(value, { schemaVersion: 1, vehicleId: v2, revision: 1, selections: [{ productId: ttx.id, category: 'suspension' }] });
  assert.equal(add(value, ttx.id), value);
  assert.deepEqual(empty.selections, []);
  assert.deepEqual(remove(value, ttx.id), { ...empty, revision: 2 });
  assert.equal(remove(value, rims.id), value);
});

test('replaces only the matching shortlist category and preserves other selections', () => {
  const before = add(selected(), rims.id);
  const after = add(before, suspension.id);
  assert.equal(after.revision, before.revision + 1);
  assert.deepEqual(after.selections, [
    { productId: rims.id, category: 'rims' }, { productId: suspension.id, category: 'suspension' },
  ]);
  assert.deepEqual(compareBuildEdits235(before, after), [
    { category: 'suspension', change: 'changed', fromProductId: ttx.id, toProductId: suspension.id },
  ]);
});

test('strictly rejects invalid schema, prices, forged slots, sparse and conflicting refs', () => {
  const valid = selected();
  const ref = valid.selections[0];
  for (const value of [null, [], { ...valid, schemaVersion: 2 }, { ...valid, vehicleId: 'unknown' },
    { ...valid, vehicleId: null }, { ...valid, revision: -1 }, { ...valid, revision: .5 }, { ...valid, price: 1 },
    { ...valid, selections: [ref, ref] }, { ...valid, selections: [ref, { ...ref, category: 'rims' }] },
    { ...valid, selections: [ref, { ...ref, productId: suspension.id }] }, { ...valid, selections: Array(1) },
    { ...valid, selections: [{ ...ref, slotId: 'suspension-rear' }] }, { ...valid, selections: [{ ...ref, productId: 'wrong/id' }] },
    { ...valid, selections: [{ ...ref, category: 'wheels' }] }]) {
    assert.throws(() => validateBuild235(value), TypeError);
  }
  assert.throws(() => changeBuild235(valid, { type: 'remove', productId: ttx.id, category: 'suspension' }, context), TypeError);
  assert.throws(() => changeBuild235(valid, { type: 'install', productId: ttx.id }, context), TypeError);
});

test('reads only current catalog prices and preserves configuration revision across price updates', () => {
  const value = add(selected(), rims.id);
  assert.equal(reviewBuild235(value, context).total, 5_500_000);
  const latest = { ...ttx, price: 4_000_000 };
  const review = reviewBuild235(value, { ...context, eligible: [latest, rims] });
  assert.equal(review.total, 5_000_000);
  assert.equal(review.configuration, value);
  assert.equal(review.comparison[0].product, latest);
  assert.equal(review.comparison[0].price, latest.price);
  for (const price of [0, -1, '700000', null, 12.7, Infinity, 1e9+1]) {
    const invalid = reviewBuild235(value, { ...context, eligible: [{ ...ttx, price }, rims] });
    assert.equal(invalid.total, null);
    assert.equal(invalid.comparison[0].price, null);
  }
});

test('prunes deleted, deactivated, incompatible, ambiguous or recategorized selections', () => {
  const value = add(selected(), rims.id);
  for (const latest of [[], [{ ...ttx, active: false }], [{ ...ttx, vehicleIds: [v3] }],
    [ttx, { ...ttx, name: 'Second record with same ID' }], [{ ...ttx, category: 'tires' }]]) {
    const current = { ...context, eligible: [...latest, rims] };
    const retained = reconcileBuild235(value, current);
    assert.deepEqual(retained.selections, [{ productId: rims.id, category: 'rims' }]);
    assert.equal(retained.revision, value.revision + 1);
    assert.equal(reconcileBuild235(retained, context), retained, 'a restored catalog record does not reappear');
  }
  assert.equal(add(value, 'fixture-missing'), value);
});

test('stale actions cannot carry a selection across vehicle changes or deselection', () => {
  const value = selected();
  const next = { vehicleId: v3, eligible: [{ ...ttx, vehicleIds: [v3] }] };
  assert.deepEqual(reconcileBuild235(value, next), createBuild235(v3));
  assert.deepEqual(add(value, ttx.id, next), createBuild235(v3));
  assert.deepEqual(reconcileBuild235(value, { ...next, vehicleId: '' }), createBuild235());
  assert.deepEqual(compareBuildEdits235(value, createBuild235(v3)), []);
});

test('reset clears only this vehicle configuration and reports removed references', () => {
  const value = add(selected(), rims.id);
  const reset = changeBuild235(value, { type: 'reset' }, context);
  assert.deepEqual(reset, { ...createBuild235(v2), revision: value.revision + 1 });
  assert.equal(changeBuild235(reset, { type: 'reset' }, context), reset);
  assert.deepEqual(compareBuildEdits235(value, reset), [
    { category: 'suspension', change: 'removed', fromProductId: ttx.id, toProductId: null },
    { category: 'rims', change: 'removed', fromProductId: rims.id, toProductId: null },
  ]);
});

test('stock versus custom review describes catalog additions without inventing fitted stock or slots', () => {
  const value = selected();
  const baseline = reviewBuild235(createBuild235(v2), context);
  const review = reviewBuild235(value, context);
  assert.deepEqual(baseline.stock, review.stock);
  assert.deepEqual(review.stock, { vehicleId: v2, status: 'original' });
  assert.deepEqual(review.custom, { vehicleId: v2, status: 'selected' });
  assert.deepEqual(review.comparison, [{
    product: ttx, category: 'suspension', slotId: null, price: ttx.price, change: 'added',
    compatibility: 'catalog-demo-match', physicalFitment: 'not-assessed', visualCalibration: 'unavailable',
  }]);
  assert.deepEqual(compareBuildEdits235(createBuild235(v2), value), [
    { category: 'suspension', change: 'added', fromProductId: null, toProductId: ttx.id },
  ]);
  assert.equal(baseline.custom.status, 'empty');
  assert.equal(baseline.total, 0);
});

test('unbound status labels never enable installed comparison, including draft or overlay', () => {
  const value = selected();
  for (const phase of ['stock', 'attached', 'loading']) {
    const review = reviewBuild235(value, { ...context, assemblyStatus: { vehicleId: v2, mode: 'replace', phase } });
    assert.deepEqual(review.visual, { preview: 'stock', replacement: 'unavailable', reason: 'verified-replacement-required' });
  }
  assert.equal(reviewBuild235(value, { ...context, stockModelAvailable: false }).visual.reason, 'stock-model-unavailable');
  assert.equal(reviewBuild235(value, { ...context, assemblyStatus: { vehicleId: v3 } }).visual.reason, 'asset-mismatch');
  assert.equal(reviewBuild235(value, { ...context, assemblyStatus: { assetKey: 'stale' }, expectedVehicleAssetKey: 'fresh' }).visual.reason, 'asset-mismatch');
  assert.equal(reviewBuild235(value, { ...context, assemblyStatus: { phase: 'error' } }).visual.reason, 'assembly-error');
});

function replacementFixture(value) {
  const vehicle = { id: v2, assetUrl: '/models/nvx/nvx-v2.glb', sha256: 'a'.repeat(64), rotationXYZ: [0, 0, 0] };
  const product = { id: ttx.id, assetUrl: ttx.modelUrl, sha256: 'b'.repeat(64), category: 'suspension' };
  const frame = { coordinateFrame: MOUNT_SPACE234, normalizationRevision: CALIBRATION_NORMALIZATION242, orientationRevision: CALIBRATION_ORIENTATION242 };
  const runtimeContext = { vehicle, product, ...frame, nodeIndices: [0, 1, 3], stockClassification: 'indeterminate' };
  const draft = editCalibration242(createCalibration242(runtimeContext), { position: [1, 2, 3], quaternion: [0, 0, 0, 1], scale: 1 }, runtimeContext);
  const scope = Symbol('active renderer');
  const reviewed = reviewCalibration242(draft, 'Synthetic fixture review.', runtimeContext);
  runtimeContext.stockClassification = 'separable';
  runtimeContext.stockIsolation = { schemaVersion: STOCK_ISOLATION_SCHEMA234B, vehicle: structuredClone(vehicle),
    slotId: CALIBRATION_SLOT242, ...frame, nodeIndices: [1],
    review: { reviewer: 'Fixture reviewer', evidence: 'Fixture contains a distinct stock shock node.', reviewedAt: '2026-11-12T00:00:00.000Z' } };
  const profile = { ...reviewed, stock: { classification: 'separable', nodeRefs: [{ assetSha256: vehicle.sha256, nodeIndex: 1 }],
    review: { kind: 'visual-only', note: 'Fixture node reviewed.' } } };
  const approval = { mode: 'replace', lifecycle: REPLACEMENT_LIFECYCLE235, scope, revision: value.revision,
    vehicle: structuredClone(vehicle), product: structuredClone(product), profile };
  return { eligible, scope, runtimeContext, approval };
}

test('synthetic prospective approval verifies current refs, measured bindings, profile and stock isolation', () => {
  const value = selected();
  const proof = replacementFixture(value);
  assert.deepEqual(evaluateBuildReplacement235(value, proof), { available: true, reason: 'approved', slotId: 'suspension-rear' });
  assert.equal(reviewBuild235(value, { ...context, ...proof }).visual.replacement, 'unavailable');
});

test('rejects stale owner/revision, mismatched product/vehicle bytes, overlays and missing replacement evidence', () => {
  const value = selected();
  const proof = replacementFixture(value);
  const evaluate = patch => evaluateBuildReplacement235(value, { ...proof, ...patch }).reason;
  assert.equal(evaluate({ scope: Symbol('another owner') }), 'stale-approval');
  assert.equal(evaluate({ approval: { ...proof.approval, revision: 0 } }), 'stale-approval');
  assert.equal(evaluate({ approval: { ...proof.approval, lifecycle: 'unsupported' } }), 'unsupported-lifecycle');
  assert.equal(evaluate({ approval: { ...proof.approval, mode: 'overlay' } }), 'unsupported-lifecycle');
  assert.equal(evaluate({ eligible: [{ ...ttx, modelUrl: '/models/new.glb' }] }), 'asset-mismatch');
  assert.equal(evaluate({ eligible: [{ ...ttx, active: false }] }), 'selection-mismatch');
  for (const key of ['vehicle', 'product']) {
    const runtimeContext = { ...proof.runtimeContext, [key]: { ...proof.runtimeContext[key], sha256: 'c'.repeat(64) } };
    assert.equal(evaluate({ runtimeContext }), 'asset-mismatch');
  }
  for (const runtimeContext of [
    { ...proof.runtimeContext, stockIsolation: null },
    { ...proof.runtimeContext, stockClassification: 'merged' },
    { ...proof.runtimeContext, normalizationRevision: 'stale' },
  ]) assert.equal(evaluate({ runtimeContext }), 'unverified-replacement');
  const draft = { ...proof.approval.profile, calibrationStatus: 'draft', review: null };
  assert.equal(evaluate({ approval: { ...proof.approval, profile: draft } }), 'unverified-replacement');

  const twoParts = add(value, rims.id);
  const twoPartsProof = replacementFixture(twoParts);
  assert.equal(evaluateBuildReplacement235(twoParts, { ...twoPartsProof, eligible: [ttx] }).reason, 'selection-mismatch');
});
