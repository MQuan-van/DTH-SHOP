/** Real private Mongo + current API; owner-configured deposit, no booking/provider money. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { startDesktopTestApi } from '../tools/run-desktop-test-api.mjs';
import { Order, Product, Session } from '../backend/commerce/models.mjs';
import { PaymentTransaction } from '../backend/commerce/order-payments/models.mjs';
import { depositAmount, readTestCommerceConfig, settlementAmounts } from '../shared/deposit-commerce.mjs';
import { DTH_WALK_IN_COMMERCE_CONFIG } from '../backend/commerce/order-payments/dth-shop.config.mjs';

const out = new URL('../artifacts/deposit-walk-in-20261208/backend/', import.meta.url);
test('Deposit first, customer walks into shop, accepted labor, net balance and audited handover', { skip: process.env.DTH_DEPOSIT_MONGO_TEST !== '1', timeout: 240000 }, async t => {
  await mkdir(out, { recursive: true });
  let runtime, service, admin, owner, stranger, pristine, orderId;
  const password = `Private-${randomUUID()}-Only!`, report = { kind: 'Real current HTTP/private MongoDB; TEST provider with actual owner-supplied public shop/deposit policy', checks: [] };
  try {
    runtime = await startDesktopTestApi({ apiPort: 0, testPayments: true, onAppReady: app => { service = app.locals.orderPaymentService; } });
    async function request(path, { method = 'GET', body, session = owner } = {}) {
      const response = await fetch(runtime.apiURL + path, { method, signal: AbortSignal.timeout(30000), headers: { Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json', ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }) }, ...(body !== undefined && { body: JSON.stringify(body) }) });
      return { status: response.status, body: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
    }
    const auth = async (action, email) => {
      const r = await request(`/auth/${action}`, { method: 'POST', session: null, body: { email, password } }); assert.equal(r.status, action === 'register' ? 201 : 200);
      return { id: r.body.user.id, email, cookie: r.cookie, csrf: r.body.csrf };
    };
    owner = await auth('register', 'deposit-owner@dth.test'); stranger = await auth('register', 'deposit-stranger@dth.test');
    await auth('register', 'deposit-admin@dth.test'); await runtime.grantAdmin('deposit-admin@dth.test'); admin = await auth('login', 'deposit-admin@dth.test');
    const original = await Product.findOne({ id: 'ohlins' }).lean();
    const productId = `deposit-fixture-${randomUUID().slice(0, 8)}`;
    await Product.create({ ...original, _id: undefined, id: productId, slug: productId, name: 'Explicit isolated walk-in part', price: 8500000, active: true, stockQty: 10, availabilityStatus: 'in_stock', buildReleasePolicy: 'automatic' });
    const items = [{ productId, vehicleId: 'yamaha-nvx-v2', quantity: 1 }];
    const post = (path, body = {}, session = owner) => request(path, { method: 'POST', body, session });
    const get = async id => (await request(`/orders/${id}`)).body.data;
    const staff = async (id, action, expectedState) => { const r = await post(`/admin/studio/orders/${id}/installation-action`, { action, expectedState }, admin); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data; };
    const manual = (id, amount, extra = {}) => post(`/admin/studio/orders/${id}/manual-payment`, { idempotencyKey: randomUUID(), amount, method: 'cash', evidenceReference: `COUNTER-${randomUUID().slice(0, 8)}`, note: 'Staff explicitly counted the TEST collection.', confirmed: true, ...extra }, admin);
    const proposal = async (id, labor) => {
      const r = await post(`/admin/studio/orders/${id}/quote-proposal`, { idempotencyKey: randomUUID(), parts: 8500000, labor, fees: [], discount: 0, reason: 'Actual TEST labor assessment after the vehicle arrived at the shop.' }, admin);
      assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data.commerce.quote.proposals.at(-1);
    };
    const decide = async (id, p) => { const r = await post(`/orders/${id}/quote-decision`, { proposalId: p.id, decision: 'accept' }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data; };
    async function copyOrder() {
      const id = `DTH-DEP-${randomUUID().slice(0, 8).toUpperCase()}`, c = structuredClone(pristine.commerce);
      c.confirmation.id = `CONF-${id}`; c.payment.reference = id;
      await Order.create({ ...pristine, _id: undefined, id, idempotencyKey: randomUUID(), requestHash: randomUUID(), commerce: c });
      return id;
    }
    await t.test('Owner policy is 50% goods only; labor is unassessed until arrival, not free', async () => {
      assert.equal(readTestCommerceConfig('invalid'), null);
      assert.equal(depositAmount(8700000, DTH_WALK_IN_COMMERCE_CONFIG.deposit, 8500000), 4250000);
      assert.deepEqual(settlementAmounts(8700000, 4250000, 0), { confirmedCollections: 4250000, refundedAmount: 0, netReceived: 4250000, remaining: 4450000, overpayment: 0 });
      const q = await post('/order-quote', { items }); assert.equal(q.status, 200, JSON.stringify(q.body));
      const quote = q.body.data; assert.equal(quote.depositAmount, 4250000); assert.equal(quote.laborFinalized, false); assert.equal(quote.laborMode, 'at-shop'); assert.equal(quote.total, 8500000);
      assert.equal(quote.shop.name, 'DTH WORK SHOP'); assert.equal(quote.shop.address, '1159 Phạm Văn Bạch, Gò Vấp'); assert.equal(quote.shop.hours, '8h30–19h30'); assert.equal(quote.shop.testOnly, false);
      const cart = (await post('/cart/quote', { items })).body.data;
      const body = { items, demoAcknowledged: true, idempotencyKey: randomUUID(), expectedTotal: cart.total, expectedQuoteFingerprint: cart.fingerprint,
        paymentFlow: 'sandbox-v2', acceptedQuoteHash: quote.quoteHash, acceptedQuoteTotal: quote.total,
        checkout: { recipientName: 'Walk-in Test Rider', phone: '0900000000', email: owner.email, note: '', fulfillment: 'walk-in-installation', paymentMethod: 'test-deposit' } };
      assert.equal((await post('/orders', { ...body, acceptedQuoteTotal: quote.total + 1 })).status, 409);
      const duplicates = await Promise.all([post('/orders', body), post('/orders', body)]); assert.deepEqual(duplicates.map(r => r.status).sort(), [200, 201]);
      orderId = duplicates[0].body.data.id; pristine = await Order.findOne({ id: orderId }).lean();
      assert.equal(pristine.commerce.schemaVersion, 2); assert.equal(pristine.commerce.quote.accepted.quoteHash, quote.quoteHash);
      assert.equal(pristine.commerce.quote.accepted.laborFinalized, false); assert.equal(pristine.commerce.installation.state, 'awaiting-arrival');
    });
    await t.test('Admin offline deposit is verified but never marked fully paid or physically handed over', async () => {
      await post('/auth/logout', {}, admin); assert.equal(await Session.countDocuments({ userId: admin.id }), 0);
      const req = await post(`/orders/${orderId}/payment-request`, { purpose: 'deposit' }); assert.equal(req.status, 200);
      const paymentRequest = req.body.data.commerce.payment.request; assert.equal(paymentRequest.amount, 4250000); assert.equal(paymentRequest.purpose, 'deposit');
      const txid = randomUUID(); await service.createTestTransfer({ reference: paymentRequest.reference, amount: 4250000, transactionId: txid });
      const c = (await get(orderId)).commerce; assert.equal(c.payment.state, 'deposit-received', JSON.stringify(c.payment)); assert.equal(c.payment.netReceived, 4250000); assert.equal(c.payment.remaining, 4250000);
      assert.equal(c.payment.depositReceived, true); assert.notEqual(c.payment.state, 'verified'); assert.equal(c.build.state, 'awaiting-payment'); assert.equal(c.installation.state, 'awaiting-arrival');
      const received = await request(`/orders/${orderId}/receipt`); assert.equal(received.status, 200); assert.equal(received.body.data.targetPurpose, 'deposit'); assert.equal(received.body.data.payment.remaining, 4250000);
      assert.equal((await post(`/orders/${orderId}/payment-request`, { purpose: 'balance' })).status, 409);
      await service.accept((await import('../backend/commerce/order-payments/models.mjs')).SandboxTransfer ? (await (await import('../backend/commerce/order-payments/models.mjs')).SandboxTransfer.findOne({ transactionId: txid }).lean()).payload : null);
      assert.equal(await PaymentTransaction.countDocuments({ transactionId: txid }), 1);
      assert.equal((await request(`/orders/${orderId}/build`)).status, 403);
    });
    await t.test('Actual check-in, disclosed labor and customer acceptance precede work and new balance', async () => {
      admin = await auth('login', admin.email);
      assert.equal((await post(`/admin/studio/orders/${orderId}/installation-action`, { action: 'check-in', expectedState: 'awaiting-arrival' }, owner)).status, 403);
      await staff(orderId, 'check-in', 'awaiting-arrival');
      assert.equal((await post(`/admin/studio/orders/${orderId}/installation-action`, { action: 'start-work', expectedState: 'received' }, admin)).status, 409);
      const p = await proposal(orderId, 200000);
      let c = (await get(orderId)).commerce; assert.equal(c.quote.accepted.total, 8500000); assert.equal(c.payment.remaining, 4250000); assert.equal(c.quote.proposals.at(-1).state, 'pending');
      assert.equal((await post(`/orders/${orderId}/quote-decision`, { proposalId: p.id, decision: 'accept' }, stranger)).status, 404);
      const accepted = await decide(orderId, p); c = accepted.commerce;
      assert.equal(c.quote.accepted.total, 8700000); assert.equal(c.quote.accepted.laborFinalized, true); assert.equal(c.payment.netReceived, 4250000); assert.equal(c.payment.remaining, 4450000);
      assert.equal(c.payment.requiresReconciliation, false); assert.equal(c.deposit.requiredAmount, 4250000); assert.equal(c.quote.history.length, 2);
      await staff(orderId, 'start-work', 'received'); await staff(orderId, 'complete-work', 'in-progress');
      assert.equal((await post(`/admin/studio/orders/${orderId}/installation-action`, { action: 'handover', expectedState: 'work-completed' }, admin)).status, 409);
    });
    await t.test('Final net balance produces full receipt/build and only actual staff handover', async () => {
      const r = await post(`/orders/${orderId}/payment-request`, { purpose: 'balance' }); assert.equal(r.status, 200);
      const paymentRequest = r.body.data.commerce.payment.request; assert.equal(paymentRequest.amount, 4450000);
      await service.createTestTransfer({ reference: paymentRequest.reference, amount: paymentRequest.amount });
      const paid = (await get(orderId)).commerce; assert.equal(paid.payment.state, 'verified'); assert.equal(paid.payment.netReceived, 8700000); assert.equal(paid.payment.remaining, 0); assert.equal(paid.build.state, 'released');
      assert.equal(paid.installation.state, 'work-completed'); assert.equal(paid.build.releasedBy.type, 'system');
      const handed = await staff(orderId, 'handover', 'work-completed'); assert.equal(handed.commerce.installation.state, 'handed-over'); assert.equal(handed.commerce.installation.handedOverBy.actorEmail, admin.email);
      assert.equal((await request(`/orders/${orderId}/build`, { session: stranger })).status, 404);
      const receipt = (await request(`/orders/${orderId}/receipt`)).body.data; assert.equal(receipt.payment.remaining, 0); assert.equal(receipt.quote.total, 8700000); assert.equal(receipt.payment.netReceived, 8700000);
    });
    await t.test('Verified staff cash and executed refunds are idempotent; a refund request alone changes nothing', async () => {
      const id = await copyOrder(), key = randomUUID();
      assert.equal((await manual(id, 4250000, { idempotencyKey: key, confirmed: false })).status, 400);
      const body = { idempotencyKey: key, amount: 4250000, method: 'cash', evidenceReference: 'COUNTED-TEST-CASH', note: 'Actual staff counted TEST cash.', confirmed: true };
      assert.equal((await post(`/admin/studio/orders/${id}/manual-payment`, body, admin)).status, 200); assert.equal((await post(`/admin/studio/orders/${id}/manual-payment`, body, admin)).status, 200);
      assert.equal((await get(id)).commerce.payment.netReceived, 4250000);
      const refund = { idempotencyKey: randomUUID(), amount: 100000, reason: 'Executed TEST partial refund.', executionReference: 'TEST-REFUND-EXECUTED', executed: false };
      assert.equal((await post(`/admin/studio/orders/${id}/refund`, refund, admin)).status, 400); assert.equal((await get(id)).commerce.payment.refundedAmount, 0);
      refund.executed = true; assert.equal((await post(`/admin/studio/orders/${id}/refund`, refund, admin)).status, 200); assert.equal((await post(`/admin/studio/orders/${id}/refund`, refund, admin)).status, 200);
      const c = (await get(id)).commerce; assert.equal(c.payment.confirmedCollections, 4250000); assert.equal(c.payment.refundedAmount, 100000); assert.equal(c.payment.netReceived, 4150000); assert.equal(c.payment.remaining, 4350000); assert.equal(c.payment.depositReceived, false);
      assert.equal((await post(`/admin/studio/orders/${id}/refund`, { ...refund, idempotencyKey: randomUUID(), amount: 5000000 }, admin)).status, 409);
    });
    await t.test('Quote proposals retain old requests and cannot increase charges before acceptance', async () => {
      const id = await copyOrder(); await manual(id, 4250000); await staff(id, 'check-in', 'awaiting-arrival');
      await decide(id, await proposal(id, 200000)); await staff(id, 'start-work', 'received');
      const first = (await post(`/orders/${id}/payment-request`, { purpose: 'balance' })).body.data.commerce.payment.request;
      const p = await proposal(id, 300000); assert.equal((await get(id)).commerce.payment.remaining, 4450000);
      assert.equal((await post(`/admin/studio/orders/${id}/installation-action`, { action: 'complete-work', expectedState: 'in-progress' }, admin)).status, 409);
      await decide(id, p);
      const second = (await post(`/orders/${id}/payment-request`, { purpose: 'balance' })).body.data.commerce.payment.request;
      assert.notEqual(first.reference, second.reference); assert.equal(first.amount, 4450000); assert.equal(second.amount, 4550000);
      const c = (await get(id)).commerce; assert.equal(c.payment.requests.find(row => row.reference === first.reference).amount, 4450000); assert.equal(c.quote.history.length, 3);
      assert.equal((await post(`/admin/studio/orders/${id}/quote-proposal`, { idempotencyKey: randomUUID(), parts: 8500000, labor: 0, fees: [], discount: 5000000, reason: 'Invalid quote below required goods deposit.' }, admin)).status, 409);
    });
    await t.test('Missing/deferred webhook and wrong/late transfers preserve ledger; session refresh retains all state', async () => {
      const id = await copyOrder(), r = await post(`/orders/${id}/payment-request`, { purpose: 'deposit' });
      const ref = r.body.data.commerce.payment.request.reference;
      await service.createTestTransfer({ reference: ref, amount: 4250000 }, { webhook: false }); assert.equal((await get(id)).commerce.payment.netReceived, 0);
      assert.equal((await post(`/orders/${id}/payment-recheck`)).status, 200); assert.equal((await get(id)).commerce.payment.netReceived, 4250000);
      await service.createTestTransfer({ reference: ref, amount: 100000, receivedAt: new Date(Date.now() + 31 * 60000).toISOString() });
      const c = (await get(id)).commerce; assert.equal(c.payment.netReceived, 4350000); assert.equal(c.payment.state, 'reconciliation'); assert.equal(c.payment.requiresReconciliation, true);
      await post('/auth/logout'); owner = await auth('login', owner.email); assert.equal((await get(orderId)).commerce.installation.state, 'handed-over');
      const queues = await request('/admin/studio/order-workflow?bucket=completed', { session: admin }); assert.equal(queues.status, 200); assert.ok(queues.body.data.some(order => order.id === orderId));
    });
    await t.test('Concurrent deposit halves and competing refund commands cannot regress or over-refund the net ledger', async () => {
      const id = await copyOrder();
      const r = await post(`/orders/${id}/payment-request`, { purpose: 'deposit' }), reference = r.body.data.commerce.payment.request.reference;
      await Promise.all([1, 2].map(() => service.createTestTransfer({ reference, amount: 2125000 })));
      let c = (await get(id)).commerce; assert.equal(c.payment.netReceived, 4250000); assert.equal(c.payment.state, 'deposit-received'); assert.equal(c.payment.transactions.length, 2);
      const refunds = await Promise.all([1, 2].map(() => post(`/admin/studio/orders/${id}/refund`, { idempotencyKey: randomUUID(), amount: 3000000, reason: 'Competing TEST refund cap check.', executionReference: `EXEC-${randomUUID().slice(0, 8)}`, executed: true }, admin)));
      assert.deepEqual(refunds.map(row => row.status).sort(), [200, 409]);
      c = (await get(id)).commerce; assert.equal(c.payment.confirmedCollections, 4250000); assert.equal(c.payment.refundedAmount, 3000000); assert.equal(c.payment.netReceived, 1250000); assert.equal(c.payment.remaining, 7250000);
      assert.equal((await request(`/admin/studio/order-workflow?bucket=all`, { session: stranger })).status, 403);
      const bypass = await request(`/admin/studio/orders/${id}/status`, { method: 'PUT', session: admin, body: { expectedStatus: 'demo-confirmed', status: 'demo-processing' } });
      assert.equal(bypass.status, 409);
    });
    await t.test('A refund suspends current download eligibility; repayment restores the same historical release once', async () => {
      // Edge arithmetic/CAS checks use the same service after real route ACL was
      // established above, without weakening the retained 40/minute HTTP limit.
      const cash = (id, amount) => service.manualPayment(id, { idempotencyKey: randomUUID(), amount, method: 'cash', evidenceReference: 'TEST-COUNTER-VERIFIED', note: 'Staff counted TEST cash.', confirmed: true }, admin);
      const id = await copyOrder(); await cash(id, 4250000); await service.installationAction(id, { action: 'check-in', expectedState: 'awaiting-arrival' }, admin);
      const proposed = await service.proposeQuote(id, { idempotencyKey: randomUUID(), parts: 8500000, labor: 0, fees: [], discount: 0, reason: 'Explicitly assessed zero TEST labor after arrival.' }, admin);
      await service.quoteDecision(owner.id, id, { proposalId: proposed.commerce.quote.proposals.at(-1).id, decision: 'accept' }); await cash(id, 4250000);
      const before = (await get(id)).commerce; assert.equal(before.build.state, 'released'); assert.equal((await request(`/orders/${id}/build`)).status, 200);
      const refund = { idempotencyKey: randomUUID(), amount: 100000, reason: 'Executed TEST refund prior to handover.', executionReference: 'EXEC-REFUND-ACCESS', executed: true };
      await service.refund(id, refund, admin);
      assert.equal((await get(id)).commerce.payment.remaining, 100000); assert.equal((await request(`/orders/${id}/build`)).status, 403);
      await cash(id, 100000);
      const after = (await get(id)).commerce; assert.equal(after.payment.remaining, 0); assert.equal((await request(`/orders/${id}/build`)).status, 200);
      assert.equal(after.build.version, before.build.version); assert.equal(after.build.releasedAt, before.build.releasedAt);
      assert.equal(after.notifications.filter(row => row.type === 'build-released').length, 1);
    });
    await t.test('Provider and manually verified collection IDs are independently scoped', async () => {
      const id = await copyOrder(), requested = await service.paymentRequest(owner.id, id, 'deposit');
      const reference = requested.commerce.payment.request.reference;
      await service.manualPayment(id, { idempotencyKey: randomUUID(), amount: 2125000, method: 'cash', evidenceReference: 'COUNTER-COLLISION-TEST', note: 'TEST counter collection.', confirmed: true }, admin);
      const manualId = (await get(id)).commerce.payment.transactions.find(row => row.provider === 'manual-test').transactionId;
      await service.createTestTransfer({ reference, amount: 2125000, transactionId: manualId });
      const c = (await get(id)).commerce; assert.equal(c.payment.netReceived, 4250000); assert.equal(c.payment.receipt.transactionIds.length, 2);
      assert.equal(new Set(c.payment.receipt.transactionIds).size, 2); assert.equal(await PaymentTransaction.countDocuments({ transactionId: manualId }), 2);
      const review = { transactionId: manualId, note: 'Choose the exact source for this collision.', resolution: 'note' };
      await assert.rejects(service.reviewTransaction(id, review, admin), error => error.status === 409);
      await service.reviewTransaction(id, { ...review, provider: 'dth-test' }, admin);
      const manualRow = await PaymentTransaction.findOne({ provider: 'manual-test', transactionId: manualId }).lean(); assert.equal(manualRow.reviews.length, 0);
    });
    await t.test('Accepted quote and balance remain atomic when the following ledger refresh fails', async () => {
      const id = await copyOrder();
      const cash = amount => service.manualPayment(id, { idempotencyKey: randomUUID(), amount, method: 'cash', evidenceReference: 'TEST-ATOMIC-QUOTE', note: 'Staff verified TEST cash.', confirmed: true }, admin);
      const propose = labor => service.proposeQuote(id, { idempotencyKey: randomUUID(), parts: 8500000, labor, fees: [], discount: 0, reason: 'Disclosed TEST work for atomic quote verification.' }, admin);
      await cash(4250000); await service.installationAction(id, { action: 'check-in', expectedState: 'awaiting-arrival' }, admin);
      const first = await propose(0);
      await service.quoteDecision(owner.id, id, { proposalId: first.commerce.quote.proposals.at(-1).id, decision: 'accept' });
      await cash(4250000);
      const before = (await get(id)).commerce; assert.equal(before.build.state, 'released'); assert.equal(before.payment.remaining, 0);
      const proposed = await propose(200000), proposalId = proposed.commerce.quote.proposals.at(-1).id;
      assert.equal((await request(`/orders/${id}/build`)).status, 403, 'Pending work review temporarily pauses access without raising accepted liability.');
      const originalFind = PaymentTransaction.find;
      try {
        PaymentTransaction.find = () => { throw new Error('Injected isolated ledger refresh failure'); };
        await assert.rejects(service.quoteDecision(owner.id, id, { proposalId, decision: 'accept' }), /Injected isolated ledger refresh failure/);
      } finally { PaymentTransaction.find = originalFind; }
      const interrupted = (await get(id)).commerce;
      assert.equal(interrupted.quote.accepted.total, 8700000); assert.equal(interrupted.quote.history.length, 3);
      assert.equal(interrupted.payment.netReceived, 8500000); assert.equal(interrupted.payment.remaining, 200000);
      assert.equal(interrupted.payment.state, 'balance-due'); assert.equal(interrupted.payment.receipt.financial.remaining, 200000);
      assert.equal(interrupted.build.state, 'released', 'Historical release metadata is retained.');
      assert.equal((await request(`/orders/${id}/build`)).status, 403, 'Historical release cannot bypass the newly accepted debt.');
      const retried = await service.quoteDecision(owner.id, id, { proposalId, decision: 'accept' });
      assert.equal(retried.commerce.quote.history.length, 3); assert.equal(retried.commerce.payment.remaining, 200000);
      await cash(200000);
      const after = (await get(id)).commerce; assert.equal((await request(`/orders/${id}/build`)).status, 200);
      assert.equal(after.build.version, before.build.version); assert.equal(after.build.releasedAt, before.build.releasedAt);
      assert.equal(after.notifications.filter(row => row.type === 'build-released').length, 1);
    });
    await t.test('Interrupted refund reservation prevents handover until its idempotent execution is reconciled', async () => {
      const id = await copyOrder();
      await Order.updateOne({ id }, { $set: { 'commerce.build.releasePolicy': 'admin-review' } });
      const cash = amount => service.manualPayment(id, { idempotencyKey: randomUUID(), amount, method: 'cash', evidenceReference: 'TEST-REFUND-RESERVATION', note: 'Staff verified TEST cash.', confirmed: true }, admin);
      await cash(4250000); await service.installationAction(id, { action: 'check-in', expectedState: 'awaiting-arrival' }, admin);
      const proposed = await service.proposeQuote(id, { idempotencyKey: randomUUID(), parts: 8500000, labor: 0, fees: [], discount: 0, reason: 'Explicit zero TEST labor assessed at shop.' }, admin);
      await service.quoteDecision(owner.id, id, { proposalId: proposed.commerce.quote.proposals.at(-1).id, decision: 'accept' });
      await cash(4250000); await service.installationAction(id, { action: 'start-work', expectedState: 'received' }, admin);
      await service.installationAction(id, { action: 'complete-work', expectedState: 'in-progress' }, admin);
      await service.buildAction(id, { action: 'approve', expectedState: 'waiting-review' }, admin);
      await service.buildAction(id, { action: 'prepare', expectedState: 'waiting-review' }, admin);
      const refund = { idempotencyKey: randomUUID(), amount: 100000, reason: 'Executed TEST refund interrupted before ledger write.', executionReference: 'EXEC-RESERVED-RETRY', executed: true };
      const originalUpdate = PaymentTransaction.updateOne;
      try {
        PaymentTransaction.updateOne = () => { throw new Error('Injected isolated refund ledger write interruption'); };
        await assert.rejects(service.refund(id, refund, admin), /Injected isolated refund ledger write interruption/);
      } finally { PaymentTransaction.updateOne = originalUpdate; }
      assert.equal((await get(id)).commerce.refundExecutions[refund.idempotencyKey].state, 'reserved');
      assert.equal((await request(`/orders/${id}/build`)).status, 403);
      await assert.rejects(service.buildAction(id, { action: 'release', expectedState: 'preparing' }, admin), error => error.status === 409 && /current accepted quote/.test(error.message));
      await assert.rejects(service.installationAction(id, { action: 'handover', expectedState: 'work-completed' }, admin), error => error.status === 409);
      await service.refund(id, refund, admin);
      const after = (await get(id)).commerce; assert.equal(after.refundExecutions[refund.idempotencyKey].state, 'executed');
      assert.equal(after.payment.refundedAmount, 100000); assert.equal(after.payment.remaining, 100000);
      await cash(100000); await service.buildAction(id, { action: 'release', expectedState: 'preparing' }, admin);
      await service.installationAction(id, { action: 'handover', expectedState: 'work-completed' }, admin);
      assert.equal((await get(id)).commerce.installation.state, 'handed-over');
    });
    report.passed = true; report.checks.push('Actual 50% parts deposit/labor-at-shop policy, concurrent order retry, offline provider deposit, no full-paid claim, real check-in/labor proposal/customer accept, full balance/build/actual handover, manual cash/refund idempotency, request history, missing/late events and owner ACL.');
  } finally {
    await runtime?.close(); report.cleanup = 'Owned HTTP/Mongo/SSE/AI/test-payment resources closed; verified temporary directory removed; environment restored.';
    await writeFile(new URL('mongo-verification.json', out), JSON.stringify(report, null, 2));
  }
});
