import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Order, Product, User } from '../backend/commerce/models.mjs';
import { isDemoOrderStatus, nextOrderStatuses, orderStatusLabel, ORDER_STATUSES, validateDemoOrderTransition } from '../shared/order-status.mjs';
import { startAccountHarness } from '../artifacts/saved-build-loop-20261206/harness.mjs';

test('Demo fulfilment is a bounded forward-only lifecycle separate from payment', () => {
  const expected = {
    'demo-confirmed': ['demo-processing', 'demo-cancelled'],
    'demo-processing': ['demo-ready', 'demo-cancelled'],
    'demo-ready': ['demo-completed'], 'demo-completed': [], 'demo-cancelled': [],
  };
  assert.deepEqual(ORDER_STATUSES, Object.keys(expected));
  for (const from of ORDER_STATUSES) {
    assert.equal(isDemoOrderStatus(from), true);
    assert.match(orderStatusLabel(from), /^Demo /);
    assert.deepEqual(nextOrderStatuses(from), expected[from]);
    for (const to of ORDER_STATUSES) {
      if (expected[from].includes(to)) assert.deepEqual(validateDemoOrderTransition({ expectedStatus: from, status: to }), { expectedStatus: from, status: to });
      else assert.throws(() => validateDemoOrderTransition({ expectedStatus: from, status: to }), error => error.status === 409);
    }
  }
  for (const value of [null, 'paid', 'delivered', '__proto__', 'toString', [], {}]) {
    assert.equal(isDemoOrderStatus(value), false);
    assert.equal(orderStatusLabel(value), 'Status unavailable');
    assert.deepEqual(nextOrderStatuses(value), []);
  }
  for (const body of [null, [], {}, { status: 'demo-processing' }, { expectedStatus: 'paid', status: 'demo-processing' },
    { expectedStatus: { $ne: '' }, status: 'demo-processing' }, { expectedStatus: 'demo-confirmed', status: 'demo-processing', paymentStatus: 'paid' }]) {
    assert.throws(() => validateDemoOrderTransition(body), error => error.status === 400);
  }
});

