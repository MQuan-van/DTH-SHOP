/** Opt-in real HTTP/Mongo acceptance on a private mongod process and private API ports. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { createBuild235 } from '../shared/build-configuration235.mjs';
import { NVX_VEHICLES } from '../shared/nvx.mjs';
import { verifyBuild, verifyProductionAuth } from './lib/release-build-smoke.mjs';

const loopback = '127.0.0.1';
const folderPrefix = 'dth-journey250a-';
const [v1, v2, v3] = NVX_VEHICLES.map(vehicle => vehicle.id);
const baseCatalog = JSON.parse(await readFile(new URL('../shared/catalog.json', import.meta.url), 'utf8'));
const part = id => {
  const found = baseCatalog.products.find(product => product.id === id);
  assert.ok(found, `Missing catalog fixture ${id}`);
  return found;
};

// Exact storefront identity verified separately by a read-only catalog request.
// These records belong exclusively to the disposable test instance.
const ttx = {
  id: 'ohlins', slug: 'ohlins', name: 'Ohlins TTX', category: 'suspension', price: 25_000_000,
  finish: 'Yellow - Black', modelUrl: '/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb',
  imageUrl: '/previews/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.webp',
  vehicleIds: [v1, v3, v2], availabilityStatus: 'preorder', active: true,
};
const alternative = { ...part('vector-suspension'), price: 3_050_000, vehicleIds: [v2], active: true };
const mirror = { ...part('apex-mirrors'), price: 650_000, vehicleIds: [v1], active: true };
const limited = { ...alternative, id: 'isolated-limited-suspension', slug: 'isolated-limited-suspension',
  name: 'Limited suspension fixture', availabilityStatus: 'in_stock', stockQty: 2, price: 1_000_000 };
const selection = product => ({ productId: product.id, category: product.category });
const buildPath = '/account/builds';

async function reservePort() {
  const server = createServer();
  server.listen(0, loopback);
  await once(server, 'listening');
  try { return server.address().port; }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

async function listen(app, port = 0) {
  const server = app.listen(port, loopback);
  await once(server, 'listening');
  return server;
}

function createRequester(api, origin) {
  return async (path, { method = 'GET', body, session, csrf = session?.csrf, requestOrigin = origin } = {}) => {
    const response = await fetch(`${api}${path}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: {
        Origin: requestOrigin, 'Content-Type': 'application/json',
        ...(session && { Cookie: session.cookie }), ...(csrf && { 'X-CSRF-Token': csrf }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    return { status: response.status, json: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  };
}

async function authenticate(request, action, email, password) {
  const result = await request(`/auth/${action}`, { method: 'POST', body: { email, password } });
  assert.equal(result.status, action === 'register' ? 201 : 200, `Isolated ${action} status`);
  assert.ok(result.cookie && result.json.csrf && result.json.user?.id, `Isolated ${action} session established`);
  return { email, id: result.json.user.id, cookie: result.cookie, csrf: result.json.csrf };
}

async function openSupportStream(api, session) {
  const controller = new AbortController();
  try {
    const response = await fetch(`${api}/chat/events`, {
      headers: { Cookie: session.cookie }, redirect: 'error',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/event-stream/);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    return {
      close: () => controller.abort(),
      async nextEvent() {
        for (;;) {
          const end = pending.indexOf('\n\n');
          if (end !== -1) {
            const name = /^event: (.+)$/m.exec(pending.slice(0, end))?.[1];
            pending = pending.slice(end + 2);
            if (name) return name;
          } else {
            const { value, done } = await reader.read();
            if (done) return null;
            pending += decoder.decode(value, { stream: true });
          }
        }
      },
    };
  } catch (error) {
    controller.abort();
    throw error;
  }
}

async function startPrivateMongo(root, MongoClient) {
  const dbPath = join(root, 'mongo');
  const mongoLog = join(root, 'mongod.log');
  await mkdir(dbPath);
  const executable = process.env.DTH_MONGOD_TEST_EXECUTABLE ||
    (process.platform === 'win32' ? 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe' : 'mongod');
  if (process.env.DTH_MONGOD_TEST_EXECUTABLE) {
    assert.ok(isAbsolute(executable) && /^mongod(?:\.exe)?$/i.test(basename(executable)),
      'Provide an absolute mongod executable path.');
  }
  const port = await reservePort();
  assert.ok(port > 1024 && port !== 27017, 'The isolated process requires a nondefault loopback port.');
  const child = spawn(executable, ['--bind_ip', loopback, '--port', String(port), '--dbpath', dbPath,
    '--logpath', mongoLog, '--quiet'], { stdio: 'ignore', windowsHide: true });
  let startupError = false;
  child.on('error', () => { startupError = true; });
  const stopped = new Promise(resolve => child.once('close', resolve));
  const connection = `mongodb://${loopback}:${port}`;
  let admin;
  let verified = false;

  async function stop() {
    try {
      if (verified && child.exitCode === null) {
        // Mongo closes its socket during successful shutdown. The child exit is the acknowledgment.
        await admin.db('admin').command({ shutdown: 1, timeoutSecs: 0 }).catch(() => {});
      }
    } finally {
      await admin?.close();
      if (child.pid && child.exitCode === null && child.signalCode === null) child.kill();
      await stopped;
    }
  }

  try {
    const deadline = Date.now() + 15_000;
    let opts;
    let probeFailure = '';
    while (Date.now() < deadline && !startupError && child.exitCode === null) {
      // This is a read-only command. Do not connect app models until process and path are verified.
      // A driver whose first discovery failed can retain a closed topology.
      const probe = new MongoClient(connection, { directConnection: true, serverSelectionTimeoutMS: 600, socketTimeoutMS: 4000 });
      try {
        opts = await probe.db('admin').command({ getCmdLineOpts: 1 });
        admin = probe;
        break;
      } catch (error) {
        probeFailure = error.name;
        await probe.close();
      }
      await delay(100);
    }
    if (!opts || !child.pid || child.exitCode !== null) {
      const log = await readFile(mongoLog, 'utf8').catch(() => '');
      const events = log.trim().split('\n').slice(-5).map(line => {
        try { return JSON.parse(line)?.msg; } catch { return undefined; }
      }).filter(Boolean);
      throw new Error(`Private mongod verification failed (${probeFailure || 'process startup'}). ${events.join(' | ')}`);
    }
    assert.equal(opts.parsed?.net?.bindIp === loopback, true, 'Mongo bind address guard');
    assert.equal(opts.parsed?.net?.port === port, true, 'Mongo port guard');
    assert.equal(await realpath(opts.parsed?.storage?.dbPath) === await realpath(dbPath), true, 'Mongo data directory guard');
    const status = await admin.db('admin').command({ serverStatus: 1 });
    assert.equal(Number(status.pid) === child.pid, true, 'Mongo process identity guard');
    verified = true;
    return { connection, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

test('Step 25.0A runs the active commerce API on a private MongoDB process', {
  skip: process.env.DTH_CUSTOMER_JOURNEY250A_LOCAL_TEST !== '1', timeout: 360_000,
}, async t => {
  const browser = process.env.DTH_CUSTOMER_JOURNEY250A_BROWSER === '1';
  const realJourney = process.env.DTH_CUSTOMER_JOURNEY250A_REAL_MODELS === '1';
  const built = process.env.DTH_RELEASE_BUILD_TEST === '1';
  const screenshots = process.env.DTH_CUSTOMER_JOURNEY250A_SCREENSHOTS;
  if (browser) assert.ok(screenshots && isAbsolute(screenshots), 'Set an absolute screenshot directory before browser acceptance.');
  const browserPort = await reservePort();
  const origin = `http://${loopback}:${browserPort}`;
  const tmpParent = await realpath(tmpdir());
  const tmpRoot = await mkdtemp(join(tmpParent, folderPrefix));
  const dbName = `dth_journey250a_${randomUUID().replaceAll('-', '')}`;
  const password = `Private journey test ${randomUUID()}`;
  let mongo, mongoose, app, server;

  try {
    process.env.NODE_ENV = 'test';
    process.env.SHOP_ORIGINS = origin;
    process.env.AI_ASSET_INBOX = join(tmpRoot, 'inbox');
    process.env.AI_ASSET_OUTPUT = join(tmpRoot, 'generated');
    process.env.MESHY_API_KEY = '';
    delete process.env.MESHY_API_BASE;
    mongoose = (await import('mongoose')).default;
    mongo = await startPrivateMongo(tmpRoot, mongoose.mongo.MongoClient);
    assert.match(dbName, /^dth_journey250a_[a-f0-9]{32}$/);
    await mongoose.connect(mongo.connection, { dbName, directConnection: true, serverSelectionTimeoutMS: 5000 });
    assert.equal(mongoose.connection.name, dbName);
    assert.equal(mongoose.connection.host, loopback);
    const { makeApp } = await import('../backend/commerce/app.mjs');
    const { Product, Vehicle, User, Session, Order, SavedBuild } = await import('../backend/commerce/models.mjs');
    const { cookieToken, digest } = await import('../backend/commerce/security.mjs');
    await Promise.all([Product.init(), Vehicle.init(), User.init(), Session.init(), Order.init()]);
    await Vehicle.insertMany(NVX_VEHICLES);
    await Product.insertMany([ttx, alternative, mirror, limited]);
    const originalCwd = process.cwd();
    if (built) process.chdir(tmpRoot);
    try { app = await makeApp(); }
    finally { if (built) process.chdir(originalCwd); }
    await app.locals.aiAssetService.ready();
    server = await listen(app, built ? browserPort : 0);
    const api = `http://${loopback}:${server.address().port}/api/shop`;
    const request = createRequester(api, origin);
    const owner = await authenticate(request, 'register', 'api-journey-owner@dth.test', password);
    const second = await authenticate(request, 'login', owner.email, password);
    const stranger = await authenticate(request, 'register', 'api-journey-other@dth.test', password);
    if (process.env.DTH_WORKSHOP_LIVE_AUTH === '1') await t.test('Workshop Chrome register/login through the real isolated API', async () => {
      const { runWorkshopLiveAuth } = await import('./browser/workshop-live-auth.mjs');
      const email = `workshop-live-${randomUUID()}@dth.test`;
      const result = await runWorkshopLiveAuth({ api, origin, password, email, cacheDir: join(tmpRoot, 'workshop-vite-cache'),
        screenshots: process.env.DTH_WORKSHOP_SCREENSHOTS });
      assert.equal(await User.countDocuments({ _id: result.userId, email }), 1);
      assert.ok(await Session.countDocuments({ userId: result.userId }) >= 1);
    });
    if (built) await t.test('Release build static assets, deep links, catalog and API/asset errors', () => verifyBuild(origin, ttx));
    if (built && process.env.DTH_RELEASE_HTTPS_TEST === '1') {
      await t.test('Production HTTPS login, cookie flags, Origin, CSRF and Admin authorization', async () => {
        await verifyProductionAuth(makeApp, await reservePort(), owner, password);
      });
    }

    await t.test('Saved Build owner isolation, two-session revision conflict and current catalog review', async () => {
      const archived = { ...limited, id: 'isolated-archived-suspension', slug: 'isolated-archived-suspension' };
      await Product.create(archived);
      const configuration = { ...createBuild235(v2), selections: [selection(archived)] };
      const body = { name: 'API V2 saved build', idempotencyKey: randomUUID(), configuration };
      const create = (session, payload = body) => request(buildPath, { method: 'POST', session, body: payload });
      assert.equal((await request(buildPath)).status, 401);
      assert.equal((await request(buildPath, { method: 'POST', session: owner, csrf: 'invalid', body })).status, 403);
      assert.equal((await request(buildPath, { method: 'POST', session: owner, requestOrigin: 'https://invalid.test', body })).status, 403);
      const created = await create(owner);
      assert.equal(created.status, 201);
      const saved = created.json.data;
      assert.deepEqual(saved.configuration, configuration);
      assert.equal(saved.revision, 0);
      const path = `${buildPath}/${saved.id}`;
      const replay = await create(second);
      assert.equal(replay.status, 200);
      assert.equal(replay.json.data.id, saved.id);
      const read = await request(path, { session: second });
      assert.equal(read.status, 200);
      assert.equal(read.json.data.revision, saved.revision);
      for (const method of ['GET', 'PUT', 'DELETE']) {
        const attemptedEdit = method === 'PUT' ? { name: 'Different name', revision: 0 } : { revision: 0 };
        const options = { session: stranger, method, ...(method !== 'GET' && { body: attemptedEdit }) };
        assert.equal((await request(path, options)).status, 404, `Other owner ${method} access`);
      }
      const writes = await Promise.all([owner, second].map((session, index) => request(path, {
        method: 'PUT', session, body: { revision: 0, name: `API V2 edit ${index + 1}` },
      })));
      assert.deepEqual(writes.map(result => result.status).sort(), [200, 409]);
      const winner = writes.find(result => result.status === 200).json.data;
      assert.equal(winner.revision, 1);
      await Product.updateOne({ id: archived.id }, { $set: { price: 1_250_000 } });
      const repriced = await request(path, { session: second });
      assert.equal(repriced.json.data.name, winner.name);
      assert.equal(repriced.json.data.catalogReview.total, 1_250_000);
      await Product.updateOne({ id: archived.id }, { $set: { vehicleIds: [v1] } });
      const incompatible = await request(path, { session: second });
      assert.equal(incompatible.json.data.catalogReview.rows[0].status, 'incompatible');
      await Product.updateOne({ id: archived.id }, { $set: { active: false, vehicleIds: [v2] } });
      const inactive = await request(path, { session: second });
      assert.equal(inactive.json.data.catalogReview.rows[0].status, 'inactive');
      assert.deepEqual(inactive.json.data.configuration.selections, configuration.selections);
      assert.equal((await Product.deleteOne({ id: archived.id })).deletedCount, 1);
      const removed = await request(path, { session: second });
      assert.equal(removed.json.data.catalogReview.rows[0].status, 'missing');
      assert.deepEqual(removed.json.data.configuration.selections, configuration.selections);
      assert.equal(await SavedBuild.countDocuments({ userId: owner.id }), 1);
    });

    await t.test('Real quote guards, stale price, idempotent checkout and immutable order history', async () => {
      await Product.updateOne({ id: limited.id }, { $set: { active: true, vehicleIds: [v2], price: 1_250_000 } });
      const line = { productId: limited.id, vehicleId: v2, quantity: 1 };
      const items = [line, { productId: mirror.id, vehicleId: v1, quantity: 2 }];
      const quote = items => request('/cart/quote', { method: 'POST', body: { items } });
      const initial = (await quote(items)).json.data;
      assert.equal(initial.valid, true);
      assert.equal(initial.source, 'api');
      assert.equal(initial.total, 1_250_000 + mirror.price * 2);
      const badLines = (await quote([{ ...line, vehicleId: v3 }, { ...line, productId: 'missing-fixture-sku' }])).json.data;
      assert.deepEqual(badLines.lines.map(row => row.status), ['incompatible', 'unavailable']);
      assert.equal(badLines.total, null);
      assert.equal((await quote([{ ...line, quantity: 3 }])).json.data.valid, false);
      assert.equal((await quote([{ ...line, quantity: 11 }])).status, 400);
      const body = { items, expectedTotal: initial.total, expectedQuoteFingerprint: initial.fingerprint,
        idempotencyKey: randomUUID(), demoAcknowledged: true };
      const submit = (session, payload, csrf) => request('/orders', { method: 'POST', body: payload, session, csrf });
      assert.equal((await submit(null, body)).status, 401);
      assert.equal((await submit(owner, body, 'invalid')).status, 403);
      await Product.updateOne({ id: limited.id }, { $set: { price: 1_500_000 } });
      assert.equal((await submit(owner, body)).status, 409);
      assert.equal(await Order.countDocuments({ userId: owner.id }), 0);
      const current = (await quote(items)).json.data;
      const reviewed = { ...body, expectedTotal: current.total, expectedQuoteFingerprint: current.fingerprint };
      const created = await submit(owner, reviewed);
      assert.equal(created.status, 201);
      await Product.updateOne({ id: limited.id }, { $set: { price: 1_750_000 } });
      const replay = await submit(second, reviewed);
      assert.equal(replay.status, 200);
      assert.equal(replay.json.data.id, created.json.data.id);
      assert.equal((await submit(second, { ...reviewed, items: items.slice(0, 1) })).status, 409);
      const orderPath = `/account/orders/${created.json.data.id}`;
      const history = await request(orderPath, { session: owner });
      assert.equal(history.status, 200);
      assert.equal(history.json.data.total, current.total);
      assert.equal(history.json.data.lines.find(row => row.productId === limited.id).unitPrice, 1_500_000);
      assert.equal(history.json.data.lines.find(row => row.productId === mirror.id).vehicleId, v1);
      assert.equal(await Order.countDocuments({ userId: owner.id }), 1);
      assert.equal(await SavedBuild.countDocuments({ userId: owner.id }), 1);
      assert.equal((await request(orderPath, { session: stranger })).status, 404);
      const expired = await Session.updateOne({ tokenHash: digest(cookieToken(owner.cookie)), userId: owner.id }, { $set: { expiresAt: new Date(0) } });
      assert.equal(expired.matchedCount, 1);
      assert.equal((await request(orderPath, { session: owner })).status, 401);
      assert.equal((await request(orderPath, { session: second })).status, 200);
    });

    await t.test('Logout disconnects only its own support stream across two same-owner sessions', async () => {
      const leaving = await authenticate(request, 'login', owner.email, password);
      const leavingStream = await openSupportStream(api, leaving);
      let stayingStream;
      try {
        stayingStream = await openSupportStream(api, second);
        assert.equal(await leavingStream.nextEvent(), 'ready');
        assert.equal(await stayingStream.nextEvent(), 'ready');
        assert.equal((await request('/auth/logout', { method: 'POST', body: {}, session: leaving })).status, 200);
        assert.equal(await leavingStream.nextEvent(), 'session-ended');
        assert.equal(await leavingStream.nextEvent(), null);
        await app.locals.supportHub.publish(owner.id, 'change', { conversationId: randomUUID() });
        assert.equal(await stayingStream.nextEvent(), 'change', 'The other session still receives live updates');
        assert.equal((await request(buildPath, { session: leaving })).status, 401);
        assert.equal((await request(buildPath, { session: second })).status, 200);
      } finally {
        leavingStream.close();
        stayingStream?.close();
      }
    });

    if (browser) await t.test('Chrome customer journey and two-session conflicts through the real API and database', async () => {
      await Promise.all([ttx.modelUrl, ttx.imageUrl].map(path => access(new URL(`../frontend/public${path}`, import.meta.url))));
      const { runCustomerJourney250A } = await import('./browser/customer-journey250a.mjs');
      const customer = await authenticate(request, 'register', 'journey-rider@dth.test', password);
      const other = await authenticate(request, 'register', 'journey-other@dth.test', password);
      const identity = ({ email, id }) => ({ email, id });
      const updatePrice = async (price, productId = ttx.id) => {
        assert.ok([ttx.id, alternative.id].includes(productId) && Number.isSafeInteger(price) && price > 0);
        const result = await Product.updateOne({ id: productId }, { $set: { price } });
        assert.equal(result.matchedCount, 1);
      };
      const expireOwner = async () => {
        const result = await Session.updateMany({ userId: customer.id }, { $set: { expiresAt: new Date(0) } });
        assert.ok(result.matchedCount >= 1, 'Isolated browser owner had an active session to expire');
      };
      const setAvailability = async active => {
        const result = await Product.updateOne({ id: ttx.id }, { $set: { active } });
        assert.equal(result.matchedCount, 1);
      };
      const { orderId, total, buildId, mobileOrderId } = await runCustomerJourney250A({
        api, origin, cacheDir: join(tmpRoot, 'vite-cache'), screenshots, owner: identity(customer), stranger: identity(other),
        password, ttx, alternative, mirror, v1, v2, v3, updatePrice, expireOwner, built, realJourney, setAvailability,
      });
      assert.ok(orderId && Number.isSafeInteger(total) && buildId, 'Browser returned verified order and build identifiers');
      const order = await Order.findOne({ id: orderId, userId: customer.id }).lean();
      const build = await SavedBuild.findOne({ id: buildId, userId: customer.id }).lean();
      assert.equal(await Order.countDocuments({ userId: customer.id }), 1);
      assert.equal(order?.total, total);
      assert.equal(order?.demoOnly, true);
      assert.deepEqual(order.lines.map(row => [row.productId, row.vehicleId]).sort(), [[mirror.id, v1], [ttx.id, v2]].sort());
      assert.ok(build?.revision >= 2, 'Saved Build revision persisted after checkout');
      assert.equal(build.configuration.vehicleId, v2);
      assert.deepEqual(build.configuration.selections, [selection(ttx)]);
      if (realJourney) {
        assert.ok(mobileOrderId && mobileOrderId !== orderId);
        const mobileOrder = await Order.findOne({ id: mobileOrderId, userId: other.id }).lean();
        assert.equal(await Order.countDocuments({ userId: other.id }), 1);
        assert.equal(mobileOrder?.demoOnly, true);
        assert.deepEqual(mobileOrder.lines.map(line => [line.productId, line.vehicleId, line.quantity]), [[ttx.id, v2, 1]]);
      }
    });
  } finally {
    try {
      app?.locals.supportHub?.close();
      app?.locals.aiAssetService?.close();
      if (server?.listening) {
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
      }
      await mongoose?.disconnect();
    } finally {
      await mongo?.stop();
      const checked = await realpath(tmpRoot);
      assert.ok(checked === tmpRoot && dirname(checked) === tmpParent && basename(checked).startsWith(folderPrefix),
        'Only the directory created for this test run can be deleted.');
      await rm(checked, { recursive: true, force: true, maxRetries: 4 });
    }
  }
});
