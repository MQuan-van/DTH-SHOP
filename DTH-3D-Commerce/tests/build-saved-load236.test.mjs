import test from 'node:test';
import assert from 'node:assert/strict';
import { accessDestination, safeAccessReturn } from '../frontend/src/experience/access181/access.logic.mjs';
import { reviewBuildLoad236 } from '../frontend/src/shop/discovery174/savedBuildLoad236.logic.mjs';

const vehicleId = 'yamaha-nvx-v2';
const vehicles = [{ id: vehicleId }];
const part = (id, category, price, vehicle = vehicleId) => ({ id, category, price, vehicleIds: [vehicle], name: id, active: true });
const shock = part('shock', 'suspension', 40);
const brake = part('brake', 'brakes', 60);
const configuration = {
  schemaVersion: 1, revision: 0, vehicleId,
  selections: [{ productId: shock.id, category: shock.category }, { productId: brake.id, category: brake.category }],
};

test('latest server inactivity prevents adoption through a stale storefront and preserves the historical row', () => {
  const record = {
    configuration,
    catalogReview: { vehicleAvailable: true, rows: [{ productId: shock.id, status: 'inactive', name: 'Old shock' }, { productId: brake.id, status: 'available', name: 'Brake', price: 30 }] },
  };
  const review = reviewBuildLoad236(record, { products: [shock, brake], vehicles });
  assert.deepEqual(review.configuration.selections, [configuration.selections[1]]);
  assert.deepEqual(review.rows[0], { productId: shock.id, category: shock.category, status: 'inactive', name: 'Old shock', price: null });
  assert.equal(review.total, 30);
  assert.equal(record.configuration.selections.length, 2);
});

test('local incompatibility still blocks a part marked available by an older server snapshot', () => {
  const record = { configuration, catalogReview: { vehicleAvailable: true, rows: [{ productId: shock.id, status: 'available', name: 'Shock', price: 40 }] } };
  const review = reviewBuildLoad236(record, { products: [{ ...shock, vehicleIds: ['yamaha-nvx-v3'] }, part('replacement-shock', 'suspension', 20)], vehicles });
  assert.equal(review.configuration.vehicleId, vehicleId);
  assert.deepEqual(review.configuration.selections, []);
  assert.deepEqual(review.rows.map(row => row.status), ['incompatible', 'missing']);
  assert.equal(review.total, null);
});

test('unknown server pricing stays unavailable when the storefront still has a numeric price', () => {
  const record = { configuration, catalogReview: { vehicleAvailable: true, rows: [{ productId: shock.id, status: 'available', name: 'Shock', price: null }] } };
  const review = reviewBuildLoad236(record, { products: [shock, brake], vehicles });
  assert.equal(review.configuration.selections.length, 2);
  assert.equal(review.rows[0].price, null);
  assert.equal(review.total, null);
});

test('a missing NVX on either snapshot never switches to an alternate model', () => {
  const remoteUnavailable = { configuration, catalogReview: { vehicleAvailable: false, rows: [] } };
  const localUnavailable = { configuration, catalogReview: { vehicleAvailable: true, rows: [] } };
  for (const [record, choices] of [[remoteUnavailable, vehicles], [localUnavailable, [{ id: 'yamaha-nvx-v3' }]]]) {
    const review = reviewBuildLoad236(record, { products: [shock, brake], vehicles: choices });
    assert.equal(review.vehicleAvailable, false);
    assert.equal(review.configuration.vehicleId, vehicleId);
    assert.equal(review.configuration.selections.length, 0);
    assert.equal(review.total, null);
  }
});

test('sign-in preserves exactly one valid saved-build ID on the Build route only', () => {
  const id = 'eebd3891-ff6a-450c-8bb4-67ac7bdd2f49';
  const search = `?mode=build&savedBuild=${id}`;
  assert.equal(accessDestination({ pathname: '/shop', search, user: { role: 'customer' } }), `/shop${search}`);
  assert.equal(safeAccessReturn(`/shop?mode=build&savedBuild=${id}&savedBuild=${id}`), '/shop?mode=build');
  assert.equal(safeAccessReturn(`/shop?mode=build&mode=shop&savedBuild=${id}`), '/shop?mode=build&mode=shop');
  assert.equal(safeAccessReturn('/shop?mode=build&savedBuild=%2Fadmin'), '/shop?mode=build');
  assert.equal(safeAccessReturn(`/shop?savedBuild=${id}`), '/shop');
  assert.equal(safeAccessReturn(`/account?mode=build&savedBuild=${id}`), '/account?mode=build');
});