test('Actual order HTTP handlers: customer checkout → admin transition → owner reload', async t => {
  const h = await startAccountHarness();
  try {
    const passwordHash = h.records().users.find(user => user.email === h.owner.email).passwordHash;
    await User.create({ email: 'order-admin@dth.test', passwordHash, role: 'admin', disabled: false });
    const login = await h.request('/auth/login', { method: 'POST', body: { email: 'order-admin@dth.test', password: h.password } });
    assert.equal(login.status, 200);
    const admin = { cookie: login.cookie, csrf: login.json.csrf, id: login.json.user.id };
    const product = h.snapshot.products.find(row => row.id === 'ohlins');
    const items = [{ productId: product.id, vehicleId: 'yamaha-nvx-v2', quantity: 2 }];
    const quoted = await h.request('/cart/quote', { method: 'POST', body: { items } });
    assert.equal(quoted.status, 200); assert.equal(quoted.json.data.valid, true);
    const body = { items, demoAcknowledged: true, idempotencyKey: randomUUID(), expectedTotal: quoted.json.data.total,
      expectedQuoteFingerprint: quoted.json.data.fingerprint,
      checkout: { recipientName: 'Isolated Rider', phone: '0900000000', email: h.owner.email, addressLine: '123 Test Road', city: 'Test City', fulfillment: 'demo-delivery', paymentMethod: 'demo-cod' } };
    const created = await h.request('/orders', { method: 'POST', session: h.owner, body });
    assert.equal(created.status, 201);
    const order = created.json.data, detail = `/admin/studio/orders/${order.id}`;
    const transition = (expectedStatus, status, session = admin, extras = {}) => h.request(`${detail}/status`, { method: 'PUT', session, body: { expectedStatus, status, ...extras } });
    const immutable = value => ({ lines: value.lines, subtotal: value.subtotal, delivery: value.delivery, total: value.total,
      currency: value.currency, checkout: value.checkout, paymentStatus: value.paymentStatus, demoOnly: value.demoOnly });

    await t.test('Server snapshots and create replay survive catalog changes without a duplicate', async () => {
      assert.equal(order.total, product.price * 2);
      assert.equal(order.paymentStatus, 'simulated'); assert.equal(order.status, 'demo-confirmed');
      assert.equal(order.checkout.paymentMethod, 'demo-cod'); assert.equal(order.demoOnly, true);
      const beforeCount = h.records().orders.length;
      await Product.updateOne({ id: product.id }, { $set: { price: product.price + 5000 } });
      const replay = await h.request('/orders', { method: 'POST', session: h.owner, body });
      assert.equal(replay.status, 200); assert.equal(replay.json.data.id, order.id);
      assert.deepEqual(immutable(replay.json.data), immutable(order));
      assert.equal(h.records().orders.length, beforeCount);
      const changed = await h.request('/orders', { method: 'POST', session: h.owner, body: { ...body, items: [{ ...items[0], quantity: 3 }] } });
      assert.equal(changed.status, 409);
    });

    await t.test('Indicative stock policy is rechecked before a new order and aggregated across vehicle lines', async () => {
      const beforeCount = h.records().orders.length;
      await Product.updateOne({ id: product.id }, { $set: { availabilityStatus: 'in_stock', stockQty: 1 } });
      const split = [{ productId: product.id, vehicleId: 'yamaha-nvx-v2', quantity: 1 },
        { productId: product.id, vehicleId: 'yamaha-nvx-v3', quantity: 1 }];
      const quote = await h.request('/cart/quote', { method: 'POST', body: { items: split } });
      assert.equal(quote.status, 200); assert.equal(quote.json.data.valid, false);
      assert.ok(quote.json.data.lines.every(line => line.status === 'unavailable'));
      const denied = await h.request('/orders', { method: 'POST', session: h.owner, body: { ...body, idempotencyKey: randomUUID() } });
      assert.equal(denied.status, 409); assert.equal(h.records().orders.length, beforeCount);
      await Product.updateOne({ id: product.id }, { $set: { availabilityStatus: 'out_of_stock' } });
      assert.equal((await h.request('/cart/quote', { method: 'POST', body: { items } })).json.data.valid, false);
      await Product.updateOne({ id: product.id }, { $set: { availabilityStatus: 'in_stock', stockQty: 2 } });
      const allowed = (await h.request('/cart/quote', { method: 'POST', body: { items } })).json.data;
      assert.equal(allowed.valid, true); assert.equal(allowed.inventoryChecked, false, 'Demo availability is not a real reservation');
      assert.equal(h.records().orders.length, beforeCount);
      await Product.updateOne({ id: product.id }, { $set: { availabilityStatus: 'demo', stockQty: 0 } });
    });

    await t.test('Admin search/detail expose actual snapshots and separately stored states', async () => {
      const search = await h.request(`/admin/studio/orders?q=${order.id}`, { session: admin });
      assert.equal(search.status, 200); assert.equal(search.json.total, 1);
      assert.equal(search.json.data[0].status, 'demo-confirmed');
      const read = await h.request(detail, { session: admin });
      assert.equal(read.status, 200); assert.equal(read.json.data.customerEmail, h.owner.email);
      assert.deepEqual(immutable(read.json.data), immutable(order));
      assert.ok(Number.isFinite(Date.parse(read.json.data.updatedAt)));
    });

    await t.test('Anonymous/customer/CSRF attempts cannot process orders, and foreign customer reads stay private', async () => {
      assert.equal((await h.request(detail)).status, 401);
      const before = h.records().orders.find(row => row.id === order.id);
      assert.equal((await transition('demo-confirmed', 'demo-processing', null)).status, 401);
      for (const session of [h.owner, h.other]) assert.equal((await transition('demo-confirmed', 'demo-processing', session)).status, 403);
      assert.equal((await transition('demo-confirmed', 'demo-processing', { ...admin, csrf: 'invalid' })).status, 403);
      assert.equal((await h.request(`/account/orders/${order.id}`, { session: h.other })).status, 404);
      assert.equal((await h.request(`/orders/${order.id}`, { session: h.other })).status, 404);
      assert.deepEqual(h.records().orders.find(row => row.id === order.id), before);
    });

    await t.test('A valid update changes only the order state; customer reload sees it', async () => {
      const updated = await transition('demo-confirmed', 'demo-processing');
      assert.equal(updated.status, 200); assert.equal(updated.json.data.status, 'demo-processing');
      assert.deepEqual(immutable(updated.json.data), immutable(order));
      const customer = await h.request(`/account/orders/${order.id}`, { session: h.owner });
      assert.equal(customer.status, 200); assert.equal(customer.json.data.status, 'demo-processing');
      assert.deepEqual(immutable(customer.json.data), immutable(order));
    });

    await t.test('Mass assignment, skipped/backward edges and unknown states make no write', async () => {
      const before = h.records().orders.find(row => row.id === order.id);
      for (const [expectedStatus, status, extra, code] of [
        ['demo-processing', 'demo-ready', { paymentStatus: 'paid' }, 400],
        ['demo-processing', 'demo-ready', { total: 1 }, 400],
        ['demo-processing', 'demo-completed', {}, 409],
        ['demo-processing', 'demo-confirmed', {}, 409],
        ['demo-processing', 'paid', {}, 400],
      ]) assert.equal((await transition(expectedStatus, status, admin, extra)).status, code);
      assert.deepEqual(h.records().orders.find(row => row.id === order.id), before);
    });

    await t.test('Two admins racing different valid transitions have exactly one winner', async () => {
      const results = await Promise.all([transition('demo-processing', 'demo-ready'), transition('demo-processing', 'demo-cancelled')]);
      assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
      const current = (await h.request(`/account/orders/${order.id}`, { session: h.owner })).json.data;
      assert.ok(['demo-ready', 'demo-cancelled'].includes(current.status));
      assert.deepEqual(immutable(current), immutable(order));
      const repeated = await transition('demo-processing', current.status);
      assert.equal(repeated.status, 409);
      if (current.status === 'demo-ready') assert.equal((await transition('demo-ready', 'demo-completed')).status, 200);
      const terminal = (await h.request(`/account/orders/${order.id}`, { session: h.owner })).json.data;
      assert.deepEqual(nextOrderStatuses(terminal.status), []);
      assert.deepEqual(immutable(terminal), immutable(order));
      const replay = await h.request('/orders', { method: 'POST', session: h.owner, body });
      assert.equal(replay.status, 200); assert.equal(replay.json.data.id, order.id);
      assert.equal(replay.json.data.status, terminal.status, 'A replay is the existing order, not a second confirmed order');
    });

    await t.test('Non-demo and unknown historical orders are explicit read-only records', async () => {
      for (const change of [{ demoOnly: false, status: 'demo-confirmed' }, { demoOnly: true, status: 'legacy-state' }]) {
        await Order.updateOne({ id: order.id }, { $set: change });
        const read = (await h.request(detail, { session: admin })).json.data;
        assert.equal(read.demoOnly, change.demoOnly); assert.equal(read.status, change.status);
        const before = h.records().orders.find(row => row.id === order.id);
        assert.equal((await transition('demo-confirmed', 'demo-processing')).status, 409);
        assert.deepEqual(h.records().orders.find(row => row.id === order.id), before);
      }
      const missing = await h.request('/admin/studio/orders/unknown/status', { method: 'PUT', session: admin, body: { expectedStatus: 'demo-confirmed', status: 'demo-processing' } });
      assert.equal(missing.status, 404);
    });
  } finally { await h.close(); }
});
