/** Saved Build provenance -> immutable order, actual HTTP/private Mongo only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { startDesktopTestApi } from '../tools/run-desktop-test-api.mjs';
import { Product } from '../backend/commerce/models.mjs';

test('Saved Build updates and ordered snapshot remain separate and owned', { skip: process.env.DTH_FINAL_BUILD_ORDER_TEST !== '1', timeout: 120000 }, async t => {
  const output = new URL('../artifacts/desktop-final-20261208/contracts/', import.meta.url);
  await mkdir(output, { recursive: true });
  let runtime, owner, other, saved, order, original;
  const password = `Only-Test-${randomUUID()}!`, report = { environment: 'Current HTTP/private MongoDB, no Atlas or real transfers', checks: [] };
  try {
    runtime = await startDesktopTestApi({ apiPort: 0, testPayments: true });
    async function request(path, body, session = owner, method = body === undefined ? 'GET' : 'POST') {
      const response = await fetch(runtime.apiURL + path, { method, signal: AbortSignal.timeout(30000),
        headers: { Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json', ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }) },
        ...(body !== undefined && { body: JSON.stringify(body) }) });
      return { status: response.status, value: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
    }
    async function auth(action, email) {
      const r = await request('/auth/' + action, { email, password }, null);
      assert.equal(r.status, action === 'register' ? 201 : 200);
      return { id: r.value.user.id, cookie: r.cookie, csrf: r.value.csrf };
    }
    owner = await auth('register', 'final-owner@dth.test'); other = await auth('register', 'final-other@dth.test');
    const source = await Product.findOne({ id: 'profender' }).lean();
    const ids = ['final-contract-first', 'final-contract-second'];
    await Product.create(ids.map(id => ({ ...source, _id: undefined, id, slug: id, name: id, buildReleasePolicy: 'admin-review' })));
    const configuration = id => ({ schemaVersion: 1, revision: 0, vehicleId: 'yamaha-nvx-v2', selections: [{ category: 'suspension', productId: id }] });
    const items = [{ productId: ids[1], vehicleId: 'yamaha-nvx-v2', quantity: 1 }];
    let createBody;
    await t.test('Save, reload, update and duplicate update preserve one stable build ID', async () => {
      const r = await request('/account/builds', { name: 'Contract V2', configuration: configuration(ids[0]), idempotencyKey: randomUUID() });
      assert.equal(r.status, 201); saved = r.value.data;
      const patch = { revision: saved.revision, configuration: configuration(ids[1]), idempotencyKey: randomUUID() };
      const updates = await Promise.all([1, 2].map(() => request(`/account/builds/${saved.id}`, patch, owner, 'PUT')));
      assert.ok(updates.every(row => row.status === 200)); saved = updates[0].value.data;
      assert.equal(saved.revision, 1); assert.equal(updates[1].value.data.id, saved.id);
      const reloaded = await request(`/account/builds/${saved.id}`); assert.deepEqual(reloaded.value.data.configuration, saved.configuration);
      assert.equal((await request('/account/builds')).value.data.length, 1);
    });
    await t.test('Checkout pins the exact owned saved version, rejecting stale and foreign provenance', async () => {
      const parts = (await request('/cart/quote', { items })).value.data;
      const quoted = (await request('/order-quote', { items })).value.data;
      createBody = { items, idempotencyKey: randomUUID(), demoAcknowledged: true, expectedTotal: parts.total, expectedQuoteFingerprint: parts.fingerprint,
        paymentFlow: 'sandbox-v2', acceptedQuoteHash: quoted.quoteHash, acceptedQuoteTotal: quoted.total,
        requestedBuild: { id: saved.id, revision: saved.revision },
        checkout: { recipientName: 'Contract Test Rider', phone: '0900000000', email: 'final-owner@dth.test', note: '', fulfillment: 'walk-in-installation', paymentMethod: 'test-deposit' } };
      assert.equal((await request('/orders', { ...createBody, requestedBuild: { id: saved.id, revision: 0 } })).status, 409);
      assert.equal((await request('/orders', createBody, other)).status, 404);
      const r = await request('/orders', createBody); assert.equal(r.status, 201); order = r.value.data;
      original = structuredClone(order.commerce.build.snapshot);
      assert.deepEqual(original.sourceBuild, { id: saved.id, revision: 1, name: saved.name });
      assert.equal(original.configuration.selections[0].productId, ids[1]); assert.equal(original.assetReady, true);
      assert.equal(order.commerce.deposit.requiredAmount, 4250000);
    });
    await t.test('Later Garage edits never rewrite the ordered configuration or its create replay', async () => {
      const r = await request(`/account/builds/${saved.id}`, { revision: 1, name: 'Later Garage edit', configuration: configuration(ids[0]), idempotencyKey: randomUUID() }, owner, 'PUT');
      assert.equal(r.status, 200); assert.equal(r.value.data.revision, 2);
      const read = await request(`/orders/${order.id}`); assert.equal(read.status, 200); assert.deepEqual(read.value.data.commerce.build.snapshot, original);
      const replay = await request('/orders', createBody); assert.equal(replay.status, 200); assert.equal(replay.value.data.id, order.id);
      assert.deepEqual(replay.value.data.commerce.build.snapshot, original);
      assert.equal((await request('/orders')).value.data.length, 1);
    });
    await t.test('Re-login retains backend data; another account cannot read or modify its private records', async () => {
      await request('/auth/logout', {}); owner = await auth('login', 'final-owner@dth.test');
      assert.equal((await request(`/account/builds/${saved.id}`)).value.data.revision, 2);
      assert.deepEqual((await request(`/orders/${order.id}`)).value.data.commerce.build.snapshot, original);
      assert.equal((await request(`/account/builds/${saved.id}`, undefined, other)).status, 404);
      assert.equal((await request(`/account/builds/${saved.id}`, { revision: 2, name: 'Unauthorized' }, other, 'PUT')).status, 404);
      assert.equal((await request(`/orders/${order.id}`, undefined, other)).status, 404);
      assert.equal((await request(`/orders/${order.id}/receipt`, undefined, other)).status, 404);
      assert.equal((await request(`/orders/${order.id}/build`, undefined, other)).status, 404);
    });
    await t.test('V2 overpayment stays separate from remaining and an executed excess refund recalculates net funds', async () => {
      // Use the actual current provider adapter, with real staff HTTP permission.
      await auth('register', 'final-staff@dth.test'); await runtime.grantAdmin('final-staff@dth.test');
      const staff = await auth('login', 'final-staff@dth.test');
      const requested = await request(`/orders/${order.id}/payment-request`, { purpose: 'deposit' }); assert.equal(requested.status, 200);
      const paymentRequest = requested.value.data.commerce.payment.request;
      const { SandboxTransfer } = await import('../backend/commerce/order-payments/models.mjs');
      // Access the already-owned runtime's provider through its guarded helper.
      await runtime.testTransfer(paymentRequest.reference, 8600000);
      let result = (await request(`/orders/${order.id}`)).value.data;
      assert.equal(result.commerce.payment.netReceived, 8600000); assert.equal(result.commerce.payment.remaining, 0);
      assert.equal(result.commerce.payment.overpayment, 100000); assert.equal(result.commerce.payment.state, 'reconciliation');
      assert.notEqual(result.commerce.build.state, 'released');
      const transfer = await SandboxTransfer.findOne({ 'payload.reference': paymentRequest.reference }).lean(); assert.ok(transfer);
      const refund = { idempotencyKey: randomUUID(), amount: 100000, reason: 'Executed TEST excess refund.', executionReference: 'FINAL-EXCESS-REFUND-TEST', executed: true };
      assert.equal((await request(`/admin/studio/orders/${order.id}/refund`, refund, staff)).status, 200);
      assert.equal((await request(`/admin/studio/orders/${order.id}/refund`, refund, staff)).status, 200);
      result = (await request(`/orders/${order.id}`)).value.data;
      assert.equal(result.commerce.payment.confirmedCollections, 8600000); assert.equal(result.commerce.payment.refundedAmount, 100000);
      assert.equal(result.commerce.payment.netReceived, 8500000); assert.equal(result.commerce.payment.remaining, 0); assert.equal(result.commerce.payment.overpayment, 0);
      assert.notEqual(result.commerce.payment.state, 'verified', 'Labor has not been assessed or accepted, even though the parts total is covered.');
      assert.notEqual(result.commerce.build.state, 'released'); assert.deepEqual(result.commerce.build.snapshot, original);
    });
    report.passed = true; report.checks.push('Same-ID revision0->1->2; exact sourceBuild revision1; immutable order after later edits; replay one order; relogin and foreign ACL; V2 overpayment and duplicate excess refund/net funds.');
  } finally {
    await runtime?.close(); report.cleanup = 'Owned HTTP/Mongo/state directories closed and removed; environment restored.';
    await writeFile(new URL('build-order.json', output), JSON.stringify(report, null, 2));
  }
});
