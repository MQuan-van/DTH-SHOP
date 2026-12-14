import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureOrderBuildSnapshot, readOrderBuildAsset } from '../backend/commerce/order-build-snapshot.mjs';
import { normalizeCheckoutDetails } from '../shared/checkout.mjs';
import { verifyOrderQuote } from '../frontend/src/shop/checkout/orderQuote.mjs';
import { verifyCheckoutConfirmation, resolveCheckoutIntent, readSubmittedCheckoutIntent } from '../frontend/src/shop/checkout/checkoutIntent.mjs';
import { quoteCart } from '../shared/cartQuote.mjs';

test('Ordered configuration and exact assets detach from editable input; changed bytes cannot substitute', async () => {
  const base = fileURLToPath(new URL('../artifacts/', import.meta.url));
  const directory = await mkdtemp(join(base, 'ordered-snapshot-test-'));
  try {
    await mkdir(join(directory, 'models/nvx'), { recursive: true });
    const bytes = await readFile(new URL('../frontend/public/models/dth-demo/apex-brakes.glb', import.meta.url));
    // Controlled scene fixtures only: these copies do not certify real NVX fitting.
    await writeFile(join(directory, 'models/nvx/nvx-v2.glb'), bytes);
    await writeFile(join(directory, 'models/part.glb'), bytes);
    const product = { id: 'fixture-shock', name: 'Synthetic snapshot fixture', category: 'suspension', modelUrl: '/models/part.glb', price: 8500000, buildReleasePolicy: 'automatic' };
    const vehicle = { id: 'yamaha-nvx-v2', make: 'Yamaha', model: 'NVX V2' };
    const input = { items: [{ productId: product.id, vehicleId: vehicle.id, quantity: 1 }], products: [product], vehicles: [vehicle], assetRoot: directory };
    const snapshot = await captureOrderBuildSnapshot(input);
    assert.equal(snapshot.assetReady, true); assert.equal(snapshot.releasePolicy, 'automatic');
    assert.equal(snapshot.configuration.selections[0].productId, product.id);
    product.price = 1; product.modelUrl = '/models/changed.glb'; vehicle.model = 'Changed';
    assert.equal(snapshot.products[0].price, 8500000); assert.equal(snapshot.vehicle.model, 'NVX V2');
    const descriptor = snapshot.snapshotAssets['part-0'];
    assert.equal((await readOrderBuildAsset(descriptor, { assetRoot: directory })).sha256, descriptor.sha256);
    const changed = Buffer.from(bytes); changed[changed.length - 1] ^= 1;
    await writeFile(join(directory, 'models/part.glb'), changed);
    await assert.rejects(readOrderBuildAsset(descriptor, { assetRoot: directory }), error => error.status === 409 && /ordered version/.test(error.message));
    const unavailable = await captureOrderBuildSnapshot({ ...input, products: [{ ...product, modelUrl: '/models/missing.glb' }] });
    assert.equal(unavailable.assetReady, false); assert.equal(unavailable.releasePolicy, 'admin-review');
    assert.ok(!unavailable.reviewReason.includes(directory), 'Never expose private filesystem paths in the public review reason');
    await assert.rejects(readOrderBuildAsset({ ...descriptor, url: '/models/missing.glb' }, { assetRoot: directory }), error => error.status === 409 && !error.message.includes(directory));
    await assert.rejects(readOrderBuildAsset({ source: 'public', kind: 'part', url: '/models/../part.glb' }, { assetRoot: directory }));
  } finally {
    // mkdtemp owns this direct artifacts child; no computed production target.
    assert.ok(directory.startsWith(join(base, 'ordered-snapshot-test-')));
    await rm(directory, { recursive: true, force: true });
  }
});

test('Walk-in contact normalization requires no delivery address and preserves legacy validation', () => {
  const body = { recipientName: 'Test rider', phone: '0900000000', email: 'rider@dth.test', note: '', fulfillment: 'walk-in-installation', paymentMethod: 'test-deposit' };
  const normalized = normalizeCheckoutDetails(body);
  assert.equal(normalized.fulfillment, 'walk-in-installation'); assert.equal(normalized.paymentMethod, 'test-deposit');
  assert.equal(normalized.addressLine, undefined); assert.equal(normalized.city, undefined);
  assert.throws(() => normalizeCheckoutDetails({ ...body, paymentMethod: 'demo-cod' }));
  assert.throws(() => normalizeCheckoutDetails({ ...body, fulfillment: 'demo-delivery', paymentMethod: 'demo-cod' }));
});

