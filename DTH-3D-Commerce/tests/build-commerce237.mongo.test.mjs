/** Opt-in integration using a disposable MongoDB database and a private Express listener. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { NVX_VEHICLES } from '../shared/nvx.mjs';

const browserPort = 5237;
const origin = `http://127.0.0.1:${browserPort}`;
const v2 = NVX_VEHICLES[1].id;
const v3 = NVX_VEHICLES[2].id;
const ttx = { id: 'fixture-ohlins-ttx', slug: 'fixture-ohlins-ttx', name: 'Ohlins TTX', category: 'suspension',
  description: 'Isolated checkout fixture.', finish: 'Yellow / Black', imageUrl: '/previews/gallery24/ohlins-ttx.png',
  price: 2_150_000, vehicleIds: [v2], active: true };
const mirror = { id: 'fixture-existing-mirror', slug: 'fixture-existing-mirror', name: 'Fixture mirror', category: 'mirrors',
  description: 'Isolated existing bag line.', price: 310_000, vehicleIds: [v3], active: true };
const inactive = { ...ttx, id: 'fixture-inactive', slug: 'fixture-inactive', name: 'Fixture inactive', active: false };
const ttxLine = { productId: ttx.id, vehicleId: v2, quantity: 1 };
const mirrorLine = { productId: mirror.id, vehicleId: v3, quantity: 2 };

test('Build to Commerce uses the existing quote, saved build, checkout and order contracts', {
  skip: process.env.DTH_BUILD_COMMERCE237_LOCAL_TEST !== '1', timeout: 120_000,
}, async t => {
  const dbName = `dth_bc237_test_${randomUUID().replaceAll('-', '')}`;
  const temp = await realpath(tmpdir());
  const assets = await mkdtemp(join(temp, 'dth-bc237-test-'));
  process.env.NODE_ENV = 'test';
  process.env.SHOP_ORIGINS = origin;
  process.env.AI_ASSET_INBOX = join(assets, 'inbox');
  process.env.AI_ASSET_OUTPUT = join(assets, 'output');
  const { default: mongoose } = await import('mongoose');
  const { makeApp } = await import('../backend/commerce/app.mjs');
  const { Product, Vehicle, User, Session, Order, SavedBuild } = await import('../backend/commerce/models.mjs');
  const password = 'Isolated test password 237 only!';
  let app, server, api;

  async function request(path, { method = 'GET', body, session, csrf = session?.csrf } = {}) {
    const response = await fetch(`${api}${path}`, {
      method,
      headers: {
        Origin: origin, 'Content-Type': 'application/json',
        ...(session && { Cookie: session.cookie }),
        ...(csrf && { 'X-CSRF-Token': csrf }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    return { status: response.status, json: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  }

  async function register(email) {
    const result = await request('/auth/register', { method: 'POST', body: { email, password } });
    assert.equal(result.status, 201, JSON.stringify(result.json));
    assert.ok(result.cookie);
    return { id: result.json.user.id, csrf: result.json.csrf, cookie: result.cookie, email };
  }

  try {
    await mongoose.connect(`mongodb://127.0.0.1:27017/${dbName}`, { serverSelectionTimeoutMS: 4000 });
    assert.equal(mongoose.connection.name, dbName);
    await Promise.all([Product.init(), Vehicle.init(), User.init(), Session.init(), Order.init()]);
    await Vehicle.insertMany(NVX_VEHICLES);
    await Product.insertMany([ttx, mirror, inactive]);
    app = await makeApp();
    await app.locals.aiAssetService.ready();
    server = await new Promise((resolve, reject) => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
      listener.once('error', reject);
    });
    api = `http://127.0.0.1:${server.address().port}/api/shop`;
    const owner = await register('rider-237@dth.test');
    const stranger = await register('other-237@dth.test');

    await t.test('Quote reports unavailable and incompatible lines and checkout requires auth and CSRF', async () => {
      const quote = async items => request('/cart/quote', { method: 'POST', body: { items } });
      const valid = (await quote([mirrorLine, ttxLine])).json.data;
      assert.equal(valid.source, 'api');
      assert.equal(valid.valid, true);
      assert.equal(valid.total, mirror.price * 2 + ttx.price);
      assert.equal(valid.currency, 'VND');
      const blocked = await quote([
        { ...ttxLine, vehicleId: v3 },
        { ...ttxLine, productId: inactive.id },
        { ...ttxLine, productId: 'fixture-deleted' },
      ]);
      assert.equal(blocked.status, 200);
      assert.deepEqual(blocked.json.data.lines.map(row => row.status).sort(), ['incompatible', 'unavailable', 'unavailable']);
      assert.equal(blocked.json.data.total, null);
      assert.equal((await quote([ttxLine, ttxLine])).json.data.lines[0].quantity, 2);
      assert.equal((await quote([{ ...ttxLine, quantity: 10 }, ttxLine])).status, 400);
      assert.equal((await quote(Array.from({ length: 21 }, () => ttxLine))).status, 400);
      assert.equal((await quote([{ ...ttxLine, quantity: 11 }])).status, 400);
      const body = { items: [ttxLine], expectedTotal: ttx.price, demoAcknowledged: true, idempotencyKey: randomUUID() };
      assert.equal((await request('/orders', { method: 'POST', body })).status, 401);
      assert.equal((await request('/orders', { method: 'POST', body, session: owner, csrf: 'invalid' })).status, 403);
      assert.equal(await Order.countDocuments(), 0);
    });

    if (process.env.DTH_BUILD_COMMERCE237_BROWSER === '1') {
      await t.test('Customer saves and reopens NVX V2, transfers a checked build, retries checkout and reads the order', async () => {
        const { verifyBuildCommerce237 } = await import('./browser/build-commerce237.mjs');
        const updatePrice = async price => {
          const { matchedCount } = await Product.updateOne({ id: ttx.id }, { $set: { price } });
          assert.equal(matchedCount, 1);
        };
        const expireOwner = async () => {
          const { matchedCount } = await Session.updateOne({ userId: owner.id }, { $set: { expiresAt: new Date(0) } });
          assert.equal(matchedCount, 1);
        };
        const { orderId, total, ttxQuantity, renewedSession } = await verifyBuildCommerce237({
          api, origin, cacheDir: join(assets, 'vite-cache'), owner, password, ttx, mirror, ttxLine, mirrorLine, updatePrice, expireOwner,
        });
        const builds = await SavedBuild.find({ userId: owner.id }).lean();
        assert.equal(builds.length, 1);
        assert.equal(builds[0].name, 'Road V2');
        assert.equal(builds[0].revision, 0);
        assert.deepEqual(builds[0].configuration.selections, [{ productId: ttx.id, category: 'suspension' }]);
        assert.equal((await request(`/account/builds/${builds[0].id}`, { session: stranger })).status, 404);
        const history = await request(`/account/orders/${orderId}`, { session: renewedSession });
        assert.equal(history.status, 200);
        assert.equal(history.json.data.total, total);
        assert.equal(history.json.data.demoOnly, true);
        const lines = new Map(history.json.data.lines.map(line => [line.productId, line]));
        assert.equal(lines.size, 2);
        assert.deepEqual([lines.get(ttx.id).vehicleId, lines.get(ttx.id).quantity], [v2, ttxQuantity]);
        assert.deepEqual([lines.get(mirror.id).vehicleId, lines.get(mirror.id).quantity], [v3, 2]);
        assert.equal(lines.get(ttx.id).unitPrice, (total - mirror.price * 2) / ttxQuantity);
        assert.equal(await Order.countDocuments({ userId: owner.id }), 1);
        assert.equal((await request(`/account/orders/${orderId}`, { session: stranger })).status, 404);
        assert.deepEqual((await request('/account/orders', { session: stranger })).json.data, []);
        assert.equal((await request('/auth/logout', { method: 'POST', body: {}, session: renewedSession })).status, 200);
        assert.equal((await request(`/account/orders/${orderId}`, { session: renewedSession })).status, 401);
      });
    }
  } finally {
    app?.locals.supportHub?.close();
    app?.locals.aiAssetService?.close();
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    try {
      if (mongoose.connection.name === dbName && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
      if (dirname(assets) === temp && basename(assets).startsWith('dth-bc237-test-')) {
        await rm(assets, { recursive: true, force: true });
      }
    }
  }
});
