import test from 'node:test';
import assert from 'node:assert/strict';
import { createCartState } from '../frontend/src/shop/cart/cartState.mjs';
import { armCheckoutDraftResume, captureCheckoutDraft, readCheckoutDraft, transitionCheckoutDraft } from '../frontend/src/shop/checkout/checkoutDraft.mjs';
import { verifyCheckoutConfirmation } from '../frontend/src/shop/checkout/checkoutIntent.mjs';
import { quoteCart } from '../shared/cartQuote.mjs';

const line = (productId = 'ohlins', quantity = 1) => ({ productId, vehicleId: 'yamaha-nvx-v2', quantity });
const user = { id: 'owner-A', role: 'customer' };
const form = { recipientName: 'Test Rider', phone: '0900000000', email: 'rider@dth.test', addressLine: '12 Test Street', city: 'Test City', note: '', fulfillment: 'demo-delivery', paymentMethod: 'demo-cod' };

test('acknowledged checkout consumes only untouched submitted lines, retaining new and edited bag choices', () => {
  const state = createCartState([line(), line('profender', 2)]), submitted = state.getSnapshot();
  state.replace(bag => [...bag.map(row => row.productId === 'profender' ? { ...row, quantity: 3 } : row), line('vector')]);
  assert.equal(state.read()[0], submitted.bag[0]);
  const result = state.consumeSubmitted(submitted);
  assert.equal(result.ok, true);
  assert.equal(result.removedLines, 1);
  assert.deepEqual(state.read(), [line('profender', 3), line('vector')]);
  assert.equal(state.consumeSubmitted(submitted).ok, false);
});

test('ABA remove/re-add and quantity edits cannot clear a new incarnation of an ordered SKU', () => {
  for (const mutate of [
    state => { state.replace([]); state.replace([line()]); },
    state => { state.replace([line('ohlins', 2)]); state.replace([line()]); },
  ]) {
    const state = createCartState([line()]), before = state.getSnapshot(); mutate(state);
    assert.notEqual(state.read()[0], before.bag[0]);
    state.consumeSubmitted(before);
    assert.deepEqual(state.read(), [line()]);
  }
  const state = createCartState([line()]);
  assert.equal(state.consumeSubmitted({ bag: state.read(), revision: 0 }).ok, false);
  assert.equal(state.read().length, 1);
});

test('contact draft resumes only the exact account/role across controlled expiry and never adds credential fields', () => {
  assert.equal(readCheckoutDraft(null, null, 0), null);
  assert.equal(armCheckoutDraftResume(null, null, 0), null);
  const initial = captureCheckoutDraft(user, 5, { form: { ...form, cardNumber: 'not-stored' }, acknowledged: true });
  assert.equal('cardNumber' in initial.form, false);
  const armed = armCheckoutDraftResume(initial, user, 5);
  const signedOut = transitionCheckoutDraft(armed, user, null, 6);
  assert.equal(readCheckoutDraft(signedOut, null, 6), null);
  const resumed = transitionCheckoutDraft(signedOut, null, user, 7);
  assert.deepEqual(readCheckoutDraft(resumed, user, 7), { form, acknowledged: true });
  assert.equal(readCheckoutDraft(resumed, { ...user, id: 'owner-B' }, 7), null);
  for (const next of [{ ...user, id: 'owner-B' }, { ...user, role: 'admin' }]) assert.equal(transitionCheckoutDraft(signedOut, null, next, 7), null);
  assert.equal(transitionCheckoutDraft(initial, user, null, 6), null, 'ordinary sign-out is not expiry recovery');
  assert.equal(transitionCheckoutDraft(signedOut, null, user, 9), null, 'later logins cannot resurrect old details');
  assert.equal(captureCheckoutDraft(user, 5, { form: { ...form, note: 'x'.repeat(301) } }), null);
});

test('lost order acknowledgement remains verifiable after an authorized admin transition without relaxing receipt identity', () => {
  const items = [line()], vehicle = { id: 'yamaha-nvx-v2', make: 'Yamaha', model: 'NVX V2' };
  const quote = quoteCart(items, [{ id: 'ohlins', name: 'Ohlins TTX', price: 200, vehicleIds: [vehicle.id] }], [vehicle]);
  const { status, issue, ...snapshotLine } = quote.lines[0];
  const receipt = { id: 'DTH-20261206-ABCDEF00', status: 'demo-processing', demoOnly: true, lines: [snapshotLine],
    quoteFingerprint: quote.fingerprint, quotedAt: quote.quotedAt, currency: quote.currency,
    subtotal: quote.subtotal, total: quote.total, delivery: quote.delivery, paymentStatus: quote.paymentStatus };
  for (const status of ['demo-confirmed', 'demo-processing', 'demo-ready', 'demo-completed', 'demo-cancelled']) {
    assert.equal(verifyCheckoutConfirmation({ ...receipt, status }, items, quote, 'api').status, status);
  }
  for (const status of ['paid', 'delivered', 'unknown']) assert.throws(() => verifyCheckoutConfirmation({ ...receipt, status }, items, quote, 'api'));
  assert.throws(() => verifyCheckoutConfirmation({ ...receipt, total: 201 }, items, quote, 'api'));
});
