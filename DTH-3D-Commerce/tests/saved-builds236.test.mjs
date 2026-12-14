import test from 'node:test';
import assert from 'node:assert/strict';
import { createBuild235 } from '../shared/build-configuration235.mjs';
import { NVX_VEHICLES } from '../shared/nvx.mjs';
import { isSavedBuildId236, readSavedBuild236, reviewSavedBuild236, savedBuildHref236, validateSavedBuildConfiguration236 } from '../shared/saved-builds236.mjs';

const id = '12345678-1234-4567-8234-1234567890ab';
const vehicleId = NVX_VEHICLES[1].id;
const part = { id: 'fixture-shock', name: 'Fixture Shock', category: 'suspension', vehicleIds: [vehicleId], price: 2_000_000 };
const config = { ...createBuild235(vehicleId), revision: 28, selections: [{ productId: part.id, category: part.category }] };
const record = { id, name: 'NVX V2', description: '', configuration: config, revision: 2,
  createdAt: '2026-11-12T00:00:00.000Z', updatedAt: '2026-11-12T01:00:00.000Z' };

test('saved build adapter keeps schema v1 references and requires a real NVX identity', () => {
  const clean = validateSavedBuildConfiguration236(config);
  assert.deepEqual(clean, config);
  assert.notEqual(clean.selections[0], config.selections[0]);
  assert.throws(() => validateSavedBuildConfiguration236(createBuild235()), TypeError);
  assert.throws(() => validateSavedBuildConfiguration236({ ...config, total: 1 }), TypeError);
  assert.throws(() => validateSavedBuildConfiguration236({ ...config, selections: [{ ...config.selections[0], slotId: 'suspension-rear' }] }), TypeError);
});

test('build links accept exact v4 IDs and preserve the existing Build route', () => {
  assert.equal(isSavedBuildId236(id), true);
  assert.equal(savedBuildHref236(id), `/shop?mode=build&savedBuild=${id}`);
  for (const invalid of [id.toUpperCase(), id.replace('-4567-', '-1567-'), '../../builds', `${id}&x=1`, null]) {
    assert.equal(isSavedBuildId236(invalid), false);
    assert.throws(() => savedBuildHref236(invalid), TypeError);
  }
});

test('loads only currently compatible references at current prices and starts a local editing revision', () => {
  const current = reviewSavedBuild236(config, { products: [{ ...part, price: 3_500_000 }], vehicles: NVX_VEHICLES });
  assert.equal(current.total, 3_500_000);
  assert.deepEqual(current.configuration, { ...config, revision: 0 });
  assert.equal(current.rows[0].status, 'available');
  assert.equal(current.rows[0].price, 3_500_000);
  assert.equal(config.revision, 28);
});

test('reports exact catalog issues and keeps historical references available for review', () => {
  for (const [products, expected] of [
    [[], 'missing'], [[{ ...part, active: false }], 'inactive'],
    [[{ ...part, vehicleIds: [NVX_VEHICLES[0].id] }], 'incompatible'],
    [[{ ...part, category: 'rims' }], 'category-changed'], [[part, part], 'missing'],
  ]) {
    const review = reviewSavedBuild236(config, { products, vehicles: NVX_VEHICLES });
    assert.equal(review.rows[0].status, expected);
    assert.equal(review.rows[0].productId, part.id);
    assert.equal(review.rows[0].price, null);
    assert.equal(review.total, null);
    assert.deepEqual(review.configuration.selections, []);
    assert.equal(config.selections.length, 1);
  }
  const missingVehicle = reviewSavedBuild236(config, { products: [part], vehicles: NVX_VEHICLES.slice(2) });
  assert.equal(missingVehicle.vehicleAvailable, false);
  assert.equal(missingVehicle.configuration.vehicleId, vehicleId);
  assert.deepEqual(missingVehicle.configuration.selections, []);
});

test('rejects responses with the wrong identity, conflicting row IDs, or mismatched estimates', () => {
  const { vehicleAvailable, rows, total } = reviewSavedBuild236(config, { products: [part], vehicles: NVX_VEHICLES });
  const response = { ...record, catalogReview: { vehicleAvailable, rows, total } };
  assert.deepEqual(readSavedBuild236(response, id), response);
  assert.throws(() => readSavedBuild236(response, '12345678-1234-4567-9234-1234567890ab'), TypeError);
  assert.throws(() => readSavedBuild236({ ...response, catalogReview: { vehicleAvailable, rows, total: 0 } }), TypeError);
  assert.throws(() => readSavedBuild236({ ...response, catalogReview: { vehicleAvailable, rows: [{ ...rows[0], status: 'inactive' }], total } }), TypeError);
  assert.throws(() => readSavedBuild236({ ...response, catalogReview: { vehicleAvailable, rows: [{ ...rows[0], productId: 'other-part' }], total } }), TypeError);
  assert.throws(() => readSavedBuild236({ ...response, revision: '2' }), TypeError);
});
