import test from 'node:test';
import assert from 'node:assert/strict';
import { createBuild235 } from '../shared/build-configuration235.mjs';
import { quoteCart } from '../shared/cartQuote.mjs';
import { createCartState } from '../frontend/src/shop/cart/cartState.mjs';
import { confirmBuildTransfer237, planBuildTransfer237, quoteBuildTransfer237 } from '../frontend/src/shop/cart/buildTransfer237.mjs';

const v2 = 'yamaha-nvx-v2', v3 = 'yamaha-nvx-v3';
const vehicles = [{ id: v2, make: 'Yamaha', model: 'NVX V2' }, { id: v3, make: 'Yamaha', model: 'NVX V3' }];
const ttx = { id: 'ohlins-ttx', name: 'Ohlins TTX', price: 25_000_000, currency: 'VND', active: true, vehicleIds: [v2, v3] };
const rim = { id: 'studio-rim', name: 'Studio Rim', price: 3_500_000, active: true, vehicleIds: [v2] };
const line = (productId, vehicleId = v2, quantity = 1) => ({ productId, vehicleId, quantity });
const config = (...selections) => ({ ...createBuild235(v2), selections });
const ttxRef = { productId: ttx.id, category: 'suspension' };
const rimRef = { productId: rim.id, category: 'rims' };
const request = (products = [ttx, rim]) => async items => quoteCart(items, products, vehicles, { source: 'api' });
const inspect = async (cart, build, quote = request()) => quoteBuildTransfer237(planBuildTransfer237(build, cart.getSnapshot()), quote, 'api');
function fixture(cart, options = {}) {
  return { source: 'api', requestQuote: request(), getSnapshot: cart.getSnapshot, verifySession: async () => true,
    compareAndReplace: cart.replaceIfRevision, ...options };
}

test('Maps exact Build identities to one unit each and preserves every existing line quantity', () => {
  const bag = [line(ttx.id, v3, 3), line(ttx.id, v2, 10), line('existing-brake', v2, 2)];
  const plan = planBuildTransfer237(config(ttxRef, rimRef), { bag, revision: 4 });
  assert.equal(plan.error, '');
  assert.deepEqual(plan.items.map(x => x.vehicleId), [v2, v2]);
  assert.deepEqual(plan.existing, [line(ttx.id, v2, 10)]);
  assert.deepEqual(plan.additions, [line(rim.id)]);
  assert.deepEqual(plan.nextBag, [...bag, line(rim.id)]);
  assert.equal(bag.length, 3);
  const otherVehicle = planBuildTransfer237(config(ttxRef), { bag: [line(ttx.id, v3)], revision: 0 });
  assert.deepEqual(otherVehicle.nextBag, [line(ttx.id, v3), line(ttx.id, v2)]);
});

test('Rejects empty builds, unsupported vehicle, duplicate configuration and malformed or overfull bags', async () => {
  const full = Array.from({ length: 20 }, (_, i) => line(`part-${i}`));
  const snapshot = { bag: full, revision: 1 };
  assert.match(planBuildTransfer237(config(), snapshot).error, /at least one/);
  assert.ok(planBuildTransfer237({ ...config(ttxRef), vehicleId: 'other-vehicle' }, snapshot).error);
  assert.ok(planBuildTransfer237(config(ttxRef, ttxRef), snapshot).error);
  for (const bag of [[line(ttx.id, v2, 11)], [line(ttx.id), line(ttx.id)], [...full, line(ttx.id)]]) {
    assert.ok(planBuildTransfer237(config(ttxRef), { bag, revision: 0 }).error);
  }
  const plan = planBuildTransfer237(config(ttxRef), snapshot);
  assert.match(plan.error, /Free up 1/);
  const review = await quoteBuildTransfer237(plan, request(), 'api');
  assert.equal(review.selectionQuote.total, ttx.price);
  assert.equal(review.bagQuote, null);
  const fullWithItem = [line(ttx.id, v2, 10), ...full.slice(0, 19)];
  assert.equal(planBuildTransfer237(config(ttxRef), { bag: fullWithItem, revision: 1 }).error, '');
});

