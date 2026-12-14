import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCheckoutDetails } from '../shared/checkout.mjs';
import { quoteCart } from '../shared/cartQuote.mjs';
import { checkoutPayloadSignature, checkoutSubmissionSignature, readSubmittedCheckoutIntent, resolveCheckoutIntent, finishCheckoutIntent, verifyCheckoutConfirmation } from '../frontend/src/shop/checkout/checkoutIntent.mjs';
import { rememberSessionBag, takeSessionBag } from '../frontend/src/shop/cart/cartState.mjs';

const valid = {
  recipientName: 'Demo Rider', phone: '+84 912 345 678', email: 'RIDER@DTH.TEST',
  addressLine: '12 Demo Street', city: 'Ho Chi Minh City', note: '  Leave at demo desk  ',
  fulfillment: 'demo-delivery', paymentMethod: 'demo-cod',
};

test('checkout normalizes safe demo delivery fields and never accepts payment credentials', () => {
  const value = normalizeCheckoutDetails(valid);
  assert.equal(value.email, 'rider@dth.test');
  assert.equal(value.note, 'Leave at demo desk');
  assert.equal(value.paymentMethod, 'demo-cod');
  assert.equal(value.demoOnly, true);
  assert.equal('cardNumber' in value, false);
});

test('checkout rejects malformed contact, address and payment mode', () => {
  assert.throws(() => normalizeCheckoutDetails({ ...valid, phone: 'abc' }), /phone/i);
  assert.throws(() => normalizeCheckoutDetails({ ...valid, email: 'not-an-email' }), /email/i);
  assert.throws(() => normalizeCheckoutDetails({ ...valid, addressLine: 'x' }), /address/i);
  assert.throws(() => normalizeCheckoutDetails({ ...valid, paymentMethod: 'card' }), /simulated/i);
});

test('checkout intent is stable for retry and rotates when payload changes', () => {
  const memory = new Map();
  const storage = { getItem: k => memory.get(k) ?? null, setItem: (k,v) => memory.set(k,v), removeItem: k => memory.delete(k) };
  const sigA = checkoutPayloadSignature([{ productId: 'part', vehicleId: 'bike', quantity: 1 }], normalizeCheckoutDetails(valid), 'quote-A');
  assert.equal(sigA.includes('Demo Rider'), false);
  assert.equal(sigA.includes('12 Demo Street'), false);
  assert.match(sigA, /^v1-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-z]+$/);
  const first = resolveCheckoutIntent(sigA, null, storage, { uuid: () => '11111111-1111-1111-1111-111111111111' });
  const retry = resolveCheckoutIntent(sigA, null, storage, { uuid: () => '22222222-2222-2222-2222-222222222222' });
  assert.deepEqual(retry, first);
  const sigB = checkoutPayloadSignature([{ productId: 'part', vehicleId: 'bike', quantity: 2 }], normalizeCheckoutDetails(valid), 'quote-B');
  const changed = resolveCheckoutIntent(sigB, first, storage, { uuid: () => '33333333-3333-3333-3333-333333333333' });
  assert.notEqual(changed.id, first.id);
  finishCheckoutIntent(changed, storage);
  assert.equal(memory.size, 0);
});

test('a submitted checkout retries the original quote after a catalog change and reload', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
  const items = [{ productId: 'ohlins-ttx', vehicleId: 'yamaha-nvx-v2', quantity: 1 }];
  const details = normalizeCheckoutDetails(valid);
  const owner = 'rider-one';
  const signature = checkoutSubmissionSignature(items, details, owner);
  const initial = { total: 8_000_000, fingerprint: 'reviewed-quote' };
  const updated = { total: 9_000_000, fingerprint: 'new-quote' };
  const first = resolveCheckoutIntent(signature, null, storage, { uuid: () => 'first-attempt-2026', reviewedQuote: initial, owner });
  assert.deepEqual(readSubmittedCheckoutIntent(storage, owner), first);
  assert.deepEqual(resolveCheckoutIntent(signature, null, storage, { uuid: () => 'second-attempt-2026', reviewedQuote: updated, owner }), first);
  assert.deepEqual(first.quote, initial);
  const stored = [...memory.values()].join('');
  for (const detail of [details.recipientName, details.addressLine, details.phone, details.email]) {
    assert.ok(!stored.includes(detail), 'Session storage contains no delivery or contact fields');
  }
  finishCheckoutIntent(first, storage, owner);
  const next = resolveCheckoutIntent(signature, null, storage, { uuid: () => 'new-attempt-2026', reviewedQuote: updated, owner });
  assert.notEqual(next.id, first.id);
  assert.deepEqual(next.quote, updated);
});

