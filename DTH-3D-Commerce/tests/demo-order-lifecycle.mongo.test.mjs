/** Opt-in real HTTP and MongoDB on test-owned ports/data; never Atlas or .env. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { access, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { NVX_VEHICLES } from '../shared/nvx.mjs';

test('Real isolated order creation, admin processing and customer persistence', {
  skip: process.env.DTH_DEMO_ORDER_MONGO_TEST !== '1', timeout: 120_000,
}, async t => {
  const executable = process.env.DTH_MONGOD_TEST_EXECUTABLE || 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
  assert.match(executable, /[\\/]mongod\.exe$/i);
  try { await access(executable); } catch { t.skip('Installed mongod is unavailable; no download attempted.'); return; }
  const output = fileURLToPath(new URL('../artifacts/demo-order-backend-20261206/', import.meta.url));
  await mkdir(output, { recursive: true });
  const parent = await realpath(output), prefix = 'private-mongo-', host = '127.0.0.1';
  const assets = await mkdtemp(join(parent, prefix)), dbPath = join(assets, 'db'); await mkdir(dbPath);
  const dbName = `dth_demo_orders_${randomUUID().replaceAll('-', '')}`;
  const keys = ['NODE_ENV', 'SHOP_ORIGINS', 'AI_ASSET_INBOX', 'AI_ASSET_OUTPUT', 'MESHY_API_KEY', 'MESHY_API_BASE'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  process.env.NODE_ENV = 'test'; process.env.SHOP_ORIGINS = 'http://127.0.0.1:5173';
  process.env.AI_ASSET_INBOX = join(assets, 'inbox'); process.env.AI_ASSET_OUTPUT = join(assets, 'output');
  process.env.MESHY_API_KEY = ''; delete process.env.MESHY_API_BASE;
  const { default: mongoose } = await import('mongoose');
  const { makeApp } = await import('../backend/commerce/app.mjs');
  const { Product, Vehicle, User, Session, Order } = await import('../backend/commerce/models.mjs');
  const report = { kind: 'Real HTTP and private MongoDB; no .env, Atlas, external provider or pre-existing database used', checks: [] };
  let child, stopped, startupError, mongoAdmin, verified = false, app, server, api;
  const guard = () => { assert.ok(verified); assert.equal(mongoose.connection.name, dbName); assert.equal(mongoose.connection.host, host); };
  async function startApi() {
    app = await makeApp(); await app.locals.aiAssetService.ready();
    server = app.listen(0, host); await once(server, 'listening');
    assert.ok(![5000, 5173, 5190, 27017].includes(server.address().port));
    api = `http://${host}:${server.address().port}/api/shop`;
  }
  async function stopApi() {
    app?.locals.supportHub?.close(); app?.locals.aiAssetService?.close();
    if (server?.listening) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    server = null;
  }
  async function request(path, { method = 'GET', body, session, headers = {} } = {}) {
    guard();
    const response = await fetch(api + path, { method, redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json',
        ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }) });
    return { status: response.status, json: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  }
  const password = 'Private local order test only 2026!';
  async function auth(action, email) {
    const response = await request(`/auth/${action}`, { method: 'POST', body: { email, password } });
    assert.equal(response.status, action === 'register' ? 201 : 200, JSON.stringify(response.json));
    return { id: response.json.user.id, email, cookie: response.cookie, csrf: response.json.csrf };
  }
  const v2 = 'yamaha-nvx-v2', v3 = 'yamaha-nvx-v3';
  const product = { id: 'fixture-order-shock', slug: 'fixture-order-shock', name: 'Isolated Shock', category: 'suspension',
    description: 'Disposable demo order integration fixture.', price: 500_000, currency: 'VND', active: true,
    vehicleIds: [v2, v3], availabilityStatus: 'in_stock', stockQty: 5 };
  const items = [{ productId: product.id, vehicleId: v2, quantity: 2 }];
  const immutable = value => ({ lines: value.lines, total: value.total, subtotal: value.subtotal, currency: value.currency,
    delivery: value.delivery, checkout: value.checkout, paymentStatus: value.paymentStatus, demoOnly: value.demoOnly });
  try {
    assert.equal(mongoose.connection.readyState, 0);
    const socket = createServer(); socket.listen(0, host); await once(socket, 'listening');
    const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
    assert.ok(![5000, 5173, 5190, 27017].includes(port));
    child = spawn(executable, ['--bind_ip', host, '--port', String(port), '--dbpath', dbPath, '--logpath', join(assets, 'mongod.log'), '--quiet'], { stdio: 'ignore', windowsHide: true });
    child.on('error', error => { startupError = error; }); stopped = new Promise(resolve => child.once('close', resolve));
    const uri = `mongodb://${host}:${port}`, deadline = Date.now() + 20_000; let options;
    while (Date.now() < deadline && !startupError && child.exitCode === null) {
      const probe = new mongoose.mongo.MongoClient(uri, { directConnection: true, serverSelectionTimeoutMS: 600, socketTimeoutMS: 4000 });
      try { options = await probe.db('admin').command({ getCmdLineOpts: 1 }); mongoAdmin = probe; break; }
      catch { await probe.close(); await delay(100); }
    }
    assert.ok(options && child.pid && !startupError, 'Owned temporary MongoDB must start');
    assert.equal(options.parsed.net.bindIp, host); assert.equal(options.parsed.net.port, port);
    assert.equal(await realpath(options.parsed.storage.dbPath), await realpath(dbPath));
    assert.equal(Number((await mongoAdmin.db('admin').command({ serverStatus: 1 })).pid), child.pid);
    verified = true;
    await mongoose.connect(uri, { dbName, directConnection: true, serverSelectionTimeoutMS: 5000 }); guard();
    report.mongoVersion = (await mongoAdmin.db('admin').command({ buildInfo: 1 })).version;
    report.checks.push('Owned MongoDB PID, loopback address, OS-assigned port, exact workspace dbPath and random database verified');
    await Promise.all([Product.init(), Vehicle.init(), User.init(), Session.init(), Order.init()]);
    await Vehicle.insertMany(NVX_VEHICLES); await Product.create(product); await startApi();
    const owner = await auth('register', 'order-owner@dth.test'), stranger = await auth('register', 'order-other@dth.test');
    const administrator = await auth('register', 'order-admin@dth.test');
    await User.updateOne({ _id: administrator.id }, { $set: { role: 'admin' } });
    const admin = await auth('login', administrator.email);
    const quote = (await request('/cart/quote', { method: 'POST', body: { items } })).json.data;
    assert.equal(quote.valid, true);
    const body = { items, demoAcknowledged: true, idempotencyKey: randomUUID(), expectedTotal: quote.total, expectedQuoteFingerprint: quote.fingerprint,
      checkout: { recipientName: 'Demo Rider', phone: '0900000000', email: owner.email, addressLine: '123 Private Fixture Road', city: 'Test City', fulfillment: 'demo-delivery', paymentMethod: 'demo-cod' } };
    let saved;
    await t.test('Concurrent checkout retries create one exact price/contact/SKU snapshot', async () => {
      const attempts = await Promise.all([1, 2].map(() => request('/orders', { method: 'POST', session: owner, body })));
      assert.ok(attempts.every(result => [200, 201].includes(result.status)), JSON.stringify(attempts));
      saved = attempts[0].json.data;
      assert.equal(attempts[1].json.data.id, saved.id); assert.equal(await Order.countDocuments(), 1);
      assert.equal(saved.total, 1_000_000); assert.equal(saved.lines[0].unitPrice, 500_000); assert.equal(saved.lines[0].quantity, 2);
      assert.equal(saved.status, 'demo-confirmed'); assert.equal(saved.paymentStatus, 'simulated'); assert.equal(saved.demoOnly, true);
      assert.equal(saved.checkout.paymentMethod, 'demo-cod');
      assert.equal((await Product.findOne({ id: product.id }).lean()).stockQty, 5, 'Demo checkout does not reserve/decrement indicative stock');
    });
    const detail = () => `/admin/studio/orders/${saved.id}`;
    const update = (expectedStatus, status, session = admin, extra = {}, headers) => request(`${detail()}/status`, { method: 'PUT', session, body: { expectedStatus, status, ...extra }, headers });
    await t.test('Actual sessions/CSRF/Origin and owner restrictions guard processing and customer reads', async () => {
      assert.equal((await update('demo-confirmed', 'demo-processing', null)).status, 401);
      for (const session of [owner, stranger]) assert.equal((await update('demo-confirmed', 'demo-processing', session)).status, 403);
      assert.equal((await update('demo-confirmed', 'demo-processing', admin, {}, { 'X-CSRF-Token': '' })).status, 403);
      assert.equal((await update('demo-confirmed', 'demo-processing', admin, {}, { Origin: 'https://untrusted.test' })).status, 403);
      assert.equal((await request(`/account/orders/${saved.id}`, { session: stranger })).status, 404);
      assert.equal((await request(`/orders/${saved.id}`, { session: stranger })).status, 404);
      assert.equal((await request('/account/orders', { session: stranger })).json.total, 0);
      assert.equal((await request(detail(), { session: owner })).status, 403);
    });
    await t.test('Admin search and legal CAS update appear in owner Account without changing payment/snapshots', async () => {
      const list = await request(`/admin/studio/orders?q=${saved.id}`, { session: admin });
      assert.equal(list.status, 200); assert.equal(list.json.total, 1);
      const changed = await update('demo-confirmed', 'demo-processing');
      assert.equal(changed.status, 200); assert.equal(changed.json.data.status, 'demo-processing');
      assert.equal(changed.json.data.customerEmail, owner.email); assert.deepEqual(immutable(changed.json.data), immutable(saved));
      const read = await request(`/account/orders/${saved.id}`, { session: owner });
      assert.equal(read.status, 200); assert.equal(read.json.data.status, 'demo-processing');
      assert.deepEqual(immutable(read.json.data), immutable(saved)); assert.ok(Number.isFinite(Date.parse(read.json.data.updatedAt)));
    });
    await t.test('Stale/invalid/mass-assigned transitions cannot mutate current records', async () => {
      const before = await Order.findOne({ id: saved.id }).lean();
      for (const [expected, status, extra, code] of [
        ['demo-confirmed', 'demo-processing', {}, 409], ['demo-processing', 'demo-completed', {}, 409],
        ['demo-processing', 'paid', {}, 400], ['demo-processing', 'demo-ready', { paymentStatus: 'paid' }, 400],
        ['demo-processing', 'demo-ready', { total: 1 }, 400],
      ]) assert.equal((await update(expected, status, admin, extra)).status, code);
      assert.deepEqual(await Order.findOne({ id: saved.id }).lean(), before);
    });
    await t.test('Competing valid admin edits have one winner and terminal state cannot reopen', async () => {
      const attempts = await Promise.all([update('demo-processing', 'demo-ready'), update('demo-processing', 'demo-cancelled')]);
      assert.deepEqual(attempts.map(result => result.status).sort(), [200, 409]);
      let current = (await request(`/account/orders/${saved.id}`, { session: owner })).json.data;
      assert.ok(['demo-ready', 'demo-cancelled'].includes(current.status));
      if (current.status === 'demo-ready') assert.equal((await update('demo-ready', 'demo-completed')).status, 200);
      current = (await request(`/account/orders/${saved.id}`, { session: owner })).json.data;
      assert.deepEqual(immutable(current), immutable(saved));
      assert.equal((await update(current.status, 'demo-processing')).status, 409);
    });
    await t.test('Restart/relogin retains state and replay returns original order despite catalog changes', async () => {
      const before = await Order.findOne({ id: saved.id }).lean();
      await Product.updateOne({ id: product.id }, { $set: { price: 900_000, active: false } });
      await stopApi(); await startApi();
      const fresh = await auth('login', owner.email);
      const read = await request(`/account/orders/${saved.id}`, { session: fresh });
      assert.equal(read.status, 200); assert.equal(read.json.data.status, before.status); assert.deepEqual(immutable(read.json.data), immutable(saved));
      const replay = await request('/orders', { method: 'POST', session: fresh, body });
      assert.equal(replay.status, 200); assert.equal(replay.json.data.id, saved.id); assert.equal(replay.json.data.status, before.status);
      assert.equal(await Order.countDocuments(), 1);
      const denied = await request('/orders', { method: 'POST', session: fresh, body: { ...body, idempotencyKey: randomUUID() } });
      assert.equal(denied.status, 409); assert.equal(await Order.countDocuments(), 1);
    });
    await t.test('Non-demo/unknown historical rows remain truthful and read-only', async () => {
      for (const change of [{ demoOnly: false, status: 'demo-confirmed' }, { demoOnly: true, status: 'unknown-history' }]) {
        await Order.updateOne({ id: saved.id }, { $set: change });
        const read = (await request(detail(), { session: admin })).json.data;
        assert.equal(read.demoOnly, change.demoOnly); assert.equal(read.status, change.status);
        const before = await Order.findOne({ id: saved.id }).lean();
        assert.equal((await update('demo-confirmed', 'demo-processing')).status, 409);
        assert.deepEqual(await Order.findOne({ id: saved.id }).lean(), before);
      }
    });
    report.checks.push('Concurrent exact create replay, immutable SKU/vehicle/contact/price snapshots, indicative stock/no reservation, real auth/CSRF/Origin/ownership, legal admin CAS, stale/invalid/terminal/non-demo denials, API restart/relogin and catalog-change replay passed');
    report.passed = true;
  } finally {
    try { await stopApi(); await mongoose.disconnect(); }
    finally {
      try { if (verified && child?.exitCode === null) await mongoAdmin.db('admin').command({ shutdown: 1, timeoutSecs: 0 }).catch(() => {}); }
      finally {
        await mongoAdmin?.close();
        if (child?.pid && child.exitCode === null && child.signalCode === null) child.kill();
        if (stopped) await stopped;
        const checked = await realpath(assets); assert.equal(dirname(checked), parent); assert.ok(basename(checked).startsWith(prefix));
        await rm(checked, { recursive: true, force: true, maxRetries: 4 });
        for (const key of keys) { if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key]; }
        report.cleanup = 'Owned MongoDB/API/SSE/AI-service resources stopped; exact verified workspace directory removed; environment restored';
        await writeFile(join(parent, 'mongo-verification.json'), JSON.stringify(report, null, 2));
      }
    }
  }
});