test('Validates selected and projected bag availability and rejects a quote for another vehicle', async () => {
  const cart = createCartState([line(ttx.id, v3, 2)]);
  const build = config(ttxRef);
  const available = await inspect(cart, build);
  assert.equal(available.selectionQuote.total, ttx.price);
  assert.equal(available.bagQuote.total, ttx.price * 3);
  for (const product of [null, { ...ttx, active: false }, { ...ttx, vehicleIds: [v3] }]) {
    const review = await inspect(cart, build, request(product ? [product] : []));
    assert.equal(review.selectionQuote.valid, false);
    assert.equal(review.selectionQuote.total, null);
  }
  const insufficient = await inspect(cart, build, request([{ ...ttx, stockQty: 2, availabilityStatus: 'in_stock' }]));
  assert.equal(insufficient.selectionQuote.valid, true);
  assert.equal(insufficient.bagQuote.valid, false);
  await assert.rejects(() => inspect(cart, build, () => request()([line(ttx.id, v3)])), /could not be verified/);
  assert.deepEqual(cart.read(), [line(ttx.id, v3, 2)]);
});

test('Price change needs fresh confirmation; repeat requests cannot increment transferred quantities', async () => {
  const cart = createCartState([line(rim.id, v2, 2)]);
  const build = config(ttxRef), review = await inspect(cart, build);
  const isCurrent = () => true;
  const deps = fixture(cart, { requestQuote: request([{ ...ttx, price: 26_000_000 }, rim]) });
  const stale = await confirmBuildTransfer237({ configuration: build, review, isCurrent }, deps);
  assert.equal(stale.code, 'quote-changed');
  assert.equal(stale.review.selectionQuote.total, 26_000_000);
  assert.deepEqual(cart.read(), [line(rim.id, v2, 2)]);
  const confirmations = await Promise.all([1, 2].map(() => confirmBuildTransfer237({ configuration: build, review: stale.review, isCurrent }, deps)));
  assert.equal(confirmations.filter(result => result.ok).length, 1);
  assert.equal(confirmations.find(result => !result.ok).code, 'bag-changed');
  assert.deepEqual(cart.read(), [line(rim.id, v2, 2), line(ttx.id)]);
  const again = await inspect(cart, build, deps.requestQuote);
  assert.deepEqual(await confirmBuildTransfer237({ configuration: build, review: again, isCurrent }, deps), { ok: true, added: 0 });
  assert.deepEqual(cart.read(), [line(rim.id, v2, 2), line(ttx.id)]);
  assert.deepEqual(build, config(ttxRef));
});

test('Cancellation, stale owner/draft, bag ABA, session expiry and network loss never write the bag', async () => {
  const cart = createCartState([]), build = config(ttxRef), review = await inspect(cart, build);
  let current = true;
  const input = { configuration: build, review, isCurrent: () => current };
  const confirm = options => confirmBuildTransfer237(input, fixture(cart, options));
  for (const status of [401, 403, undefined]) {
    const result = await confirm({ requestQuote: async () => { throw Object.assign(new Error(), { status }); } });
    assert.equal(result.code, status ? 'session' : 'quote-failed');
  }
  assert.equal((await confirm({ verifySession: async () => false })).code, 'session');
  assert.equal((await confirm({ verifySaved: async () => false })).code, 'saved-changed');
  assert.equal((await confirm({ verifySession: async () => { current = false; return true; } })).code, 'context-changed');
  current = true;
  assert.equal((await confirm({ verifySession: async () => { cart.replace([line(rim.id)]); cart.replace([]); return true; } })).code, 'bag-changed');
  assert.deepEqual(cart.read(), []);
});