test('checkout attempts distinguish the account, exact vehicle, quantity and contact details', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
  const items = [{ productId: 'ohlins-ttx', vehicleId: 'yamaha-nvx-v2', quantity: 1 }];
  const details = normalizeCheckoutDetails(valid);
  const signature = checkoutSubmissionSignature(items, details, 'one');
  const anotherOwner = checkoutSubmissionSignature(items, details, 'two');
  assert.notEqual(anotherOwner, signature);
  assert.notEqual(checkoutSubmissionSignature([{ ...items[0], vehicleId: 'yamaha-nvx-v1' }], details, 'one'), signature);
  assert.notEqual(checkoutSubmissionSignature([{ ...items[0], quantity: 2 }], details, 'one'), signature);
  assert.notEqual(checkoutSubmissionSignature(items, { ...details, city: 'Da Nang' }, 'one'), signature);
  const quote = { total: 4_000_000, fingerprint: 'same-catalog' };
  const first = resolveCheckoutIntent(signature, null, storage, { uuid: () => 'owner-one-request', reviewedQuote: quote, owner: 'one' });
  assert.equal(readSubmittedCheckoutIntent(storage, 'two'), null);
  const second = resolveCheckoutIntent(anotherOwner, null, storage, { uuid: () => 'owner-two-request', reviewedQuote: quote, owner: 'two' });
  finishCheckoutIntent(second, storage, 'two');
  assert.deepEqual(readSubmittedCheckoutIntent(storage, 'one'), first);
});

test('checkout rejects a confirmation for another SKU, vehicle or price split even at the reviewed total', () => {
  const items = [{ productId: 'ohlins', vehicleId: 'yamaha-nvx-v2', quantity: 2 }];
  const vehicle = { id: 'yamaha-nvx-v2', make: 'Yamaha', model: 'NVX V2' };
  const quote = quoteCart(items, [{ id: 'ohlins', name: 'Ohlins TTX', price: 50, vehicleIds: [vehicle.id] }], [vehicle]);
  const { status, issue, ...line } = quote.lines[0];
  const receipt = { id: 'DTH-20260101-ABCDEF00', status: 'demo-confirmed', demoOnly: true, lines: [line],
    quoteFingerprint: quote.fingerprint, quotedAt: quote.quotedAt,
    currency: quote.currency, subtotal: quote.subtotal, total: quote.total, delivery: quote.delivery, paymentStatus: quote.paymentStatus };
  const reviewed = { fingerprint: quote.fingerprint, total: quote.total };
  assert.equal(verifyCheckoutConfirmation(receipt, items, reviewed, 'api'), receipt);
  for (const wrongLine of [
    { ...line, productId: 'another-finish' }, { ...line, vehicleId: 'yamaha-nvx-v3' },
    { ...line, quantity: 1, unitPrice: 100 }, { ...line, name: 'Another variant' },
  ]) {
    assert.throws(() => verifyCheckoutConfirmation({ ...receipt, lines: [wrongLine] }, items, reviewed, 'api'), /could not be verified/);
  }
  assert.throws(() => verifyCheckoutConfirmation({ ...receipt, quoteFingerprint: 'different-quote' }, items, reviewed, 'api'), /could not be verified/);
  assert.throws(() => verifyCheckoutConfirmation({ ...receipt, demoOnly: false }, items, reviewed, 'api'), /could not be verified/);
});

test('a cart saved during passive session expiry survives reload for its owner only', () => {
  const records = new Map();
  const storage = { getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value), removeItem: key => records.delete(key) };
  const line = { productId: 'ohlins', vehicleId: 'yamaha-nvx-v2', quantity: 2 };
  rememberSessionBag(storage, 'api', 'owner', [{ ...line, checkout: valid, price: 50 }], line.vehicleId);
  assert.equal([...records.values()][0], JSON.stringify({ owner: 'owner', bag: [line], vehicleId: line.vehicleId }));
  assert.equal(takeSessionBag(storage, 'flow', 'owner'), null);
  assert.deepEqual(takeSessionBag(storage, 'api', 'owner'), { bag: [line], vehicleId: line.vehicleId });
  assert.equal(takeSessionBag(storage, 'api', 'owner'), null);

  rememberSessionBag(storage, 'api', 'owner', [line]);
  assert.deepEqual(takeSessionBag(storage, 'api', 'other'), { bag: [], vehicleId: null });
  assert.equal(takeSessionBag(storage, 'api', 'owner'), null);
  const memory = rememberSessionBag(null, 'api', 'owner', [line], 'unknown-vehicle');
  assert.deepEqual(takeSessionBag(null, 'api', 'owner', memory), { bag: [line] });
  rememberSessionBag(storage, 'api', 'owner', [line]);
  takeSessionBag(storage, 'api', null);
  assert.equal(takeSessionBag(storage, 'api', 'owner'), null);
});