test('Frontend quote enforces 50% of goods, integer VND and disclosed future labor', () => {
  const value = { schemaVersion: 2, currency: 'VND', quoteHash: 'a'.repeat(64), partsFingerprint: 'parts', partsSubtotal: 8500001,
    labor: 200000, fees: [], discount: 0, total: 8700001, laborMode: 'at-shop', laborFinalized: true, depositAmount: 4250001,
    depositRule: { kind: 'basis-points', value: 5000, base: 'partsSubtotal', ruleId: 'dth-parts-50-percent-v1', disclosure: 'Owner-provided 50% goods policy.' },
    shop: { name: 'DTH WORK SHOP', address: '1159 Phạm Văn Bạch, Gò Vấp', hours: '8h30–19h30' } };
  assert.equal(verifyOrderQuote(value, { fingerprint: 'parts', total: 8500001 }), value);
  assert.throws(() => verifyOrderQuote({ ...value, depositAmount: 4350001 }, { fingerprint: 'parts', total: 8500001 }));
  assert.throws(() => verifyOrderQuote({ ...value, total: 8700001.5 }, { fingerprint: 'parts', total: 8500001 }));
  assert.throws(() => verifyOrderQuote({ ...value, laborFinalized: undefined }, { fingerprint: 'parts', total: 8500001 }));
});

test('Lost create-order acknowledgement verifies the original accepted quote after a later labor acceptance', () => {
  const vehicle = { id: 'yamaha-nvx-v2', make: 'Yamaha', model: 'NVX V2' };
  const items = [{ productId: 'verified-shock', vehicleId: vehicle.id, quantity: 1 }];
  const quote = quoteCart(items, [{ id: 'verified-shock', name: 'Verified shock', price: 8500000, vehicleIds: [vehicle.id] }], [vehicle]);
  const lines = quote.lines.map(({ status, issue, ...line }) => line);
  const commerce = { paymentFlow: 'sandbox-v2', acceptedQuoteHash: 'a'.repeat(64), acceptedQuoteTotal: 8500000 };
  const order = { id: 'DTH-20261208-1234ABCD', status: 'demo-processing', demoOnly: true, currency: 'VND',
    lines, subtotal: quote.subtotal, total: quote.total, delivery: 0, quoteFingerprint: quote.fingerprint, quotedAt: quote.quotedAt,
    paymentStatus: 'test-deposit-received', commerce: { schemaVersion: 2,
      payment: { provider: 'dth-test', environment: 'test', reference: 'DTH-20261208-1234ABCD', state: 'deposit-received' },
      quote: { history: [{ quoteHash: commerce.acceptedQuoteHash, total: 8500000 }], accepted: { quoteHash: 'b'.repeat(64), total: 8700000 } } } };
  assert.equal(verifyCheckoutConfirmation(order, items, quote, 'api', commerce), order);
  assert.throws(() => verifyCheckoutConfirmation(order, items, quote, 'api', { ...commerce, acceptedQuoteHash: 'c'.repeat(64) }));
  assert.throws(() => verifyCheckoutConfirmation(order, items, quote, 'api', { ...commerce, paymentFlow: 'sandbox-v1' }));
  assert.throws(() => verifyCheckoutConfirmation({ ...order, lines: [{ ...lines[0], productId: 'different-part' }] }, items, quote, 'api', commerce));
  const storage = { value: null, getItem() { return this.value; }, setItem(key, value) { this.value = value; } };
  const intent = resolveCheckoutIntent('signature', null, storage, { owner: 'test-owner', uuid: () => '12345678-1234-1234-1234-123456789abc', reviewedQuote: quote,
    commerce, pricing: { quoteHash: commerce.acceptedQuoteHash, partsFingerprint: quote.fingerprint, total: quote.total } });
  assert.equal(readSubmittedCheckoutIntent(storage, 'test-owner').commerce.acceptedQuoteHash, commerce.acceptedQuoteHash);
  assert.deepEqual(resolveCheckoutIntent('signature', null, storage, { owner: 'test-owner', reviewedQuote: quote }), intent);
});
