/** Owned real Mongo/current API for async-payment QA; no .env or live data. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { startDesktopTestApi } from '../../tools/run-desktop-test-api.mjs';
import { DTH_WALK_IN_COMMERCE_CONFIG } from '../../backend/commerce/order-payments/dth-shop.config.mjs';

export async function startPaymentHarness({ configure, apiPort = 0, parentDirectory = fileURLToPath(new URL('./owned-runs/', import.meta.url)) } = {}) {
  let service, models, ownership, notify;
  const runtime = await startDesktopTestApi({ apiPort, testPayments: true, testCommerceConfig: structuredClone(DTH_WALK_IN_COMMERCE_CONFIG),
    parentDirectory,
    onAppReady: async (app, meta) => {
      ownership = meta;
      service = app.locals.orderPaymentService;
      assert.ok(service, 'Current async-payment service must be installed.');
      await service.ready?.();
      notify = (userId, notice) => app.locals.supportHub.publish(userId, 'order-change', { orderId: notice.orderId, notificationId: notice.id });
      models = await import('../../backend/commerce/models.mjs');
      // New explicit test SKUs share verified existing bytes; real catalog rows
      // and their stock/release policies are never changed for acceptance.
      const source = await models.Product.findOne({ id: 'profender' }).lean();
      assert.ok(source?.modelUrl && source?.imageUrl);
      const { _id, __v, createdAt, updatedAt, aiAssetSource, ...base } = source;
      await meta.guard();
      await models.Product.create([
        { ...base, id: 'sandbox-auto-shock', slug: 'sandbox-auto-shock', name: 'Sandbox automatic shock',
          description: 'Isolated test SKU; existing model bytes; automatic configuration release policy.',
          availabilityStatus: 'in_stock', stockQty: 10, buildReleasePolicy: 'automatic' },
        { ...base, id: 'sandbox-review-shock', slug: 'sandbox-review-shock', name: 'Sandbox reviewed shock',
          description: 'Isolated test SKU; existing model bytes; explicit administrator build review policy.',
          availabilityStatus: 'in_stock', stockQty: 10, buildReleasePolicy: 'admin-review' },
      ]);
      if (configure) { await meta.guard(); await configure({ service, models, guard: meta.guard }); }
    },
  });
  const origin = 'http://127.0.0.1:5173';
  async function request(path, { method = 'GET', body, session, headers = {} } = {}) {
    await ownership.guard();
    const response = await fetch(runtime.apiURL + path, { method, redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Origin: origin, 'Content-Type': 'application/json',
        ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }) });
    const contentType = response.headers.get('content-type') || '';
    return { status: response.status, body: contentType.includes('application/json') ? await response.json() : await response.text(),
      cookie: response.headers.getSetCookie()[0]?.split(';')[0], headers: response.headers };
  }
  const password = `Async-test-${randomUUID()}-Only!`;
  async function authenticate(action, email) {
    const result = await request('/auth/' + action, { method: 'POST', body: { email, password } });
    assert.equal(result.status, action === 'register' ? 201 : 200, result.body?.message);
    return { id: result.body.user.id, email, role: result.body.user.role, cookie: result.cookie, csrf: result.body.csrf };
  }
  try {
    const owner = await authenticate('register', 'async-owner@dth.test');
    const admin = await authenticate('register', 'async-admin@dth.test');
    const other = await authenticate('register', 'async-other@dth.test');
    await runtime.grantAdmin(admin.email);
    await request('/auth/logout', { method: 'POST', body: {}, session: owner });
    await request('/auth/logout', { method: 'POST', body: {}, session: other });
    assert.equal(await models.Session.countDocuments({ userId: admin.id }), 0, 'Admin is offline before payment.');
    return { origin, api: runtime.apiURL, runtime, service, models, password, owner, admin, other, request, notify,
      authenticate, guard: ownership.guard, close: runtime.close,
      async adminOffline() { await ownership.guard(); return await models.Session.countDocuments({ userId: admin.id }) === 0; },
    };
  } catch (error) { await runtime.close(); throw error; }
}
