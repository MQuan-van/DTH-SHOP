/** Actual current API + owned private MongoDB. No provider, Atlas or production data. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { startDesktopTestApi } from '../tools/run-desktop-test-api.mjs';
import { Order, Product } from '../backend/commerce/models.mjs';
import { PaymentTransaction, SandboxTransfer } from '../backend/commerce/order-payments/models.mjs';

const directory = new URL('../artifacts/async-order-payment-20261208/backend/', import.meta.url);
const enabled = process.env.DTH_ASYNC_PAYMENT_MONGO_TEST === '1';
test('Versioned asynchronous TEST settlement with durable receipts and build release', { skip: !enabled, timeout: 240000 }, async t => {
  await mkdir(directory, { recursive: true });
  let runtime, service;
  const report = { kind: 'Real owned MongoDB/current HTTP handlers; TEST adapter only', checks: [] };
  const password = `Only-test-${randomUUID()}-!`;
  try {
    runtime = await startDesktopTestApi({ apiPort: 0, testPayments: true, onAppReady: app => { service = app.locals.orderPaymentService; } });
    assert.ok(service); assert.equal(runtime.testPayments, true);
    async function request(path, { method = 'GET', body, session, headers = {} } = {}) {
      const response = await fetch(runtime.apiURL + path, { method, signal: AbortSignal.timeout(30000), redirect: 'error',
        headers: { Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json', ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }), ...headers },
        ...(body !== undefined && { body: JSON.stringify(body) }) });
      return { status: response.status, body: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
    }
    async function auth(action, email) {
      const r = await request(`/auth/${action}`, { method: 'POST', body: { email, password } });
      assert.equal(r.status, action === 'register' ? 201 : 200, JSON.stringify(r.body));
      return { id: r.body.user.id, email, cookie: r.cookie, csrf: r.body.csrf };
    }
    let owner = await auth('register', 'settlement-owner@dth.test');
    const stranger = await auth('register', 'settlement-stranger@dth.test');
    await auth('register', 'settlement-admin@dth.test'); await runtime.grantAdmin('settlement-admin@dth.test');
    const admin = await auth('login', 'settlement-admin@dth.test');
    const original = await Product.findOne({ id: 'ohlins' }).lean();
    const fixture = { ...original, _id: undefined, id: `test-auto-${randomUUID().slice(0, 8)}`, slug: `test-auto-${randomUUID().slice(0, 8)}`, name: 'Isolated automatic handoff',
      active: true, availabilityStatus: 'in_stock', stockQty: 10, buildReleasePolicy: 'automatic', price: 500000, currency: 'VND' };
    await Product.create(fixture);
    const items = [{ productId: fixture.id, vehicleId: 'yamaha-nvx-v2', quantity: 1 }];
    const details = { recipientName: 'Test Rider', phone: '0900000000', email: owner.email, addressLine: 'Only fixture address', city: 'Test City', note: '', fulfillment: 'demo-delivery', paymentMethod: 'demo-cod' };
    const quote = (await request('/cart/quote', { method: 'POST', body: { items } })).body.data;
    const checkout = { items, checkout: details, demoAcknowledged: true, expectedTotal: quote.total, expectedQuoteFingerprint: quote.fingerprint,
      idempotencyKey: randomUUID(), paymentFlow: 'sandbox-v1' };
    let base;
    await t.test('Concurrent checkout stores one accepted immutable order before requesting payment', async () => {
      const responses = await Promise.all([1, 2].map(() => request('/orders', { method: 'POST', session: owner, body: checkout })));
      assert.deepEqual(responses.map(r => r.status).sort(), [200, 201]);
      assert.equal(responses[0].body.data.id, responses[1].body.data.id);
      base = responses[0].body.data;
      assert.equal(base.commerce.payment.state, 'awaiting-request'); assert.equal(base.commerce.payment.request, null);
      assert.equal(base.commerce.build.releasePolicy, 'automatic'); assert.equal(base.commerce.build.snapshot.assetReady, true);
      assert.equal(await Order.countDocuments({ userId: owner.id }), 1);
      const confirmation = await request(`/orders/${base.id}/confirmation`, { session: owner });
      assert.equal(confirmation.status, 200); assert.equal(confirmation.body.data.issuer, 'DTH system'); assert.equal(confirmation.body.data.kind, 'order-confirmation');
      assert.equal((await request(`/orders/${base.id}/build`, { session: owner })).status, 403);
      assert.equal((await request(`/orders/${base.id}/payment-request`, { method: 'POST', session: stranger, body: {} })).status, 404);
      assert.equal((await request(`/orders/${base.id}/payment-request`, { method: 'POST', session: owner, body: { paid: true } })).status, 400);
    });
    async function copyOrder({ policy = 'automatic', manual = false } = {}) {
      const source = await Order.findOne({ id: base.id }).lean();
      const id = `DTH-TEST-${randomUUID().slice(0, 8).toUpperCase()}`;
      const commerce = structuredClone(source.commerce);
      commerce.revision = 0; commerce.confirmation.id = `CONF-${id}`;
      commerce.payment = { state: manual ? 'manual-review' : 'awaiting-request', provider: 'dth-test', environment: 'test', reference: id, request: null, receivedAmount: 0, receipt: null, transactions: [] };
      commerce.eligibility = { payment: manual ? 'manual-review' : 'eligible', reason: manual ? 'Controlled preorder review fixture.' : '' };
      commerce.build = { ...commerce.build, state: 'awaiting-payment', releasePolicy: policy, approval: null };
      delete commerce.build.releasedAt; delete commerce.build.releasedBy;
      commerce.notifications = [{ id: 'order-accepted', sender: 'DTH system', type: 'order-accepted', text: 'Controlled test order accepted.', createdAt: new Date().toISOString(), delivery: 'pending', attempts: 0 }];
      await Order.create({ ...source, _id: undefined, id, idempotencyKey: randomUUID(), requestHash: randomUUID(), commerce, paymentStatus: 'test-pending' });
      return id;
    }
    const get = async id => (await request(`/orders/${id}`, { session: owner })).body.data;
    const payRequest = async id => {
      const r = await request(`/orders/${id}/payment-request`, { method: 'POST', session: owner, body: {} }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data;
    };
    await t.test('Valid signed webhook while Admin is offline persists money, one receipt and one automatic release', async () => {
      await request('/auth/logout', { method: 'POST', session: admin, body: {} });
      const pending = await payRequest(base.id); assert.equal(pending.commerce.payment.state, 'pending');
      const transactionId = randomUUID();
      await service.createTestTransfer({ reference: base.id, amount: base.total, transactionId });
      const first = await get(base.id), frozen = structuredClone(first.commerce.build.snapshot);
      assert.equal(first.commerce.payment.state, 'verified'); assert.equal(first.commerce.build.state, 'released');
      assert.equal(first.commerce.build.releasedBy.type, 'system'); assert.equal(first.commerce.build.approval, null);
      assert.equal(first.status, 'demo-confirmed'); assert.equal(first.paymentStatus, 'test-verified');
      const provider = await SandboxTransfer.findOne({ transactionId }).lean(), envelope = service.sign(provider.payload);
      const webhookURL = new URL('/api/payments/test/webhook', runtime.apiURL);
      const post = signature => fetch(webhookURL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-DTH-Timestamp': envelope.timestamp, 'X-DTH-Signature': signature }, body: envelope.raw });
      assert.equal((await post('0'.repeat(64))).status, 401);
      assert.equal((await post(envelope.signature)).status, 200); assert.equal((await post(envelope.signature)).status, 200);
      const replayed = await get(base.id);
      assert.deepEqual(replayed.commerce.payment.receipt, first.commerce.payment.receipt);
      assert.equal(replayed.commerce.build.releasedAt, first.commerce.build.releasedAt);
      assert.equal(replayed.commerce.notifications.filter(n => n.type === 'build-released').length, 1);
      assert.equal(await PaymentTransaction.countDocuments({ transactionId }), 1);
      await Product.updateOne({ id: fixture.id }, { $set: { name: 'Changed later', price: 700000, modelUrl: '/models/changed.glb' } });
      assert.deepEqual((await get(base.id)).commerce.build.snapshot, frozen);
      const receipt = await request(`/orders/${base.id}/receipt`, { session: owner }); assert.equal(receipt.status, 200); assert.equal(receipt.body.data.testOnly, true);
      assert.equal((await request(`/orders/${base.id}/receipt`, { session: stranger })).status, 404);
      assert.equal((await request(`/orders/${base.id}/build`, { session: stranger })).status, 404);
      assert.equal((await request(`/orders/${base.id}/build`, { session: owner })).body.data.snapshot.configuration.vehicleId, 'yamaha-nvx-v2');
    });
    await t.test('Concurrent partial transfers reconcile the complete ledger without stale snapshot regression', async () => {
      const id = await copyOrder(); await payRequest(id);
      await Promise.all([1, 2].map(() => service.createTestTransfer({ reference: id, amount: base.total / 2 })));
      const order = await get(id); assert.equal(order.commerce.payment.receivedAmount, base.total); assert.equal(order.commerce.payment.state, 'verified');
      assert.equal(order.commerce.payment.receipt.transactionIds.length, 2); assert.equal(order.commerce.build.state, 'released');
      const over = await copyOrder(); await payRequest(over);
      await Promise.all([base.total, 1].map(amount => service.createTestTransfer({ reference: over, amount })));
      const excess = await get(over); assert.equal(excess.commerce.payment.receivedAmount, base.total + 1); assert.equal(excess.commerce.payment.state, 'reconciliation');
    });
    await t.test('Underpaid, overpaid, wrong account/currency/reference and late/pre-request funds remain durable for reconciliation', async () => {
      for (const [type, change] of [
        ['under', { amount: base.total - 1 }], ['over', { amount: base.total + 1 }], ['recipient', { recipient: 'WRONG-ACCOUNT' }],
        ['currency', { currency: 'USD' }], ['late', { receivedAt: new Date(Date.now() + 31 * 60000).toISOString() }],
        ['early', { receivedAt: new Date(Date.now() - 60000).toISOString() }],
      ]) {
        const id = await copyOrder(); await payRequest(id); const transactionId = randomUUID();
        await service.createTestTransfer({ reference: id, amount: base.total, transactionId, ...change });
        const order = await get(id); assert.equal(order.commerce.payment.state, 'reconciliation', type); assert.notEqual(order.commerce.build.state, 'released', type);
        const persisted = await PaymentTransaction.findOne({ transactionId }).lean(); assert.ok(persisted.verifiedAt); assert.equal(persisted.outcome, 'reconciliation');
      }
      const unmatched = randomUUID(); await service.createTestTransfer({ reference: 'DTH-UNKNOWN-REFERENCE', amount: base.total, transactionId: unmatched });
      assert.equal((await PaymentTransaction.findOne({ transactionId: unmatched }).lean()).outcome, 'reconciliation');
      await assert.rejects(service.createTestTransfer({ reference: 'DTH-UNKNOWN-REFERENCE', amount: base.total + 1, transactionId: unmatched }), /conflicts/);
    });
    await t.test('Lost webhook uses backend verification; failed notifications retry without losing settlement/releasing twice', async () => {
      const id = await copyOrder(); await payRequest(id);
      await service.createTestTransfer({ reference: id, amount: base.total }, { webhook: false });
      assert.equal((await get(id)).commerce.payment.state, 'pending');
      service.setNotifier(async () => { throw new Error('Controlled notification transport failure.'); });
      const recovered = await request(`/orders/${id}/payment-recheck`, { method: 'POST', session: owner, body: {} }); assert.equal(recovered.status, 200);
      const after = await get(id); assert.equal(after.commerce.payment.state, 'verified'); assert.equal(after.commerce.build.state, 'released');
      assert.ok(after.commerce.notifications.some(row => row.delivery === 'pending'));
      const receiptId = after.commerce.payment.receipt.id, releasedAt = after.commerce.build.releasedAt;
      service.setNotifier(async () => {});
      assert.equal((await request(`/orders/${id}/notifications/retry`, { method: 'POST', session: stranger, body: {} })).status, 404);
      assert.equal((await request(`/orders/${id}/notifications/retry`, { method: 'POST', session: owner, body: {} })).status, 200);
      const retried = await get(id); assert.ok(retried.commerce.notifications.every(row => row.delivery === 'sent'));
      assert.equal(retried.commerce.payment.receipt.id, receiptId); assert.equal(retried.commerce.build.releasedAt, releasedAt);
    });
    await t.test('Manual build release requires real Admin actions and records actor/time separately from money/shipment', async () => {
      const staff = await auth('login', admin.email), id = await copyOrder({ policy: 'admin-review' }); await payRequest(id);
      await service.createTestTransfer({ reference: id, amount: base.total });
      assert.equal((await get(id)).commerce.build.state, 'waiting-review');
      const path = `/admin/studio/orders/${id}/build-action`;
      assert.equal((await request(path, { method: 'POST', session: owner, body: { action: 'approve', expectedState: 'waiting-review' } })).status, 403);
      assert.equal((await request(path, { method: 'POST', session: staff, body: { action: 'release', expectedState: 'waiting-review' } })).status, 409);
      for (const [action, expectedState] of [['approve', 'waiting-review'], ['prepare', 'waiting-review'], ['release', 'preparing']]) {
        const r = await request(path, { method: 'POST', session: staff, body: { action, expectedState } }); assert.equal(r.status, 200, JSON.stringify(r.body));
      }
      const order = await get(id); assert.equal(order.commerce.build.state, 'released'); assert.equal(order.commerce.build.approval.actorEmail, admin.email);
      assert.equal(order.commerce.build.releasedBy.type, 'admin'); assert.ok(order.commerce.build.releasedAt); assert.equal(order.status, 'demo-confirmed');
      const manual = await copyOrder({ manual: true });
      assert.equal((await request(`/orders/${manual}/payment-request`, { method: 'POST', session: owner, body: {} })).status, 409);
      assert.equal((await get(manual)).commerce.payment.state, 'manual-review');
    });
    await t.test('New sessions reload the same receipt/configuration and Admin queues include unmatched transactions', async () => {
      await request('/auth/logout', { method: 'POST', session: owner, body: {} }); owner = await auth('login', owner.email);
      const reloaded = await get(base.id); assert.equal(reloaded.commerce.payment.state, 'verified'); assert.equal(reloaded.commerce.build.state, 'released');
      const staff = await auth('login', admin.email);
      const q = await request('/admin/studio/order-workflow?bucket=reconciliation&q=UNKNOWN', { session: staff });
      assert.equal(q.status, 200); assert.equal(q.body.data.length, 0); assert.equal(q.body.transactions.length, 1);
      const tx = q.body.transactions[0];
      const reviewed = await request(`/admin/studio/orders/${tx.reference}/payment-review`, { method: 'POST', session: staff, body: { transactionId: tx.transactionId, note: 'Recorded for external test reconciliation; no paid override.' } });
      assert.equal(reviewed.status, 200); assert.equal(reviewed.body.data, null); assert.equal(reviewed.body.transaction.reviews.length, 1);
      assert.equal((await PaymentTransaction.findOne({ transactionId: tx.transactionId }).lean()).outcome, 'reconciliation');
    });
    report.passed = true; report.checks.push('Actual checkout, HMAC webhook, ledger/CAS concurrency, amount/account/currency/time/reference reconciliation, missing webhook, durable receipt/release/outbox, Admin actor/ACL and session reload verified.');
  } finally {
    await runtime?.close();
    report.cleanup = 'Owned Mongo/API/AI/SSE resources closed and only verified disposable root removed.';
    await writeFile(new URL('mongo-verification.json', directory), JSON.stringify(report, null, 2));
  }
});
